from datetime import UTC, date, datetime, timedelta

from app.delivery import deadline_for, is_orderable, upcoming_dates
from app.models import DeliveryDay


def test_deadline_is_18h_berlin_in_winter_and_summer():
    assert deadline_for(date(2027, 1, 12)).astimezone(UTC) == datetime(2027, 1, 11, 17, tzinfo=UTC)
    assert deadline_for(date(2027, 3, 30)).astimezone(UTC) == datetime(2027, 3, 29, 16, tzinfo=UTC)


def test_upcoming_dates():
    assert upcoming_dates(date(2027, 1, 10), 3) == [
        date(2027, 1, 12),
        date(2027, 1, 15),
        date(2027, 1, 19),
    ]


def test_upcoming_dates_leaves_out_the_start_day():
    assert upcoming_dates(date(2027, 1, 12), 1) == [date(2027, 1, 15)]


def test_day_closes_exactly_at_deadline():
    day = DeliveryDay(
        date=date(2027, 1, 12), deadline_at=deadline_for(date(2027, 1, 12)), is_open=True
    )
    assert is_orderable(day, day.deadline_at - timedelta(seconds=1))
    assert not is_orderable(day, day.deadline_at)


def test_closed_day_is_not_orderable():
    day = DeliveryDay(
        date=date(2027, 1, 12), deadline_at=deadline_for(date(2027, 1, 12)), is_open=False
    )
    assert not is_orderable(day, day.deadline_at - timedelta(days=1))
