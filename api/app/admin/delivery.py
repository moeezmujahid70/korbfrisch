from datetime import date, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, NaiveDatetime
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.catalogue import FromRow
from app.db import get_session
from app.delivery import (
    BERLIN,
    add_upcoming_days,
    count_orders,
    deadline_for,
    get_now,
    is_orderable,
)
from app.models import DeliveryDay, Order, Settings
from app.orders import Blankable, Id, OptionalText, refuse

router = APIRouter()

DbSession = Annotated[Session, Depends(get_session)]
Now = Annotated[datetime, Depends(get_now)]


class AdminDayOut(BaseModel):
    id: int
    date: date
    deadline_at: datetime
    deadline: str  # Berlin time for the form, like 2027-03-28T18:00
    is_open: bool
    orderable: bool
    orders: int
    full: bool  # has as many orders as the founder can deliver


class DayIn(BaseModel):
    date: date
    deadline: NaiveDatetime | None = None


class DayChange(BaseModel):
    is_open: bool = True
    deadline: NaiveDatetime | None = None


class Added(BaseModel):
    added: int


def _checked_deadline(day: date, deadline: datetime | None) -> datetime:
    if deadline is None:
        return deadline_for(day)
    if deadline.date() > day:
        raise HTTPException(422, {"code": "bad_date"})
    return deadline.replace(tzinfo=BERLIN)


def _to_out(session: Session, day: DeliveryDay, orders: int, now: datetime) -> AdminDayOut:
    limit = session.get_one(Settings, 1).max_orders_per_day
    return AdminDayOut(
        id=day.id,
        date=day.date,
        deadline_at=day.deadline_at,
        deadline=day.deadline_at.astimezone(BERLIN).strftime("%Y-%m-%dT%H:%M"),
        is_open=day.is_open,
        orderable=is_orderable(day, now),
        orders=orders,
        full=limit is not None and orders >= limit,
    )


@router.get("/delivery-days")
def list_days(session: DbSession, now: Now) -> list[AdminDayOut]:
    found = session.execute(
        select(DeliveryDay, func.count(Order.id))
        .outerjoin(Order, (Order.delivery_day_id == DeliveryDay.id) & (Order.status != "cancelled"))
        .where(DeliveryDay.date >= now.astimezone(BERLIN).date())
        .group_by(DeliveryDay.id)
        .order_by(DeliveryDay.date)
    )
    return [_to_out(session, day, orders, now) for day, orders in found]


@router.post("/delivery-days", status_code=201)
def add_day(data: DayIn, session: DbSession, now: Now) -> AdminDayOut:
    today = now.astimezone(BERLIN).date()
    if not today <= data.date <= today + timedelta(days=366):
        raise HTTPException(422, {"code": "bad_date"})
    day = DeliveryDay(date=data.date, deadline_at=_checked_deadline(data.date, data.deadline))
    session.add(day)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise refuse("date_exists") from None
    return _to_out(session, day, 0, now)


@router.post("/delivery-days/next")
def add_next_days(session: DbSession, now: Now) -> Added:
    return Added(added=add_upcoming_days(session, now.astimezone(BERLIN).date()))


@router.patch("/delivery-days/{day_id}")
def change_day(day_id: Id, data: DayChange, session: DbSession, now: Now) -> AdminDayOut:
    day = session.get(DeliveryDay, day_id, with_for_update=True)
    if day is None:
        raise HTTPException(404, {"code": "not_found"})
    if "is_open" in data.model_fields_set:
        day.is_open = data.is_open
    if data.deadline is not None:
        day.deadline_at = _checked_deadline(day.date, data.deadline)
    session.commit()
    return _to_out(session, day, count_orders(session, day.id), now)


class ShopSettings(FromRow):
    min_order_cents: Annotated[int, Field(ge=0, le=50_000)]
    delivery_fee_cents: Annotated[int, Field(ge=0, le=50_000)]
    # No defaults: an outdated form must not switch these off.
    free_delivery_from_cents: Annotated[int, Field(ge=1, le=50_000)] | None
    max_orders_per_day: Annotated[int, Field(ge=1, le=1000)] | None
    notice_de: OptionalText(200)
    notice_en: OptionalText(200)
    notice_until: Annotated[date | None, Blankable]


@router.get("/settings")
def get_settings(session: DbSession) -> ShopSettings:
    return ShopSettings.model_validate(session.get_one(Settings, 1))


@router.put("/settings")
def change_settings(data: ShopSettings, session: DbSession) -> ShopSettings:
    if (data.notice_de is None) != (data.notice_en is None):
        raise HTTPException(422, {"code": "both_languages"})
    shop = session.get_one(Settings, 1, with_for_update=True)
    for key, value in data.model_dump().items():
        setattr(shop, key, value)
    session.commit()
    return ShopSettings.model_validate(shop)
