from datetime import date

import pytest
from sqlalchemy import select

from app.models import OrderItem, Product


@pytest.fixture
def item(session, make_order):
    """An order with one line, by default confirmed for Friday 15 January."""

    def add(slug="mutton", quantity=1, status="confirmed", cut=None, **order):
        saved = make_order(slugs=(slug,), status=status, **order)
        line = saved.items[0]
        line.quantity = quantity
        if cut is not None:
            option = line.product.options[cut]
            line.option_id = option.id
            line.option_name_de, line.option_name_en = option.name_de, option.name_en
            line.pack_amount = option.pack_amount
        session.commit()
        return line

    return add


def load(admin, line):
    day = line.order.delivery_day_id
    return admin.get(f"/api/admin/butcher-list?delivery_day_id={day}").json()


def short(body):
    return [(i["name_en"], i["option_name_en"], i["packs"], i["total_g"]) for i in body["lines"]]


def test_adds_up_by_product_and_cut(admin, item):
    item(quantity=2)
    item("chicken", cut=0)
    item("chicken", cut=1, quantity=2)
    line = item(quantity=3)
    body = load(admin, line)
    cuts = [o.name_en for o in admin_options(line, "chicken")]
    assert short(body) == [
        ("Chicken", cuts[0], 1, 1000),
        ("Chicken", cuts[1], 2, 2000),
        ("Mutton", "curry cut", 5, 5000),
    ]
    assert (body["date"], body["orders"], body["waiting"]) == ("2027-01-15", 4, 0)
    assert body["total_g"] == 8000


def admin_options(line, slug):
    from sqlalchemy.orm import object_session

    product = object_session(line).scalar(select(Product).where(Product.slug == slug))
    return product.options


def test_only_meat_of_this_day(admin, item):
    item("red-lentils")
    item(day=date(2027, 1, 19), quantity=7)
    body = load(admin, item())
    assert short(body) == [("Mutton", "curry cut", 1, 1000)]


def test_status(admin, item):
    for status in ("confirmed", "packed", "delivered"):
        item(status=status)
    item(status="cancelled", quantity=5)
    body = load(admin, item(status="new", quantity=5))
    assert short(body) == [("Mutton", "curry cut", 3, 3000)]
    assert (body["orders"], body["waiting"]) == (3, 1)


def test_waiting_counts_only_orders_with_meat(admin, item):
    line = item("red-lentils", status="new")
    assert load(admin, line)["waiting"] == 0


def test_lines_are_named_as_ordered(admin, session, item):
    """Turning one cut into another must not change what earlier customers ordered."""
    line = item()
    option = line.product.options[0]
    option.name_de, option.name_en = "ganze Keule", "whole leg"
    session.commit()
    item(quantity=2)
    assert short(load(admin, line)) == [
        ("Mutton", "curry cut", 1, 1000),
        ("Mutton", "whole leg", 2, 2000),
    ]


def test_changed_pack_size_gives_two_lines(admin, session, item):
    line = item(quantity=2)
    item().pack_amount = 500
    session.commit()
    lines = load(admin, line)["lines"]
    assert [(i["pack_amount"], i["packs"], i["total_g"]) for i in lines] == [
        (1000, 2, 2000),
        (500, 1, 500),
    ]


def test_meat_stays_after_product_moves(admin, session, item):
    line = item()
    session.execute(OrderItem.__table__.update().values(copied_category="meat"))
    line.product.category = "groceries"
    session.commit()
    assert len(load(admin, line)["lines"]) == 1


def test_no_customer_details(admin, item):
    line = item(note="Secret note")
    response = admin.get(f"/api/admin/butcher-list?delivery_day_id={line.order.delivery_day_id}")
    for secret in ("Alex", line.order.phone, line.order.address, "Secret note", "KF-"):
        assert secret not in response.text


def test_unknown_day_and_empty_day(admin, client, item):
    assert admin.get("/api/admin/butcher-list?delivery_day_id=999999").status_code == 404
    assert client.get("/api/admin/butcher-list?delivery_day_id=1").status_code == 401
    body = load(admin, item("red-lentils"))
    assert (body["lines"], body["total_g"], body["orders"]) == ([], 0, 0)


def test_today_links_the_nearest_day_with_orders(admin, item):
    def linked():
        return admin.get("/api/admin/today").json()["butcher_day"]

    assert linked() is None
    item(day=date(2027, 1, 12))  # yesterday
    item(day=date(2027, 1, 15), status="cancelled")
    assert linked() is None
    later = item(day=date(2027, 1, 22))
    item(day=date(2027, 1, 29))
    assert linked() == {"id": later.order.delivery_day_id, "date": "2027-01-22"}


def test_packs_say_whether_the_weight_is_approximate(admin, session, item):
    line = item()
    assert load(admin, line)["lines"][0]["approx"] is True
    line.product.options[0].pack_approx = False
    session.commit()
    assert load(admin, line)["lines"][0]["approx"] is False
