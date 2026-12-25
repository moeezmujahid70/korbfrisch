import uuid
from datetime import UTC, date, datetime
from itertools import permutations

import pytest
from sqlalchemy import update

from app.admin.orders import final_price_cents
from app.delivery import get_now
from app.main import app
from app.models import OrderItem, Product, Settings

STATUSES = ("new", "confirmed", "packed", "delivered", "cancelled")
ALLOWED = {
    ("new", "confirmed"),
    ("confirmed", "packed"),
    ("packed", "delivered"),
    ("confirmed", "new"),
    ("packed", "confirmed"),
    ("delivered", "packed"),
    ("new", "cancelled"),
    ("confirmed", "cancelled"),
    ("packed", "cancelled"),
    ("cancelled", "new"),
}


def move(admin, order, old, new):
    return admin.patch(f"/api/admin/orders/{order.id}/status", json={"from": old, "to": new})


def seen(admin, order):
    """What a phone knows about the order after loading it."""
    body = admin.get(f"/api/admin/orders/{order.id}").json()
    keys = ("item_id", "final_weight_g", "final_price_cents")
    items = [(i["id"], i["final_weight_g"], i["final_price_cents"]) for i in body["items"]]
    return {
        "status": body["status"],
        "paid": body["paid"],
        "items": [dict(zip(keys, i, strict=True)) for i in items],
    }


def weigh(admin, order, *items, page=None):
    keys = ("item_id", "final_weight_g", "final_price_cents")
    body = {
        "items": [dict(zip(keys, i, strict=True)) for i in items],
        "seen": page or seen(admin, order),
    }
    return admin.put(f"/api/admin/orders/{order.id}/final", json=body)


@pytest.mark.parametrize(
    "unit, pack, grams, expected",
    [
        (1699, 1000, 1000, 1699),
        (1699, 1000, 1080, 1835),  # 1834.92
        (799, 1000, 950, 759),  # 759.05
        (1299, 5000, 5000, 1299),
        (1, 1000, 500, 1),  # exactly half a cent
    ],
)
def test_final_price(unit, pack, grams, expected):
    assert final_price_cents(unit, pack, grams) == expected


def test_detail_has_everything(admin, order):
    body = admin.get(f"/api/admin/orders/{order.id}").json()
    assert body["number"] == f"KF-{order.number}"
    assert (body["name"], body["phone"]) == ("Alex Muster", "+4915123456789")
    assert (body["total_cents"], body["is_final"]) == (1699 + 299 + 200, False)
    assert [i["category"] for i in body["items"]] == ["meat", "groceries"]
    assert admin.get("/api/admin/orders/999999").status_code == 404


@pytest.mark.parametrize("old, new", list(permutations(STATUSES, 2)))
def test_status_rules(admin, make_order, old, new):
    order = make_order(status=old)
    response = move(admin, order, old, new)
    if (old, new) in ALLOWED:
        assert (response.status_code, response.json()["status"]) == (200, new)
    else:
        assert response.status_code == 409
        assert response.json()["detail"]["code"] == "not_allowed"
        assert admin.get(f"/api/admin/orders/{order.id}").json()["status"] == old


def test_stale_status_change_is_refused(admin, order):
    assert move(admin, order, "new", "confirmed").status_code == 200
    response = move(admin, order, "new", "cancelled")
    assert response.status_code == 409
    assert response.json()["detail"] == {"code": "status_changed", "status": "confirmed"}


def test_paid(admin, order):
    path = f"/api/admin/orders/{order.id}/paid"
    assert admin.patch(path, json={"paid": True}).json()["paid"] is True
    assert admin.patch(path, json={"paid": False}).json()["paid"] is False


def test_final_weight_sets_total(admin, order):
    body = weigh(admin, order, (order.items[0].id, 1080, None)).json()
    assert body["items"][0]["final_price_cents"] == 1835
    assert body["items"][1]["final_price_cents"] is None
    assert (body["total_cents"], body["is_final"]) == (1835 + 299 + 200, True)
    assert body["estimated_total_cents"] == 1699 + 299 + 200


def test_estimate_of_other_lines_counts_the_quantity(admin, session, order):
    order.items[1].quantity = 3
    session.commit()
    body = weigh(admin, order, (order.items[0].id, 1000, None)).json()
    assert body["total_cents"] == 1699 + 3 * 299 + 200


def test_typed_price_beats_weight(admin, order):
    body = weigh(admin, order, (order.items[0].id, 1080, 1700)).json()
    assert body["items"][0]["final_price_cents"] == 1700
    assert body["items"][0]["final_weight_g"] == 1080


def test_clearing_all_weights_returns_to_estimate(admin, order):
    weigh(admin, order, (order.items[0].id, 1080, None))
    body = weigh(admin, order, (order.items[0].id, None, None)).json()
    assert body["items"][0]["final_weight_g"] is None
    assert (body["total_cents"], body["is_final"]) == (1699 + 299 + 200, False)


def test_final_item_from_other_order_is_refused(admin, make_order):
    order, other = make_order(), make_order()
    items = [(order.items[0].id, 1080, None), (other.items[0].id, 900, None)]
    response = weigh(admin, order, *items)
    assert response.status_code == 422
    assert admin.get(f"/api/admin/orders/{order.id}").json()["is_final"] is False


def test_cancelled_order_cannot_be_weighed(admin, make_order):
    order = make_order(status="cancelled")
    response = weigh(admin, order, (order.items[0].id, 1080, None))
    assert response.json()["detail"]["code"] == "not_allowed"


def test_second_phone_cannot_erase_weights(admin, order):
    """Two phones opened the order before either of them saved."""
    page = seen(admin, order)
    first, second = (item.id for item in order.items)
    assert weigh(admin, order, (first, 1200, None), page=page).status_code == 200
    response = weigh(admin, order, (first, None, None), (second, 900, None), page=page)
    assert (response.status_code, response.json()["detail"]["code"]) == (409, "order_changed")
    items = admin.get(f"/api/admin/orders/{order.id}").json()["items"]
    assert [i["final_weight_g"] for i in items] == [1200, None]


def test_order_paid_on_another_phone_is_not_changed(admin, order):
    page = seen(admin, order)
    admin.patch(f"/api/admin/orders/{order.id}/paid", json={"paid": True})
    response = weigh(admin, order, (order.items[0].id, 1200, None), page=page)
    assert (response.status_code, response.json()["detail"]["code"]) == (409, "order_changed")


def test_weighing_after_another_phone_cancelled_names_the_status(admin, order):
    page = seen(admin, order)
    move(admin, order, "new", "cancelled")
    response = weigh(admin, order, (order.items[0].id, 1200, None), page=page)
    assert response.status_code == 409
    assert response.json()["detail"] == {"code": "status_changed", "status": "cancelled"}


def test_today_uses_berlin_date(admin, make_order):
    order = make_order(status="confirmed")
    make_order(status="cancelled")
    app.dependency_overrides[get_now] = lambda: datetime(2027, 1, 14, 22, 30, tzinfo=UTC)
    assert admin.get("/api/admin/today").json()["deliveries"] == []
    app.dependency_overrides[get_now] = lambda: datetime(2027, 1, 14, 23, 30, tzinfo=UTC)
    today = admin.get("/api/admin/today").json()
    assert [o["id"] for o in today["deliveries"]] == [order.id]


def test_today_shows_new_orders_and_next_day(admin, make_order):
    first, second = make_order(), make_order()
    make_order(status="confirmed")
    today = admin.get("/api/admin/today").json()
    assert [o["id"] for o in today["new_orders"]] == [first.id, second.id]
    assert today["next_day"]["date"] == "2027-01-15"
    assert today["open_days"] == 7


def test_today_leaves_full_days_out_of_open_days(admin, session, order):
    session.get_one(Settings, 1).max_orders_per_day = 1
    session.commit()
    today = admin.get("/api/admin/today").json()
    assert today["open_days"] == 6
    assert today["next_day"]["date"] == "2027-01-15"


def test_unpaid_uses_final_total_and_skips_the_rest(admin, make_order):
    weighed = make_order(status="delivered")
    weigh(admin, weighed, (weighed.items[0].id, 1080, None))
    estimated = make_order(status="confirmed")
    make_order(status="new")
    make_order(status="cancelled")
    make_order(status="delivered", paid=True)
    unpaid = admin.get("/api/admin/today").json()["unpaid"]
    assert (unpaid["count"], unpaid["total_cents"]) == (2, 2334 + 2198)
    assert {o["id"] for o in unpaid["orders"]} == {weighed.id, estimated.id}


def test_no_unpaid_orders(admin, shop):
    unpaid = admin.get("/api/admin/today").json()["unpaid"]
    assert unpaid == {"count": 0, "total_cents": 0, "orders": []}


def test_filters_combine(admin, make_order):
    wanted = make_order(status="confirmed", source="whatsapp_chat", day=date(2027, 1, 19))
    make_order(status="confirmed", source="whatsapp_chat")
    make_order(status="new", source="whatsapp_chat", day=date(2027, 1, 19))
    make_order(status="confirmed", source="whatsapp_chat", day=date(2027, 1, 19), paid=True)
    make_order(status="confirmed", day=date(2027, 1, 19))
    query = {
        "status": "confirmed",
        "source": "whatsapp_chat",
        "paid": "false",
        "delivery_day_id": wanted.delivery_day_id,
    }
    found = admin.get("/api/admin/orders", params=query).json()
    assert [o["id"] for o in found["orders"]] == [wanted.id]
    assert found["next"] is None


@pytest.mark.parametrize("prefix", ["", "KF-", "kf-", " kf"])
def test_find_by_number(admin, make_order, prefix):
    make_order()
    wanted = make_order()
    found = admin.get("/api/admin/orders", params={"number": f"{prefix}{wanted.number}"}).json()
    assert [o["id"] for o in found["orders"]] == [wanted.id]


def test_pages_do_not_overlap(admin, make_order):
    ids = [make_order().id for _ in range(60)]
    first = admin.get("/api/admin/orders").json()
    second = admin.get("/api/admin/orders", params={"before": first["next"]}).json()
    assert (len(first["orders"]), len(second["orders"])) == (50, 10)
    assert [o["id"] for o in first["orders"] + second["orders"]] == ids[::-1]
    assert second["next"] is None


def test_public_order_shows_final_total_but_no_customer_details(admin, client, order):
    path = f"/api/orders/{order.public_code}"
    assert client.get(path).json()["final_total_cents"] is None
    weigh(admin, order, (order.items[0].id, 1080, None))
    response = client.get(path)
    assert response.json()["final_total_cents"] == 1835 + 299 + 200
    for secret in (order.name, order.phone, order.address):
        assert secret not in response.text


def test_category_stays_after_product_moves(admin, client, session, shop):
    options = client.get("/api/catalogue").json()["products"]
    mutton = next(p for p in options if p["slug"] == "mutton")
    day = client.get("/api/catalogue").json()["delivery_days"][0]["id"]
    body = {
        "client_token": str(uuid.uuid4()),
        "source": "whatsapp_chat",
        "locale": "de",
        "name": "Alex Muster",
        "phone": "0151 23456789",
        "address": "Musterstraße 1",
        "delivery_day_id": day,
        "payment_method": "cash",
        "items": [{"option_id": mutton["options"][0]["id"], "quantity": 1}],
        "expected_total_cents": mutton["options"][0]["price_cents"] + 200,
    }
    order = admin.post("/api/admin/orders", json=body).json()
    session.get(Product, mutton["id"]).category = "groceries"
    session.commit()
    path = f"/api/admin/orders/{order['id']}"
    assert admin.get(path).json()["items"][0]["category"] == "meat"
    # Orders from before the category was copied follow the product.
    session.execute(update(OrderItem).values(copied_category=None))
    session.commit()
    assert admin.get(path).json()["items"][0]["category"] == "groceries"


def test_overdue(admin, make_order):
    yesterday = date(2027, 1, 12)
    late = [
        make_order(day=yesterday, status="confirmed"),
        make_order(day=yesterday, status="packed", paid=True),
    ]
    for status in ("new", "delivered", "cancelled"):
        make_order(day=yesterday, status=status)
    make_order(day=date(2027, 1, 13), status="packed")
    overdue = admin.get("/api/admin/today").json()["overdue"]
    assert [o["id"] for o in overdue] == [o.id for o in late]
