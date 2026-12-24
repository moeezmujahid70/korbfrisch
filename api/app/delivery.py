from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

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
