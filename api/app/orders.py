import secrets
import time
import uuid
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
from app.db import get_session
from app.delivery import get_now, is_orderable
from app.models import DeliveryDay, Order, OrderItem, ProductOption, Settings

router = APIRouter(prefix="/api")

MAX_QUANTITY = 20
# A whole dorm can share one IP address, so this only stops floods.
MAX_ORDERS = 30
WINDOW_SECONDS = 600


class RateLimiter:
    """In memory, which is enough while one API instance runs."""

    def __init__(self) -> None:
        self._times: dict[str, list[float]] = {}

    def allows(self, key: str) -> bool:
        oldest = time.monotonic() - WINDOW_SECONDS
        self._times = {
            k: kept
            for k, times in self._times.items()
            if (kept := [t for t in times if t > oldest])
        }
        return len(self._times.get(key, [])) < MAX_ORDERS

    def record(self, key: str) -> None:
        self._times.setdefault(key, []).append(time.monotonic())

    def clear(self) -> None:
        self._times.clear()


limiter = RateLimiter()


def _international(phone: str) -> str:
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
    return StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)


Id = Annotated[int, Field(ge=1, le=2**31 - 1)]
Blankable = BeforeValidator(_blank_to_none)


class ItemIn(BaseModel):
    option_id: Id
    quantity: Annotated[int, Field(ge=1, le=MAX_QUANTITY)]


class OrderIn(BaseModel):
    client_token: uuid.UUID
    source: Literal["website", "website_whatsapp"]
    locale: Literal["de", "en"]
    name: Annotated[str, _text(100)]
    phone: Annotated[str, _text(40), AfterValidator(_international)]
    email: Annotated[EmailStr | None, Blankable] = None
    address: Annotated[str, _text(200)]
    room: Annotated[Annotated[str, _text(50)] | None, Blankable] = None
    note: Annotated[Annotated[str, _text(500)] | None, Blankable] = None
    delivery_day_id: Id
    payment_method: Literal["cash", "bank_transfer"]
    items: Annotated[list[ItemIn], Field(min_length=1, max_length=100)]
    expected_total_cents: int
    website: str = ""  # hidden field that only bots fill in

    @field_validator("items")
    @classmethod
    def merge_repeated(cls, items: list[ItemIn]) -> list[ItemIn]:
        quantities: dict[int, int] = {}
        for item in items:
            quantities[item.option_id] = quantities.get(item.option_id, 0) + item.quantity
        if max(quantities.values()) > MAX_QUANTITY:
            raise ValueError(f"at most {MAX_QUANTITY} of one item")
        return [ItemIn(option_id=k, quantity=v) for k, v in quantities.items()]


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
    estimated_total_cents: int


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
        estimated_total_cents=order.estimated_total_cents,
    )


def find_by_token(session: Session, token: uuid.UUID) -> Order | None:
    return session.scalar(select(Order).where(Order.client_token == token))


def refuse(code: str, **details: object) -> HTTPException:
    return HTTPException(409, {"code": code, **details})


def build_order(session: Session, data: OrderIn, now: datetime) -> Order:
    """Check the order against current data and return it unsaved, or refuse it."""
    day = session.get(DeliveryDay, data.delivery_day_id)
    if day is None or not is_orderable(day, now):
        raise refuse("delivery_closed")

    options = {
        option.id: option
        for option in session.scalars(
            select(ProductOption)
            .where(ProductOption.id.in_([item.option_id for item in data.items]))
            .options(joinedload(ProductOption.product))
        )
        if option.available and option.product.available and not option.product.hidden
    }
    unavailable = [item.option_id for item in data.items if item.option_id not in options]
    if unavailable:
        raise refuse("unavailable", option_ids=unavailable)

    shop = session.get_one(Settings, 1)
    subtotal = sum(options[item.option_id].price_cents * item.quantity for item in data.items)
    if subtotal < shop.min_order_cents:
        raise refuse("below_minimum")
    total = subtotal + shop.delivery_fee_cents
    if total != data.expected_total_cents:
        raise refuse("price_changed", total_cents=total)

    return Order(
        public_code=secrets.token_urlsafe(16),
        client_token=data.client_token,
        source=data.source,
        locale=data.locale,
        name=data.name,
        phone=data.phone,
        email=data.email,
        address=data.address,
        room=data.room,
        note=data.note,
        delivery_day=day,
        payment_method=data.payment_method,
        delivery_fee_cents=shop.delivery_fee_cents,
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
            )
            for item in data.items
            for option in [options[item.option_id]]
        ],
    )


@router.post("/orders", status_code=201)
def create_order(
    data: OrderIn,
    request: Request,
    response: Response,
    session: Annotated[Session, Depends(get_session)],
    now: Annotated[datetime, Depends(get_now)],
) -> OrderOut:
    if data.website:
        raise HTTPException(400, {"code": "invalid"})
    if existing := find_by_token(session, data.client_token):
        response.status_code = 200
        return to_out(existing)

    ip = request.headers.get("x-real-ip") or (request.client.host if request.client else "")
    if not limiter.allows(ip):
        raise HTTPException(429, {"code": "too_many"})

    order = build_order(session, data, now)
    session.add(order)
    try:
        session.commit()
    except IntegrityError:
        # The same order arrived twice at the same moment.
        session.rollback()
        existing = find_by_token(session, data.client_token)
        if existing is None:
            raise
        response.status_code = 200
        return to_out(existing)
    limiter.record(ip)
    return to_out(order)


@router.get("/orders/{public_code}")
def get_order(public_code: str, session: Annotated[Session, Depends(get_session)]) -> OrderOut:
    order = session.scalar(select(Order).where(Order.public_code == public_code))
    if order is None:
        raise HTTPException(404)
    return to_out(order)
