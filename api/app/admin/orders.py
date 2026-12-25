import re
from collections.abc import Iterable
from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, contains_eager, joinedload, selectinload

from app.admin.alerts import Alerts, get_alerts
from app.catalogue import DeliveryDayOut, FromRow, ProductOut
from app.coupons import discount_cents
from app.db import get_session
from app.delivery import BERLIN, full_days, get_now, is_orderable
from app.models import DeliveryDay, Message, Order, OrderItem, Product, Settings
from app.notifications import add_confirmation
from app.orders import AdminOrderIn, Id, ItemOut, build_order, refuse, save_once

router = APIRouter()

PAGE_SIZE = 50
Status = Literal["new", "confirmed", "packed", "delivered", "cancelled"]
Source = Literal["website", "website_whatsapp", "whatsapp_chat", "telegram_chat"]

NEXT_STATUSES: dict[str, set[str]] = {
    "new": {"confirmed", "cancelled"},
    "confirmed": {"packed", "new", "cancelled"},
    "packed": {"delivered", "confirmed", "cancelled"},
    "delivered": {"packed"},
    "cancelled": {"new"},
}

DbSession = Annotated[Session, Depends(get_session)]
Now = Annotated[datetime, Depends(get_now)]


def final_price_cents(unit_price_cents: int, pack_amount: int, weight_g: int) -> int:
    """Price for the packed weight, rounded half up."""
    return (unit_price_cents * weight_g * 2 + pack_amount) // (pack_amount * 2)


def total_cents(order: Order) -> int:
    if order.final_total_cents is None:
        return order.estimated_total_cents
    return order.final_total_cents


class OrderRow(BaseModel):
    id: int
    number: str
    name: str
    source: str
    status: str
    paid: bool
    delivery_date: date
    total_cents: int
    is_final: bool
    created_at: datetime


class AdminItemOut(ItemOut):
    id: int
    category: str
    final_weight_g: int | None
    final_price_cents: int | None


class AdminOrderOut(OrderRow):
    public_code: str
    locale: str
    phone: str
    email: str | None
    address: str
    room: str | None
    note: str | None
    payment_method: str
    delivery_fee_cents: int
    coupon_code: str | None
    coupon_kind: str | None
    coupon_value: int | None
    estimated_discount_cents: int
    final_discount_cents: int | None
    estimated_total_cents: int
    items: list[AdminItemOut]


class OrderPage(BaseModel):
    orders: list[OrderRow]
    next: int | None


class Unpaid(BaseModel):
    count: int
    total_cents: int
    orders: list[OrderRow]


class ButcherDay(FromRow):
    id: int
    date: date


class Today(BaseModel):
    alerts: Alerts
    new_orders: list[OrderRow]
    overdue: list[OrderRow]
    deliveries: list[OrderRow]
    unpaid: Unpaid
    next_day: DeliveryDayOut | None
    open_days: int
    halal_expired: bool  # the shop hides the halal page then
    open_messages: int
    butcher_day: ButcherDay | None  # nearest day from today on that has orders


def _row_fields(order: Order) -> dict[str, object]:
    return {
        "id": order.id,
        "number": f"KF-{order.number}",
        "name": order.name,
        "source": order.source,
        "status": order.status,
        "paid": order.paid,
        "delivery_date": order.delivery_day.date,
        "total_cents": total_cents(order),
        "is_final": order.final_total_cents is not None,
        "created_at": order.created_at,
    }


def to_row(order: Order) -> OrderRow:
    return OrderRow(**_row_fields(order))


def to_admin_out(order: Order) -> AdminOrderOut:
    return AdminOrderOut(
        **_row_fields(order),
        public_code=order.public_code,
        locale=order.locale,
        phone=order.phone,
        email=order.email,
        address=order.address,
        room=order.room,
        note=order.note,
        payment_method=order.payment_method,
        delivery_fee_cents=order.delivery_fee_cents,
        coupon_code=order.coupon_code,
        coupon_kind=order.coupon_kind,
        coupon_value=order.coupon_value,
        estimated_discount_cents=order.estimated_discount_cents,
        final_discount_cents=order.final_discount_cents,
        estimated_total_cents=order.estimated_total_cents,
        items=[AdminItemOut.model_validate(item) for item in order.items],
    )


def find_order(session: Session, order_id: int, *, lock: bool = False) -> Order:
    query = (
        select(Order)
        .where(Order.id == order_id)
        .options(
            selectinload(Order.delivery_day),
            selectinload(Order.items).joinedload(OrderItem.product),
        )
        .execution_options(populate_existing=True)
    )
    order = session.scalar(query.with_for_update() if lock else query)
    if order is None:
        raise HTTPException(404, {"code": "not_found"})
    return order


@router.get("/today")
def get_today(session: DbSession, now: Now) -> Today:
    def rows(*conditions, limit: int | None = None) -> list[OrderRow]:
        query = (
            select(Order)
            .join(Order.delivery_day)
            .options(contains_eager(Order.delivery_day))
            .where(*conditions)
            .order_by(Order.id)
            .limit(limit)
        )
        return [to_row(order) for order in session.scalars(query)]

    unpaid = (Order.paid.is_(False), Order.status.in_(["confirmed", "packed", "delivered"]))
    count, total = session.execute(
        select(
            func.count(Order.id),
            func.coalesce(
                func.sum(func.coalesce(Order.final_total_cents, Order.estimated_total_cents)), 0
            ),
        ).where(*unpaid)
    ).one()
    days = [
        day
        for day in session.scalars(
            select(DeliveryDay).where(DeliveryDay.deadline_at > now).order_by(DeliveryDay.date)
        )
        if is_orderable(day, now)
    ]
    today = now.astimezone(BERLIN).date()
    shop = session.get_one(Settings, 1)
    full = full_days(session, shop.max_orders_per_day)
    return Today(
        alerts=get_alerts(session, now),
        new_orders=rows(Order.status == "new"),
        overdue=rows(DeliveryDay.date < today, Order.status.in_(["confirmed", "packed"])),
        deliveries=rows(DeliveryDay.date == today, Order.status != "cancelled"),
        unpaid=Unpaid(count=count, total_cents=total, orders=rows(*unpaid, limit=PAGE_SIZE)),
        next_day=DeliveryDayOut.model_validate(days[0]) if days else None,
        open_days=sum(day.id not in full for day in days),
        halal_expired=shop.halal_expired(today),
        open_messages=session.scalar(select(func.count(Message.id)).where(Message.done.is_(False))),
        butcher_day=session.scalar(
            select(DeliveryDay)
            .where(
                DeliveryDay.date >= today,
                DeliveryDay.id.in_(
                    select(Order.delivery_day_id).where(Order.status != "cancelled")
                ),
            )
            .order_by(DeliveryDay.date)
            .limit(1)
        ),
    )


@router.get("/orders")
def list_orders(
    session: DbSession,
    status: Status | None = None,
    source: Source | None = None,
    paid: bool | None = None,
    delivery_day_id: Id | None = None,
    number: Annotated[str | None, Query(pattern=r"^\s*(?:[Kk][Ff]-?)?\d{1,9}\s*$")] = None,
    before: Id | None = None,
) -> OrderPage:
    query = select(Order).options(joinedload(Order.delivery_day)).order_by(Order.id.desc())
    if status is not None:
        query = query.where(Order.status == status)
    if source is not None:
        query = query.where(Order.source == source)
    if paid is not None:
        query = query.where(Order.paid.is_(paid))
    if delivery_day_id is not None:
        query = query.where(Order.delivery_day_id == delivery_day_id)
    if number is not None:
        query = query.where(Order.number == int(re.sub(r"\D", "", number)))
    if before is not None:
        query = query.where(Order.id < before)
    found = list(session.scalars(query.limit(PAGE_SIZE + 1)))
    page = found[:PAGE_SIZE]
    return OrderPage(
        orders=[to_row(order) for order in page],
        next=page[-1].id if len(found) > PAGE_SIZE else None,
    )


class DayChoice(DeliveryDayOut):
    orderable: bool
    full: bool


class OrderOptions(BaseModel):
    products: list[ProductOut]
    delivery_days: list[DayChoice]
    min_order_cents: int
    delivery_fee_cents: int
    free_delivery_from_cents: int | None


@router.get("/order-options", response_model=OrderOptions)
def get_order_options(session: DbSession, now: Now):
    products = session.scalars(
        select(Product)
        .where(Product.hidden.is_(False))
        .options(selectinload(Product.options))
        .order_by(Product.sort, Product.id)
    ).all()
    days = session.scalars(
        select(DeliveryDay)
        .where(DeliveryDay.date >= now.astimezone(BERLIN).date())
        .order_by(DeliveryDay.date)
    )
    shop = session.get_one(Settings, 1)
    full = full_days(session, shop.max_orders_per_day)
    return {
        "products": products,
        "delivery_days": [
            {
                "id": day.id,
                "date": day.date,
                "deadline_at": day.deadline_at,
                "orderable": is_orderable(day, now),
                "full": day.id in full,
            }
            for day in days
        ],
        "min_order_cents": shop.min_order_cents,
        "delivery_fee_cents": shop.delivery_fee_cents,
        "free_delivery_from_cents": shop.free_delivery_from_cents,
    }


@router.post("/orders", status_code=201)
def add_order(
    data: AdminOrderIn, response: Response, session: DbSession, now: Now
) -> AdminOrderOut:
    order, created = save_once(
        session, data.client_token, lambda: build_order(session, data, now, by_admin=True)
    )
    if not created:
        response.status_code = 200
    return to_admin_out(find_order(session, order.id))


@router.get("/orders/{order_id}")
def get_order(order_id: Id, session: DbSession) -> AdminOrderOut:
    return to_admin_out(find_order(session, order_id))


class StatusIn(BaseModel):
    from_: Annotated[Status, Field(alias="from")]
    to: Status


@router.patch("/orders/{order_id}/status")
def change_status(order_id: Id, data: StatusIn, session: DbSession) -> AdminOrderOut:
    if data.to not in NEXT_STATUSES[data.from_]:
        raise refuse("not_allowed")
    # One statement, so only one of two phones can win.
    changed = session.execute(
        update(Order)
        .where(Order.id == order_id, Order.status == data.from_)
        .values(status=data.to)
        .execution_options(synchronize_session=False)
    )
    order = find_order(session, order_id)
    if changed.rowcount == 0:
        raise refuse("status_changed", status=order.status)
    if (data.from_, data.to) == ("new", "confirmed"):
        add_confirmation(session, order)
    session.commit()
    return to_admin_out(order)


class PaidIn(BaseModel):
    paid: bool


@router.patch("/orders/{order_id}/paid")
def change_paid(order_id: Id, data: PaidIn, session: DbSession) -> AdminOrderOut:
    order = find_order(session, order_id, lock=True)
    order.paid = data.paid
    session.commit()
    return to_admin_out(order)


class FinalItemIn(BaseModel):
    item_id: Id
    final_weight_g: Annotated[int, Field(ge=1, le=100_000)] | None = None
    final_price_cents: Annotated[int, Field(ge=0, le=1_000_000)] | None = None


FinalItems = Annotated[list[FinalItemIn], Field(max_length=100)]


class SeenOrder(BaseModel):
    """The order as the phone shows it, to notice changes from another phone."""

    status: Status
    paid: bool
    items: FinalItems


class FinalIn(BaseModel):
    items: FinalItems
    seen: SeenOrder


def _weighed(items: Iterable[FinalItemIn]) -> set[tuple[int, int | None, int | None]]:
    return {
        (i.item_id, i.final_weight_g, i.final_price_cents)
        for i in items
        if (i.final_weight_g, i.final_price_cents) != (None, None)
    }


@router.put("/orders/{order_id}/final")
def set_final(order_id: Id, data: FinalIn, session: DbSession) -> AdminOrderOut:
    """Replaces all packed weights and prices. Lines left out go back to the estimate."""
    order = find_order(session, order_id, lock=True)
    if order.status != data.seen.status:
        raise refuse("status_changed", status=order.status)
    if order.status == "cancelled":
        raise refuse("not_allowed")
    saved = (
        FinalItemIn(
            item_id=item.id,
            final_weight_g=item.final_weight_g,
            final_price_cents=item.final_price_cents,
        )
        for item in order.items
    )
    if order.paid != data.seen.paid or _weighed(saved) != _weighed(data.seen.items):
        raise refuse("order_changed")
    sent = {item.item_id: item for item in data.items}
    if not sent.keys() <= {item.id for item in order.items}:
        raise HTTPException(422, {"code": "invalid"})

    for item in order.items:
        final = sent.get(item.id)
        weight = final.final_weight_g if final else None
        price = final.final_price_cents if final else None
        if price is None and weight is not None:
            price = final_price_cents(item.unit_price_cents, item.pack_amount, weight)
        item.final_weight_g = weight
        item.final_price_cents = price

    if any(item.final_price_cents is not None for item in order.items):
        goods = sum(
            item.unit_price_cents * item.quantity
            if item.final_price_cents is None
            else item.final_price_cents
            for item in order.items
        )
        fee = order.delivery_fee_cents
        order.final_discount_cents = discount_cents(
            order.coupon_kind, order.coupon_value or 0, goods, fee
        )
        order.final_total_cents = goods + fee - order.final_discount_cents
    else:
        order.final_discount_cents = None
        order.final_total_cents = None
    session.commit()
    return to_admin_out(order)
