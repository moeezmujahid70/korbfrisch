from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import DeliveryDay, Order

BERLIN = ZoneInfo("Europe/Berlin")
DELIVERY_WEEKDAYS = {1, 4}  # Tuesday and Friday
DEADLINE = time(18, 0)


def get_now() -> datetime:
    """FastAPI dependency, so tests can set the clock."""
    return datetime.now(UTC)


def deadline_for(day: date) -> datetime:
    return datetime.combine(day - timedelta(days=1), DEADLINE, BERLIN)


def upcoming_dates(start: date, count: int) -> list[date]:
    dates: list[date] = []
    day = start
    while len(dates) < count:
        day += timedelta(days=1)
        if day.weekday() in DELIVERY_WEEKDAYS:
            dates.append(day)
    return dates


def is_orderable(day: DeliveryDay, now: datetime) -> bool:
    return day.is_open and now < day.deadline_at


def count_orders(session: Session, day_id: int) -> int:
    return session.scalar(
        select(func.count(Order.id)).where(
            Order.delivery_day_id == day_id, Order.status != "cancelled"
        )
    )


def full_days(session: Session, limit: int | None) -> set[int]:
    """Ids of the days that have as many orders as the founder can deliver."""
    if limit is None:
        return set()
    return set(
        session.scalars(
            select(Order.delivery_day_id)
            .where(Order.status != "cancelled")
            .group_by(Order.delivery_day_id)
            .having(func.count(Order.id) >= limit)
        )
    )


def _existing(session: Session) -> set[date]:
    return set(session.scalars(select(DeliveryDay.date)))


def add_upcoming_days(session: Session, start: date, count: int = 8) -> int:
    """Add the next `count` Tuesdays and Fridays that do not exist yet. Changes no other day."""
    existing = _existing(session)
    new = [day for day in upcoming_dates(start, len(existing) + count) if day not in existing]
    # A second tap at the same moment may have added them in the meantime.
    added = session.scalars(
        insert(DeliveryDay)
        .values([_open_day(day) for day in new[:count]])
        .on_conflict_do_nothing(index_elements=["date"])
        .returning(DeliveryDay.id)
    ).all()
    session.commit()
    return len(added)


def _open_day(day: date) -> dict[str, object]:
    return {"date": day, "deadline_at": deadline_for(day), "area": "Nürnberg", "is_open": True}
