from datetime import UTC, date, datetime

import pytest
from sqlalchemy import select

from app import delivery
from app.models import DeliveryDay

DAYS = "/api/admin/delivery-days"


def days(admin):
    return {d["date"]: d for d in admin.get(DAYS).json()}


def code(response):
    return response.status_code, response.json()["detail"]["code"]


def deadline(response):
    return datetime.fromisoformat(response.json()["deadline_at"]).astimezone(UTC)


def test_list_starts_today_and_counts_orders(admin, make_order):
    make_order()
    make_order(status="delivered")
    make_order(status="cancelled")
    found = days(admin)
    assert "2027-01-12" not in found
    friday = found["2027-01-15"]
    assert (friday["orders"], friday["is_open"], friday["orderable"]) == (2, True, True)
    assert friday["deadline"] == "2027-01-14T18:00"
    assert found["2027-01-19"]["orders"] == 0


def test_default_deadline_across_clock_change(admin, shop):
    response = admin.post(DAYS, json={"date": "2027-03-29"})
    assert response.status_code == 201
    assert deadline(response) == datetime(2027, 3, 28, 16, tzinfo=UTC)
    winter = admin.post(DAYS, json={"date": "2027-03-28"})
    assert deadline(winter) == datetime(2027, 3, 27, 17, tzinfo=UTC)


def test_own_deadline_is_berlin_time(admin, shop):
    response = admin.post(DAYS, json={"date": "2027-01-20", "deadline": "2027-01-19T12:30"})
    assert deadline(response) == datetime(2027, 1, 19, 11, 30, tzinfo=UTC)
    assert response.json()["deadline"] == "2027-01-19T12:30"


def test_date_twice(admin, shop):
    assert code(admin.post(DAYS, json={"date": "2027-01-15"})) == (409, "date_exists")


@pytest.mark.parametrize(
    "body",
    [
        {"date": "2027-01-12"},
        {"date": "2029-01-20"},  # more than a year ahead, probably a typing mistake
        {"date": "2027-01-20", "deadline": "2027-01-21T00:00"},
    ],
)
def test_past_date_and_late_deadline(admin, shop, body):
    assert code(admin.post(DAYS, json=body)) == (422, "bad_date")


def test_deadline_with_a_time_zone_is_refused(admin, shop):
    body = {"date": "2027-01-20", "deadline": "2027-01-19T12:30Z"}
    assert admin.post(DAYS, json=body).status_code == 422


def test_change_deadline(admin, shop):
    path = f"{DAYS}/{days(admin)['2027-01-15']['id']}"
    response = admin.patch(path, json={"deadline": "2027-01-15T08:00"})
    assert deadline(response) == datetime(2027, 1, 15, 7, tzinfo=UTC)
    assert response.json()["is_open"] is True
    assert code(admin.patch(path, json={"deadline": "2027-01-16T08:00"})) == (422, "bad_date")
    assert admin.patch(path, json={"is_open": None}).status_code == 422
    assert admin.patch(f"{DAYS}/999999", json={"is_open": False}).status_code == 404


def test_add_next_days(admin, shop):
    before = days(admin)
    closed = before["2027-01-19"]
    admin.patch(f"{DAYS}/{closed['id']}", json={"is_open": False})
    assert admin.post(f"{DAYS}/next").json() == {"added": 8}
    after = days(admin)
    new = sorted(after.keys() - before.keys())
    assert new[0] == "2027-02-09"
    assert len(new) == 8
    assert {date.fromisoformat(d).weekday() for d in new} == {1, 4}
    assert after["2027-01-19"]["is_open"] is False


def test_closed_day_leaves_shop_but_keeps_orders(admin, client, order):
    path = f"{DAYS}/{order.delivery_day_id}"
    assert admin.patch(path, json={"is_open": False}).json()["orders"] == 1
    offered = [d["date"] for d in client.get("/api/catalogue").json()["delivery_days"]]
    assert offered[0] == "2027-01-19"
    assert admin.get(f"/api/admin/orders/{order.id}").json()["status"] == "new"


SETTINGS = {
    "min_order_cents": 3000,
    "delivery_fee_cents": 200,
    "free_delivery_from_cents": None,
    "max_orders_per_day": None,
    "notice_de": None,
    "notice_en": None,
    "notice_until": None,
}


def test_new_fee_applies_to_new_orders_only(admin, client, order):
    path = "/api/admin/settings"
    assert admin.get(path).json() == SETTINGS
    changed = SETTINGS | {"min_order_cents": 2500, "delivery_fee_cents": 0}
    assert admin.put(path, json=changed).json() == changed
    settings = client.get("/api/catalogue").json()["settings"]
    assert (settings["min_order_cents"], settings["delivery_fee_cents"]) == (2500, 0)
    assert admin.get(f"/api/admin/orders/{order.id}").json()["total_cents"] == 2198


@pytest.mark.parametrize("cents", [-1, 50_001, 2.5, None])
def test_settings_limits(admin, shop, cents):
    body = SETTINGS | {"delivery_fee_cents": cents}
    assert admin.put("/api/admin/settings", json=body).status_code == 422


@pytest.mark.parametrize(
    "field,value",
    [
        ("free_delivery_from_cents", 0),
        ("free_delivery_from_cents", 50_001),
        ("max_orders_per_day", 0),
        ("max_orders_per_day", 1001),
        ("notice_de", "x" * 201),
    ],
)
def test_new_settings_limits(admin, shop, field, value):
    response = admin.put("/api/admin/settings", json=SETTINGS | {field: value})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"][:2] == ["body", field]


def test_outdated_form_is_refused(admin, shop):
    body = {"min_order_cents": 3000, "delivery_fee_cents": 200}
    assert admin.put("/api/admin/settings", json=body).status_code == 422


def test_notice_needs_both_languages(admin, shop):
    body = SETTINGS | {"notice_de": "Hallo", "notice_en": "  "}
    assert code(admin.put("/api/admin/settings", json=body)) == (422, "both_languages")


@pytest.mark.parametrize("until,shown", [(None, True), ("2027-01-13", True), ("2027-01-12", False)])
def test_notice_ends_after_its_last_day(admin, client, shop, until, shown):
    body = SETTINGS | {"notice_de": "Hallo", "notice_en": "Hello", "notice_until": until}
    assert admin.put("/api/admin/settings", json=body).json() == body
    notice = client.get("/api/catalogue").json()["settings"]["notice"]
    assert notice == ({"text_de": "Hallo", "text_en": "Hello"} if shown else None)


def test_missing_hour_in_spring_is_still_a_valid_deadline(admin, session, shop):
    admin.post(DAYS, json={"date": "2027-03-28", "deadline": "2027-03-28T02:30"})
    saved = session.scalar(select(DeliveryDay).where(DeliveryDay.date == date(2027, 3, 28)))
    assert saved.deadline_at.astimezone(UTC) == datetime(2027, 3, 28, 1, 30, tzinfo=UTC)


def test_adding_days_twice_at_the_same_moment(session, shop, monkeypatch):
    """The second tap does not see the days of the first one yet."""
    monkeypatch.setattr(delivery, "_existing", lambda session: set())
    assert delivery.add_upcoming_days(session, date(2027, 1, 10)) == 0


def test_list_marks_full_days(admin, session, order):
    admin.put("/api/admin/settings", json=SETTINGS | {"max_orders_per_day": 1})

    def full():
        options = admin.get("/api/admin/order-options").json()["delivery_days"]
        for found in (days(admin), {d["date"]: d for d in options}):
            assert found["2027-01-15"]["orderable"] is True
            assert found["2027-01-19"]["full"] is False
            yield found["2027-01-15"]["full"]

    assert list(full()) == [True, True]
    path = f"{DAYS}/{order.delivery_day_id}"
    assert admin.patch(path, json={"is_open": True}).json()["full"] is True
    order.status = "cancelled"
    session.commit()
    assert list(full()) == [False, False]
