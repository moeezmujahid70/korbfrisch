import json
from datetime import date

import pytest
from sqlalchemy import event, func, select

from app import orders
from app.limits import order_limiter
from app.models import DeliveryDay, Order, Settings
from tests.conftest import option


def set_price(session, slug, cents):
    option(session, slug).price_cents = cents
    session.commit()


def count_orders(session):
    return session.scalar(select(func.count(Order.id)))


def refusal(response):
    assert response.status_code == 409
    return response.json()["detail"]


def test_order_is_saved_with_server_total(client, valid_order):
    r = client.post("/api/orders", json=valid_order())
    assert r.status_code == 201
    assert r.json()["estimated_total_cents"] == 3676
    assert r.json()["number"].startswith("KF-")
    assert r.json()["delivery_date"] == "2027-01-15"


def test_same_token_creates_one_order(client, session, valid_order):
    body = valid_order()
    a, b = client.post("/api/orders", json=body), client.post("/api/orders", json=body)
    assert (a.status_code, b.status_code) == (201, 200)
    assert a.json()["public_code"] == b.json()["public_code"]
    assert count_orders(session) == 1


def test_simultaneous_same_token_returns_the_first_order(client, session, valid_order, monkeypatch):
    body = valid_order()
    first = client.post("/api/orders", json=body)
    real, calls = orders.find_by_token, []

    def misses_once(*args):
        calls.append(args)
        return None if len(calls) == 1 else real(*args)

    monkeypatch.setattr(orders, "find_by_token", misses_once)
    second = client.post("/api/orders", json=body)
    assert second.status_code == 200
    assert second.json()["public_code"] == first.json()["public_code"]
    assert count_orders(session) == 1


def test_retry_after_deadline_still_returns_the_saved_order(client, session, valid_order):
    body = valid_order()
    client.post("/api/orders", json=body)
    session.get(DeliveryDay, body["delivery_day_id"]).is_open = False
    session.commit()
    assert client.post("/api/orders", json=body).status_code == 200


def test_changed_price_is_refused_with_new_total(client, session, valid_order):
    body = valid_order()
    set_price(session, "mutton", 1799)
    r = client.post("/api/orders", json=body)
    assert refusal(r) == {"code": "price_changed", "total_cents": 3776}
    assert count_orders(session) == 0


@pytest.mark.parametrize(
    "typed,stored",
    [
        ("0151 23456789", "+4915123456789"),
        ("151 23456789", "+4915123456789"),
        ("49 151 23456789", "+4915123456789"),
        ("0911 1234567", "+499111234567"),
        ("+92 300 1234567", "+923001234567"),
        ("92 300 1234567", "+923001234567"),
        ("0092 300 1234567", "+923001234567"),
        ("91 98765 43210", "+919876543210"),
    ],
)
def test_phone_is_stored_internationally(client, session, valid_order, typed, stored):
    client.post("/api/orders", json=valid_order(phone=typed))
    assert session.scalar(select(Order.phone)) == stored


@pytest.mark.parametrize("phone", ["", "12", "hello"])
def test_invalid_phone_is_422(client, valid_order, phone):
    assert client.post("/api/orders", json=valid_order(phone=phone)).status_code == 422


@pytest.mark.parametrize("field", ["name", "address"])
def test_blank_required_text_is_422(client, valid_order, field):
    assert client.post("/api/orders", json=valid_order(**{field: "  "})).status_code == 422


def test_empty_optional_fields_are_stored_as_null(client, session, valid_order):
    r = client.post("/api/orders", json=valid_order(email="", room=" ", note=""))
    assert r.status_code == 201
    order = session.scalar(select(Order))
    assert (order.email, order.room, order.note) == (None, None, None)


def test_order_after_deadline_is_refused(client, session, valid_order):
    # The clock in tests is 13 January 2027.
    past = session.scalar(select(DeliveryDay.id).where(DeliveryDay.date == date(2027, 1, 12)))
    r = client.post("/api/orders", json=valid_order(delivery_day_id=past))
    assert refusal(r) == {"code": "delivery_closed"}


def test_unknown_delivery_day_is_refused(client, valid_order):
    r = client.post("/api/orders", json=valid_order(delivery_day_id=999_999))
    assert refusal(r) == {"code": "delivery_closed"}


def test_unavailable_option_is_refused_with_its_id(client, session, valid_order):
    body = valid_order()
    mutton = option(session, "mutton")
    mutton.available = False
    session.commit()
    r = client.post("/api/orders", json=body)
    assert refusal(r) == {"code": "unavailable", "option_ids": [mutton.id]}


@pytest.mark.parametrize("field,value", [("available", False), ("hidden", True)])
def test_option_of_withdrawn_product_is_unavailable(client, session, valid_order, field, value):
    body = valid_order()
    mutton = option(session, "mutton")
    setattr(mutton.product, field, value)
    session.commit()
    r = client.post("/api/orders", json=body)
    assert refusal(r) == {"code": "unavailable", "option_ids": [mutton.id]}


def test_unknown_option_is_unavailable(client, valid_order):
    r = client.post("/api/orders", json=valid_order(items=[{"option_id": 999_999, "quantity": 1}]))
    assert refusal(r) == {"code": "unavailable", "option_ids": [999_999]}


def test_subtotal_2999_is_below_minimum_and_3000_is_accepted(client, session, valid_order):
    lentils = option(session, "red-lentils")
    items = [{"option_id": lentils.id, "quantity": 1}]
    set_price(session, "red-lentils", 2999)
    r = client.post("/api/orders", json=valid_order(items=items, expected_total_cents=3199))
    assert refusal(r) == {"code": "below_minimum"}
    set_price(session, "red-lentils", 3000)
    r = client.post("/api/orders", json=valid_order(items=items, expected_total_cents=3200))
    assert r.status_code == 201


@pytest.mark.parametrize("quantity", [0, 21])
def test_quantity_must_be_1_to_20(client, session, valid_order, quantity):
    items = [{"option_id": option(session, "mutton").id, "quantity": quantity}]
    assert client.post("/api/orders", json=valid_order(items=items)).status_code == 422


def test_repeated_option_is_merged_and_still_limited(client, session, valid_order):
    mutton = option(session, "mutton").id
    twice = [{"option_id": mutton, "quantity": 1}] * 2
    r = client.post("/api/orders", json=valid_order(items=twice, expected_total_cents=3598))
    assert [i["quantity"] for i in r.json()["items"]] == [2]
    too_many = [{"option_id": mutton, "quantity": 11}] * 2
    assert client.post("/api/orders", json=valid_order(items=too_many)).status_code == 422


def test_empty_basket_is_422(client, valid_order):
    assert client.post("/api/orders", json=valid_order(items=[])).status_code == 422


def test_filled_spam_field_saves_nothing(client, session, valid_order):
    r = client.post("/api/orders", json=valid_order(website="http://spam.example"))
    assert r.status_code == 400
    assert count_orders(session) == 0


def test_too_many_orders_from_one_ip_is_429(client, valid_order):
    ip = {"X-Real-IP": "203.0.113.5"}
    for _ in range(order_limiter.max_events):
        assert client.post("/api/orders", json=valid_order(), headers=ip).status_code == 201
    assert client.post("/api/orders", json=valid_order(), headers=ip).status_code == 429
    other = {"X-Real-IP": "203.0.113.6"}
    assert client.post("/api/orders", json=valid_order(), headers=other).status_code == 201


@pytest.mark.parametrize("field", ["name", "address", "room", "note", "coupon"])
def test_text_the_database_cannot_store_is_refused(client, valid_order, field):
    r = client.post(
        "/api/orders",
        content=json.dumps(valid_order(**{field: "abc\x00def"})),
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 422


def test_line_breaks_are_kept(client, session, valid_order):
    assert client.post("/api/orders", json=valid_order(note="Bell\nMeier")).status_code == 201
    assert session.scalar(select(Order.note)) == "Bell\nMeier"


def test_orders_that_fail_to_save_count_towards_the_limit(
    client, session, valid_order, monkeypatch
):
    """Otherwise failing on purpose would be a way around the limit."""

    def fail():
        session.rollback()
        raise RuntimeError

    with monkeypatch.context() as broken:
        broken.setattr(session, "commit", fail)
        for _ in range(order_limiter.max_events):
            with pytest.raises(RuntimeError):
                client.post("/api/orders", json=valid_order())
    assert client.post("/api/orders", json=valid_order()).status_code == 429


def test_refused_and_repeated_orders_do_not_count_towards_the_limit(client, valid_order):
    order = valid_order()
    assert client.post("/api/orders", json=order).status_code == 201
    for _ in range(order_limiter.max_events):
        assert client.post("/api/orders", json=order).status_code == 200
        wrong_total = valid_order(expected_total_cents=1)
        assert client.post("/api/orders", json=wrong_total).status_code == 409
    assert client.post("/api/orders", json=valid_order()).status_code == 201


def test_public_order_has_no_personal_data(client, valid_order):
    code = client.post("/api/orders", json=valid_order()).json()["public_code"]
    r = client.get(f"/api/orders/{code}")
    assert r.status_code == 200
    assert set(r.json()) == {
        "public_code",
        "number",
        "source",
        "status",
        "delivery_date",
        "payment_method",
        "items",
        "delivery_fee_cents",
        "coupon_code",
        "estimated_discount_cents",
        "final_discount_cents",
        "estimated_total_cents",
        "final_total_cents",
    }
    for private in ("Alex", "15123456789", "alex@example.com", "Musterstra", "main door"):
        assert private not in r.text


def test_unknown_public_code_is_404(client, shop):
    assert client.get("/api/orders/nope").status_code == 404


def test_later_changes_do_not_change_saved_order(client, session, valid_order):
    code = client.post("/api/orders", json=valid_order()).json()["public_code"]
    before = client.get(f"/api/orders/{code}").json()
    set_price(session, "mutton", 9999)
    option(session, "mutton").product.name_en = "Lamb"
    session.get(Settings, 1).delivery_fee_cents = 900
    session.commit()
    session.expire_all()
    assert client.get(f"/api/orders/{code}").json() == before


def change_shop(session, **values):
    for key, value in values.items():
        setattr(session.get_one(Settings, 1), key, value)
    session.commit()


@pytest.mark.parametrize("start,fee", [(3476, 0), (3477, 200), (None, 200)])
def test_free_delivery_from_an_amount(client, session, valid_order, start, fee):
    change_shop(session, free_delivery_from_cents=start)
    r = client.post("/api/orders", json=valid_order(expected_total_cents=3476 + fee))
    assert r.status_code == 201
    assert r.json()["delivery_fee_cents"] == fee


def test_free_delivery_ended_during_checkout(client, session, valid_order):
    change_shop(session, free_delivery_from_cents=4000)
    r = client.post("/api/orders", json=valid_order(expected_total_cents=3476))
    assert refusal(r) == {"code": "price_changed", "total_cents": 3676}


def test_full_day(client, session, valid_order, make_order):
    change_shop(session, max_orders_per_day=2)
    make_order(status="cancelled")
    make_order()
    body = valid_order()
    assert client.post("/api/orders", json=body).status_code == 201
    assert refusal(client.post("/api/orders", json=valid_order()))["code"] == "delivery_closed"
    # The same order sent again after a lost answer.
    assert client.post("/api/orders", json=body).status_code == 200
    offered = [d["date"] for d in client.get("/api/catalogue").json()["delivery_days"]]
    assert offered[0] == "2027-01-19"


def test_day_is_locked_before_its_orders_are_counted(client, session, valid_order):
    """Otherwise two customers could both take the last place."""
    change_shop(session, max_orders_per_day=2)
    seen = []

    def remember(connection, cursor, sql, *rest):
        seen.append(sql)

    connection = session.connection()
    event.listen(connection, "before_cursor_execute", remember)
    try:
        assert client.post("/api/orders", json=valid_order()).status_code == 201
    finally:
        event.remove(connection, "before_cursor_execute", remember)
    lock = next(i for i, sql in enumerate(seen) if "delivery_days" in sql and "FOR UPDATE" in sql)
    count = next(i for i, sql in enumerate(seen) if "count(orders.id)" in sql)
    assert lock < count


def test_resend_that_waited_for_the_own_order_returns_it(client, session, valid_order, monkeypatch):
    """The second request looked before the first one was saved, and then found the day full."""
    change_shop(session, max_orders_per_day=1)
    body = valid_order()
    first = client.post("/api/orders", json=body)
    real, calls = orders.find_by_token, []

    def misses_once(*args):
        calls.append(args)
        return None if len(calls) == 1 else real(*args)

    monkeypatch.setattr(orders, "find_by_token", misses_once)
    second = client.post("/api/orders", json=body)
    assert second.status_code == 200
    assert second.json()["public_code"] == first.json()["public_code"]
    assert count_orders(session) == 1
