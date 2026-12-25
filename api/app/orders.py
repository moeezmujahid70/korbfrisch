import secrets
import uuid
from collections.abc import Callable
from contextlib import nullcontext
from datetime import date, datetime
from typing import Annotated, Literal

import phonenumbers
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    EmailStr,
    Field,
    StringConstraints,
    field_validator,
)
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.catalogue import FromRow
from app.coupons import (
    CodeIn,
    discount_cents,
    find_coupon,
    limit_guesses,
    problem_with,
    refuse_coupon,
)
from app.customers import OptionalLogin
from app.db import get_session
from app.delivery import BERLIN, count_orders, get_now, is_orderable
from app.limits import order_limiter
from app.models import STORABLE, Customer, DeliveryDay, Order, OrderItem, ProductOption, Settings
from app.notifications import add_alerts
from app.security import client_ip

router = APIRouter(prefix="/api")

MAX_QUANTITY = 20


def international(phone: str) -> str:
    digits = "".join(c for c in phone if c.isdecimal())
    # People often leave out the + ("49 151 ..."). German mobile numbers without
    # their leading 0 start with 15, 16 or 17 and are not country codes.
    if not phone.startswith(("+", "0", "(")) and not digits.startswith(("15", "16", "17")):
        try:
            number = phonenumbers.parse(f"+{digits}")
            if phonenumbers.is_valid_number(number):
                return phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164)
        except phonenumbers.NumberParseException:
            pass  # not a country code, so read it as a German number
    try:
        number = phonenumbers.parse(phone, "DE")
    except phonenumbers.NumberParseException:
        raise ValueError("invalid phone number") from None
    if not phonenumbers.is_valid_number(number):
        raise ValueError("invalid phone number")
    return phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164)


def _blank_to_none(value: object) -> object:
    return None if isinstance(value, str) and not value.strip() else value


def _text(max_length: int) -> StringConstraints:
    return StringConstraints(
        strip_whitespace=True, min_length=1, max_length=max_length, pattern=STORABLE
    )


Id = Annotated[int, Field(ge=1, le=2**31 - 1)]
Blankable = BeforeValidator(_blank_to_none)


def RequiredText(max_length: int) -> type[str]:
    return Annotated[str, _text(max_length)]


def OptionalText(max_length: int) -> type[str | None]:
    return Annotated[Annotated[str, _text(max_length)] | None, Blankable]


PhoneNumber = Annotated[str, _text(40), AfterValidator(international)]


class ItemIn(BaseModel):
    option_id: Id
    quantity: Annotated[int, Field(ge=1, le=MAX_QUANTITY)]


class OrderFields(BaseModel):
    client_token: uuid.UUID
    locale: Literal["de", "en"]
    name: Annotated[str, _text(100)]
    phone: PhoneNumber
    email: Annotated[EmailStr | None, Blankable] = None
    address: Annotated[str, _text(200)]
    room: Annotated[Annotated[str, _text(50)] | None, Blankable] = None
    note: Annotated[Annotated[str, _text(500)] | None, Blankable] = None
    delivery_day_id: Id
    payment_method: Literal["cash", "bank_transfer"]
    items: Annotated[list[ItemIn], Field(min_length=1, max_length=100)]
    coupon: Annotated[CodeIn | None, Blankable] = None
    expected_total_cents: int

    @field_validator("items")
    @classmethod
    def merge_repeated(cls, items: list[ItemIn]) -> list[ItemIn]:
        quantities: dict[int, int] = {}
        for item in items:
            quantities[item.option_id] = quantities.get(item.option_id, 0) + item.quantity
        if max(quantities.values()) > MAX_QUANTITY:
            raise ValueError(f"at most {MAX_QUANTITY} of one item")
        return [ItemIn(option_id=k, quantity=v) for k, v in quantities.items()]


class OrderIn(OrderFields):
    source: Literal["website", "website_whatsapp"]
    website: str = ""  # hidden field that only bots fill in


class AdminOrderIn(OrderFields):
    source: Literal["website", "website_whatsapp", "whatsapp_chat", "telegram_chat"] = (
        "whatsapp_chat"
    )


class ItemOut(FromRow):
    name_de: str
    name_en: str
    option_name_de: str | None
    option_name_en: str | None
    pack_amount: int
    pack_unit: str
    unit_price_cents: int
    quantity: int


class OrderOut(BaseModel):
    """Shown on the confirmation page. Must never contain customer details."""

    public_code: str
    number: str
    source: str
    status: str
    delivery_date: date
    payment_method: str
    items: list[ItemOut]
    delivery_fee_cents: int
    coupon_code: str | None
    estimated_discount_cents: int
    final_discount_cents: int | None
    estimated_total_cents: int
    final_total_cents: int | None


def to_out(order: Order) -> OrderOut:
    return OrderOut(
        public_code=order.public_code,
        number=f"KF-{order.number}",
        source=order.source,
        status=order.status,
        delivery_date=order.delivery_day.date,
        payment_method=order.payment_method,
        items=[ItemOut.model_validate(item) for item in order.items],
        delivery_fee_cents=order.delivery_fee_cents,
        coupon_code=order.coupon_code,
        estimated_discount_cents=order.estimated_discount_cents,
        final_discount_cents=order.final_discount_cents,
        estimated_total_cents=order.estimated_total_cents,
        final_total_cents=order.final_total_cents,
    )


def find_by_token(session: Session, token: uuid.UUID) -> Order | None:
    return session.scalar(select(Order).where(Order.client_token == token))


def refuse(code: str, **details: object) -> HTTPException:
    return HTTPException(409, {"code": code, **details})


def build_order(
    session: Session, data: OrderIn | AdminOrderIn, now: datetime, *, by_admin: bool = False
) -> Order:
    """Check the order against current data and return it unsaved, or refuse it.

    The founder may go below the minimum, past the deadline, over the daily limit and use
    sold-out items and any coupon, because these orders were already agreed with the customer.
    """
    shop = session.get_one(Settings, 1)
    limit = None if by_admin else shop.max_orders_per_day
    # Locked until the order is saved, so two customers cannot both take the last place.
    day = session.get(DeliveryDay, data.delivery_day_id, with_for_update=limit is not None)
    if day is None or not (
        day.date >= now.astimezone(BERLIN).date() if by_admin else is_orderable(day, now)
    ):
        raise refuse("delivery_closed")
    if limit is not None and count_orders(session, day.id) >= limit:
        raise refuse("delivery_closed")

    options = {
        option.id: option
        for option in session.scalars(
            select(ProductOption)
            .where(ProductOption.id.in_([item.option_id for item in data.items]))
            .options(joinedload(ProductOption.product))
        )
        if not (option.hidden or option.product.hidden)
        and (by_admin or (option.available and option.product.available))
    }
    unavailable = [item.option_id for item in data.items if item.option_id not in options]
    if unavailable:
        raise refuse("unavailable", option_ids=unavailable)

    subtotal = sum(options[item.option_id].price_cents * item.quantity for item in data.items)
    if subtotal < shop.min_order_cents and not by_admin:
        raise refuse("below_minimum")
    delivery_fee = shop.delivery_fee_for(subtotal)
    total = subtotal + delivery_fee
    coupon, discount, problem = None, 0, None
    if data.coupon is not None:
        # Locked until the order is saved, so the last use cannot be taken twice.
        coupon = find_coupon(session, data.coupon, lock=True)
        if coupon is None:
            raise refuse_coupon("unknown", total_cents=total)
        discount = discount_cents(coupon.kind, coupon.value, subtotal, delivery_fee)
        if discount == 0:
            coupon = None  # delivery is free anyway, so the coupon is not used up
        elif not by_admin:
            problem = problem_with(
                session, coupon, shop, now, goods_cents=subtotal, phone=data.phone
            )
        if problem and problem != "used_phone":
            raise refuse_coupon(problem, total_cents=total)
    if total - discount != data.expected_total_cents:
        raise refuse("price_changed", total_cents=total - discount)
    if problem:
        # Only said about an order that would otherwise be saved, so nobody can test numbers.
        raise refuse_coupon(problem, total_cents=total)
    total -= discount

    return Order(
        public_code=secrets.token_urlsafe(16),
        client_token=data.client_token,
        source=data.source,
        demo=shop.opened_at is None,
        locale=data.locale,
        name=data.name,
        phone=data.phone,
        email=data.email,
        address=data.address,
        room=data.room,
        note=data.note,
        delivery_day=day,
        payment_method=data.payment_method,
        delivery_fee_cents=delivery_fee,
        coupon_id=coupon and coupon.id,
        coupon_code=coupon and coupon.code,
        coupon_kind=coupon and coupon.kind,
        coupon_value=coupon and coupon.value,
        estimated_discount_cents=discount,
        estimated_total_cents=total,
        items=[
            OrderItem(
                product_id=option.product_id,
                option_id=option.id,
                name_de=option.product.name_de,
                name_en=option.product.name_en,
                option_name_de=option.name_de,
                option_name_en=option.name_en,
                pack_amount=option.pack_amount,
                pack_unit=option.pack_unit,
                unit_price_cents=option.price_cents,
                quantity=item.quantity,
                copied_category=option.product.category,
            )
            for item in data.items
            for option in [options[item.option_id]]
        ],
    )


def remember_customer(order: Order, customer: Customer) -> None:
    """The first order fills in the account. Later ones may be for a friend."""
    order.customer_id = customer.id
    if not (customer.name or customer.phone or customer.address):
        for key in ("name", "phone", "address", "room", "payment_method"):
            setattr(customer, key, getattr(order, key))


def save_once(session: Session, token: uuid.UUID, build: Callable[[], Order]) -> tuple[Order, bool]:
    """Save the order, or return the one already saved with this token. True means new."""
    if existing := find_by_token(session, token):
        return existing, False
    try:
        order = build()
    except HTTPException:
        # Another request with the same order may have been saved while this one waited,
        # and may itself have filled the delivery day.
        if existing := find_by_token(session, token):
            return existing, False
        raise
    session.add(order)
    try:
        session.commit()
    except IntegrityError:
        # The same order arrived twice at the same moment.
        session.rollback()
        existing = find_by_token(session, token)
        if existing is None:
            raise
        return existing, False
    return order, True


@router.post("/orders", status_code=201)
def create_order(
    data: OrderIn,
    request: Request,
    response: Response,
    session: Annotated[Session, Depends(get_session)],
    now: Annotated[datetime, Depends(get_now)],
    login: OptionalLogin,
) -> OrderOut:
    if data.website:
        raise HTTPException(400, {"code": "invalid"})
    ip = client_ip(request)
    counted = False

    def build() -> Order:
        nonlocal counted
        # Counted first and given back below. A save that fails on purpose stays counted.
        counted = order_limiter.hit(ip)
        if not counted:
            raise HTTPException(429, {"code": "too_many"})
        with limit_guesses(ip) if data.coupon is not None else nullcontext():
            order = build_order(session, data, now)
        add_alerts(order)
        if login is not None:
            remember_customer(order, login.customer)
        return order

    try:
        order, created = save_once(session, data.client_token, build)
    except HTTPException:
        if counted:
            order_limiter.give_back(ip)
        raise
    if not created:
        response.status_code = 200
        if counted:
            order_limiter.give_back(ip)
    return to_out(order)


@router.get("/orders/{public_code}")
def get_order(public_code: str, session: Annotated[Session, Depends(get_session)]) -> OrderOut:
    order = session.scalar(select(Order).where(Order.public_code == public_code))
    if order is None:
        raise HTTPException(404)
    return to_out(order)
