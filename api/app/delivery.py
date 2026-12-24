from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import DeliveryDay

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


def add_upcoming_days(session: Session, start: date, count: int = 8) -> int:
    """Add the next `count` Tuesdays and Fridays that do not exist yet. Changes no other day."""
    existing = set(session.scalars(select(DeliveryDay.date)))
    new = [day for day in upcoming_dates(start, len(existing) + count) if day not in existing]
    session.add_all(DeliveryDay(date=day, deadline_at=deadline_for(day)) for day in new[:count])
    session.commit()
    return len(new[:count])
