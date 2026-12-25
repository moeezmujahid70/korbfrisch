"""Sales figures and the CSV file for bookkeeping. Only reads."""

import csv
import io
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import ColumnElement, case, exists, func, or_, select
from sqlalchemy.orm import Session, aliased, joinedload

from app.admin.orders import Source, Status, total_cents
from app.db import get_session
from app.delivery import BERLIN, get_now
from app.models import DeliveryDay, Order, OrderItem

router = APIRouter(prefix="/reports")

UNPAID = ["confirmed", "packed", "delivered"]  # the same orders as on Today
TOP = 10
TOTAL = func.coalesce(Order.final_total_cents, Order.estimated_total_cents)
DISCOUNT = func.coalesce(Order.final_discount_cents, Order.estimated_discount_cents)
SOLD = Order.status != "cancelled"
_Other = aliased(Order)
# Test orders count while trying out the demo, but never together with real ones.
COUNTS = or_(Order.demo.is_(False), ~exists().where(_Other.demo.is_(False)))


@dataclass
class Filters:
    start: date
    end: date
    conditions: list[ColumnElement[bool]]
    status: str | None


def get_filters(
    now: Annotated[datetime, Depends(get_now)],
    period: Literal["today", "week", "month", "custom"] = "week",
    start: Annotated[date | None, Query(alias="from")] = None,
    end: Annotated[date | None, Query(alias="to")] = None,
    by: Literal["delivery", "ordered"] = "delivery",
    status: Status | None = None,
    source: Source | None = None,
    paid: bool | None = None,
) -> Filters:
    today = now.astimezone(BERLIN).date()
    if period == "today":
        start = end = today
    elif period == "week":
        start = today - timedelta(days=today.weekday())
        end = start + timedelta(days=6)
    elif period == "month":
        start = today.replace(day=1)
        end = (start + timedelta(days=31)).replace(day=1) - timedelta(days=1)
    elif start is None or end is None or not start <= end < date.max:
        raise HTTPException(422, {"code": "bad_date"})

    if by == "delivery":
        conditions = [DeliveryDay.date.between(start, end)]
    else:
        # Midnight in Berlin, also on days when the clock changes.
        first = datetime.combine(start, time(), BERLIN)
        after = datetime.combine(end + timedelta(days=1), time(), BERLIN)
        conditions = [Order.created_at >= first, Order.created_at < after]
    conditions.append(COUNTS)
    if status is not None:
        conditions.append(Order.status == status)
    if source is not None:
        conditions.append(Order.source == source)
    if paid is not None:
        conditions.append(Order.paid.is_(paid))
    return Filters(start, end, conditions, status)


DbSession = Annotated[Session, Depends(get_session)]
Chosen = Annotated[Filters, Depends(get_filters)]


class Amount(BaseModel):
    orders: int
    total_cents: int


class Sales(Amount):
    average_cents: int | None
    final_cents: int
    estimated_cents: int
    unconfirmed_cents: int  # part of the estimate
    discount_cents: int  # given with coupons, already taken off


class SourceAmount(Amount):
    source: str


class DayAmount(Amount):
    date: date


class TopItem(BaseModel):
    name_de: str
    name_en: str
    option_name_de: str | None
    option_name_en: str | None
    packs: int
    total_cents: int


class Customers(BaseModel):
    total: int
    repeat: int  # with more than one order at any time


class Report(BaseModel):
    start: Annotated[date, Field(serialization_alias="from")]
    end: Annotated[date, Field(serialization_alias="to")]
    statuses: dict[str, int]
    sales: Sales
    unpaid: Amount
    sources: list[SourceAmount]
    days: list[DayAmount]
    top: list[TopItem]
    customers: Customers


@router.get("")
def get_report(session: DbSession, chosen: Chosen) -> Report:
    def read(*columns, where=(SOLD,)):
        query = select(*columns).select_from(Order).join(Order.delivery_day)
        return query.where(*chosen.conditions, *where)

    count = func.count(Order.id)

    def cents(condition):
        return func.coalesce(func.sum(case((condition, TOTAL), else_=0)), 0)

    statuses = dict.fromkeys(Status.__args__, 0)
    statuses |= dict(
        session.execute(read(Order.status, count, where=()).group_by(Order.status)).all()
    )
    orders, final, estimated, unconfirmed, discount = session.execute(
        read(
            count,
            cents(Order.final_total_cents.is_not(None)),
            cents(Order.final_total_cents.is_(None)),
            cents(Order.status == "new"),
            func.coalesce(func.sum(DISCOUNT), 0),
        )
    ).one()
    total = final + estimated
    unpaid = session.execute(
        read(
            count,
            func.coalesce(func.sum(TOTAL), 0),
            where=(Order.paid.is_(False), Order.status.in_(UNPAID)),
        )
    ).one()
    sources = {
        source: (number, amount)
        for source, number, amount in session.execute(
            read(Order.source, count, func.sum(TOTAL)).group_by(Order.source)
        )
    }
    days = session.execute(
        read(DeliveryDay.date, count, func.sum(TOTAL))
        .group_by(DeliveryDay.date)
        .order_by(DeliveryDay.date)
    )

    # The names from the orders, like on the butcher list.
    names = (
        OrderItem.name_de,
        OrderItem.name_en,
        OrderItem.option_name_de,
        OrderItem.option_name_en,
    )
    packs = func.sum(OrderItem.quantity)
    amount = func.sum(
        func.coalesce(OrderItem.final_price_cents, OrderItem.unit_price_cents * OrderItem.quantity)
    )
    top = session.execute(
        read(*names, packs, amount)
        .join(Order.items)
        .group_by(OrderItem.option_id, *names)
        .order_by(amount.desc(), func.min(OrderItem.id))
        .limit(TOP)
    )

    # Every order that was not cancelled counts, not only those in the period.
    per_customer = (
        select(func.count(Order.id).label("orders"))
        .where(SOLD, COUNTS, Order.phone.in_(read(Order.phone)))
        .group_by(Order.phone)
        .subquery()
    )
    customers, repeat = session.execute(
        select(func.count(), func.count().filter(per_customer.c.orders > 1)).select_from(
            per_customer
        )
    ).one()

    return Report(
        start=chosen.start,
        end=chosen.end,
        statuses=statuses,
        sales=Sales(
            orders=orders,
            total_cents=total,
            average_cents=(total * 2 + orders) // (orders * 2) if orders else None,
            final_cents=final,
            estimated_cents=estimated,
            unconfirmed_cents=unconfirmed,
            discount_cents=discount,
        ),
        unpaid=Amount(orders=unpaid[0], total_cents=unpaid[1]),
        sources=[
            SourceAmount(source=source, orders=number, total_cents=sold)
            for source in Source.__args__
            for number, sold in [sources.get(source, (0, 0))]
        ],
        days=[DayAmount(date=day, orders=number, total_cents=sold) for day, number, sold in days],
        top=[
            TopItem(
                name_de=name_de,
                name_en=name_en,
                option_name_de=option_de,
                option_name_en=option_en,
                packs=number,
                total_cents=sold,
            )
            for name_de, name_en, option_de, option_en, number, sold in top
        ],
        customers=Customers(total=customers, repeat=repeat),
    )


WORDS = {
    "en": {
        "head": [
            "Order",
            "Ordered",
            "Delivery",
            "Status",
            "Source",
            "Payment",
            "Paid",
            "Goods",
            "Delivery fee",
            "Coupon",
            "Discount",
            "Total",
            "Price",
        ],
        "new": "New",
        "confirmed": "Confirmed",
        "packed": "Packed",
        "delivered": "Delivered",
        "cancelled": "Cancelled",
        "website": "Website",
        "website_whatsapp": "Website + WhatsApp",
        "whatsapp_chat": "WhatsApp chat",
        "telegram_chat": "Telegram chat",
        "cash": "Cash",
        "bank_transfer": "Bank transfer",
        True: "yes",
        False: "no",
        "final": "final",
        "estimated": "estimated",
    },
    "de": {
        "head": [
            "Auftrag",
            "Bestellt",
            "Lieferung",
            "Status",
            "Quelle",
            "Zahlung",
            "Bezahlt",
            "Waren",
            "Liefergebühr",
            "Gutschein",
            "Rabatt",
            "Gesamt",
            "Preis",
        ],
        "new": "Neu",
        "confirmed": "Bestätigt",
        "packed": "Gepackt",
        "delivered": "Geliefert",
        "cancelled": "Storniert",
        "website": "Website",
        "website_whatsapp": "Website + WhatsApp",
        "whatsapp_chat": "WhatsApp-Chat",
        "telegram_chat": "Telegram-Chat",
        "cash": "Bar",
        "bank_transfer": "Überweisung",
        True: "ja",
        False: "nein",
        "final": "endgültig",
        "estimated": "geschätzt",
    },
}


@router.get("/orders.csv", response_class=Response)
def get_csv(session: DbSession, chosen: Chosen, locale: Literal["de", "en"] = "de") -> Response:
    """One line per order, without names, phones or addresses. Adds up to the sales total."""
    words = WORDS[locale]
    german = locale == "de"

    def day(value: date) -> str:
        return f"{value:%d.%m.%Y}" if german else value.isoformat()

    def euro(cents: int) -> str:
        text = f"{cents // 100}.{cents % 100:02}"
        return text.replace(".", ",") if german else text

    query = (
        select(Order)
        .join(Order.delivery_day)
        .options(joinedload(Order.delivery_day))
        .where(*chosen.conditions)
        .order_by(DeliveryDay.date, Order.number)
    )
    if chosen.status is None:
        query = query.where(SOLD)
    out = io.StringIO()
    # A spreadsheet in that language opens this without questions.
    writer = csv.writer(out, delimiter=";" if german else ",")
    writer.writerow(words["head"])
    for order in session.scalars(query):
        total = total_cents(order)
        final = order.final_discount_cents
        discount = order.estimated_discount_cents if final is None else final
        writer.writerow(
            [
                f"KF-{order.number}",
                day(order.created_at.astimezone(BERLIN).date()),
                day(order.delivery_day.date),
                words[order.status],
                words[order.source],
                words[order.payment_method],
                words[order.paid],
                euro(total - order.delivery_fee_cents + discount),
                euro(order.delivery_fee_cents),
                order.coupon_code or "",
                euro(discount),
                euro(total),
                words["estimated" if order.final_total_cents is None else "final"],
            ]
        )
    name = f"korbfrisch-{chosen.start}-{chosen.end}.csv"
    return Response(
        out.getvalue().encode("utf-8-sig"),  # the mark tells Excel that it is UTF-8
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
