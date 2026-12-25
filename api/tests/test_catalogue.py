from datetime import date

import pytest
from sqlalchemy import select

from app.models import DeliveryDay, Product


@pytest.fixture
def catalogue(client, shop):
    return lambda: client.get("/api/catalogue").json()


def find(session, slug):
    return session.scalar(select(Product).where(Product.slug == slug))


def test_catalogue_shape(catalogue):
    body = catalogue()
    assert body["settings"] == {
        "min_order_cents": 3000,
        "delivery_fee_cents": 200,
        "free_delivery_from_cents": None,
        "notice": None,
        "whatsapp_number": "",
        "demo_mode": True,
        "accounts": False,
    }
    assert [p["slug"] for p in body["products"]][:2] == ["chicken", "beef"]
    options = body["products"][0]["options"]
    assert [o["name_en"] for o in options] == ["karahi cut", "curry cut", "biryani cut"]
    assert options[0]["price_per_kg_cents"] == 799


def test_catalogue_hides_hidden_products(session, catalogue):
    find(session, "beef").hidden = True
    session.commit()
    assert "beef" not in [p["slug"] for p in catalogue()["products"]]


def test_catalogue_keeps_unavailable_products(session, catalogue):
    find(session, "beef").available = False
    session.commit()
    beef = next(p for p in catalogue()["products"] if p["slug"] == "beef")
    assert beef["available"] is False


def test_catalogue_leaves_out_closed_and_past_days(session, catalogue):
    # The clock in tests is 13 January 2027, so 12 January has passed.
    session.scalar(select(DeliveryDay).where(DeliveryDay.date == date(2027, 1, 15))).is_open = False
    session.commit()
    dates = [d["date"] for d in catalogue()["delivery_days"]]
    assert dates[0] == "2027-01-19"
    assert "2027-01-12" not in dates and "2027-01-15" not in dates
