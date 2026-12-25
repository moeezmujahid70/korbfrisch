import uuid
from datetime import UTC, date, datetime

import pytest
from sqlalchemy import func, select

from app.models import DeliveryDay, Order, Product, ProductOption, Settings


@pytest.fixture
def chat_order(session, shop):
    """1 kg red lentils, far below the minimum, for a day whose deadline has passed."""
    lentils = session.scalar(
        select(ProductOption).join(Product).where(Product.slug == "red-lentils")
    )
    late = DeliveryDay(date=date(2027, 1, 14), deadline_at=datetime(2027, 1, 12, tzinfo=UTC))
    session.add(late)
    session.commit()
    base = {
        "locale": "en",
        "name": "Alex Muster",
        "phone": "0151 23456789",
        "address": "Musterstraße 1",
        "delivery_day_id": late.id,
        "payment_method": "cash",
        "items": [{"option_id": lentils.id, "quantity": 1}],
        "expected_total_cents": 499,
    }
    return lambda **changes: base | {"client_token": str(uuid.uuid4())} | changes


def add(admin, body):
    return admin.post("/api/admin/orders", json=body)


def lentils(session):
    return session.scalar(select(Product).where(Product.slug == "red-lentils"))


def test_add_order_below_minimum_and_after_deadline(admin, chat_order):
    response = add(admin, chat_order())
    assert response.status_code == 201
    body = response.json()
    assert (body["status"], body["source"]) == ("new", "whatsapp_chat")
    assert (body["total_cents"], body["phone"]) == (499, "+4915123456789")
    assert admin.get(f"/api/admin/orders/{body['id']}").json() == body


def test_add_order_can_name_another_source(admin, chat_order):
    assert add(admin, chat_order(source="website")).json()["source"] == "website"
    assert add(admin, chat_order(source="letter")).status_code == 422


def test_add_order_still_calculates_prices(admin, chat_order):
    response = add(admin, chat_order(expected_total_cents=1))
    assert response.status_code == 409
    assert response.json()["detail"] == {"code": "price_changed", "total_cents": 499}


def test_add_order_refuses_hidden_product(admin, session, chat_order):
    lentils(session).hidden = True
    session.commit()
    assert add(admin, chat_order()).json()["detail"]["code"] == "unavailable"


def test_add_order_allows_sold_out_product(admin, session, chat_order):
    lentils(session).available = False
    lentils(session).options[0].available = False
    session.commit()
    assert add(admin, chat_order()).status_code == 201


def test_add_order_refuses_a_past_day(admin, session, chat_order):
    past = session.scalar(select(DeliveryDay).where(DeliveryDay.date == date(2027, 1, 12)))
    response = add(admin, chat_order(delivery_day_id=past.id))
    assert response.json()["detail"]["code"] == "delivery_closed"


def test_add_order_twice_with_same_token(admin, session, chat_order):
    body = chat_order()
    first, second = add(admin, body), add(admin, body)
    assert (first.status_code, second.status_code) == (201, 200)
    assert first.json()["id"] == second.json()["id"]
    assert session.scalar(select(func.count(Order.id))) == 1


def test_customer_rules_unchanged(client, session, chat_order):
    body = chat_order(source="website")
    assert client.post("/api/orders", json=body).json()["detail"]["code"] == "delivery_closed"
    friday = session.scalar(select(DeliveryDay).where(DeliveryDay.date == date(2027, 1, 15)))
    body["delivery_day_id"] = friday.id
    assert client.post("/api/orders", json=body).json()["detail"]["code"] == "below_minimum"
    body["source"] = "whatsapp_chat"
    assert client.post("/api/orders", json=body).status_code == 422


def test_order_options(admin, session, chat_order):
    lentils(session).available = False
    session.scalar(select(Product).where(Product.slug == "beef")).hidden = True
    closed = session.scalar(select(DeliveryDay).where(DeliveryDay.date == date(2027, 1, 15)))
    closed.is_open = False
    session.commit()
    body = admin.get("/api/admin/order-options").json()
    slugs = [p["slug"] for p in body["products"]]
    assert "red-lentils" in slugs and "beef" not in slugs
    days = {d["date"]: d["orderable"] for d in body["delivery_days"]}
    assert "2027-01-12" not in days
    assert (days["2027-01-14"], days["2027-01-15"], days["2027-01-19"]) == (False, False, True)
    assert body["min_order_cents"] == 3000 and body["delivery_fee_cents"] == 200
    assert body["free_delivery_from_cents"] is None


def test_founder_can_add_to_a_full_day(admin, session, make_order, valid_order):
    make_order()
    session.get_one(Settings, 1).max_orders_per_day = 1
    session.commit()
    assert add(admin, valid_order()).status_code == 201


def test_add_order_gets_free_delivery(admin, session, valid_order):
    session.get_one(Settings, 1).free_delivery_from_cents = 3476
    session.commit()
    response = add(admin, valid_order(expected_total_cents=3476))
    assert response.json()["delivery_fee_cents"] == 0
