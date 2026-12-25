from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.models import Customer, CustomerSession, LoginCode, Order
from tests.conftest import NOW

CUSTOMERS = "/api/admin/customers"
SEARCH = f"{CUSTOMERS}/search"


@pytest.fixture
def make_customer(session, shop):
    def make(email="alex@example.com", **fields):
        customer = Customer(email=email, **fields)
        session.add(customer)
        session.commit()
        return customer

    return make


@pytest.fixture
def alex(make_customer):
    return make_customer(
        name="Alex Muster",
        phone="+4915123456789",
        address="Musterstraße 1",
        room="214",
        payment_method="cash",
    )


def search(admin, query):
    return [c["email"] for c in admin.post(SEARCH, json={"query": query}).json()["customers"]]


def test_needs_login(client, alex):
    one = f"{CUSTOMERS}/{alex.id}"
    answers = [
        client.get(CUSTOMERS),
        client.post(SEARCH, json={}),
        client.get(one),
        client.delete(one),
    ]
    assert [a.status_code for a in answers] == [401] * 4


def test_list_newest_first_with_totals(admin, alex, make_customer, make_order):
    make_order(customer_id=alex.id)
    make_order(customer_id=alex.id, status="cancelled")
    make_order(customer_id=alex.id, final_total_cents=2500)
    make_order()  # a guest
    make_customer("new@example.com")
    body = admin.get(CUSTOMERS).json()
    assert [(c["email"], c["orders"], c["total_cents"]) for c in body["customers"]] == [
        ("new@example.com", 0, 0),
        ("alex@example.com", 2, 2198 + 2500),
    ]
    assert (body["next"], body["accounts"]) == (None, False)
    assert body["customers"][1]["phone"] == "+4915123456789"


def test_demo_orders_do_not_count_next_to_real_ones(admin, alex, make_order):
    make_order(customer_id=alex.id, demo=True)
    assert admin.get(CUSTOMERS).json()["customers"][0]["orders"] == 1
    make_order(customer_id=alex.id, demo=False)
    assert admin.get(CUSTOMERS).json()["customers"][0]["orders"] == 1


@pytest.mark.parametrize(
    "query,found",
    [
        ("muster", True),
        (" ALEX@ ", True),
        ("0151 234", True),
        ("+49 151", True),
        ("0049151", True),
        ("", True),
        ("%", False),
        ("_", False),
        ("0160", False),
        ("alex9", False),
        ("00", False),
    ],
)
def test_search(admin, alex, query, found):
    assert search(admin, query) == (["alex@example.com"] if found else [])


def test_pages(admin, make_customer):
    for n in range(51):
        make_customer(f"c{n}@example.com")
    first = admin.get(CUSTOMERS).json()
    second = admin.post(SEARCH, json={"before": first["next"]}).json()
    assert [len(first["customers"]), len(second["customers"])] == [50, 1]
    assert second["next"] is None
    first = admin.post(SEARCH, json={"query": "example"}).json()
    body = {"query": "example", "before": first["next"]}
    second = admin.post(SEARCH, json=body).json()
    assert [c["email"] for c in second["customers"]] == ["c0@example.com"]


def test_customer_page(admin, alex, make_order):
    first = make_order(customer_id=alex.id)
    second = make_order(customer_id=alex.id, status="cancelled")
    body = admin.get(f"{CUSTOMERS}/{alex.id}").json()
    assert (body["address"], body["room"], body["payment_method"]) == (
        "Musterstraße 1",
        "214",
        "cash",
    )
    assert [o["id"] for o in body["recent"]] == [second.id, first.id]
    assert (body["orders"], body["total_cents"]) == (1, 2198)
    assert admin.get(f"{CUSTOMERS}/999999").status_code == 404


def test_delete_keeps_orders(admin, session, alex, make_order):
    order = make_order(customer_id=alex.id)
    later = NOW + timedelta(days=1)
    session.add(CustomerSession(token_hash="x", customer_id=alex.id, expires_at=later))
    session.add(LoginCode(email=alex.email, code_hash="x", sent_at=NOW, expires_at=later))
    session.commit()
    path = f"{CUSTOMERS}/{alex.id}"
    assert admin.delete(path).status_code == 204
    session.expire_all()
    assert session.get(Order, order.id).customer_id is None
    for table in (Customer, CustomerSession, LoginCode):
        assert session.scalar(select(func.count()).select_from(table)) == 0
    assert admin.delete(path).status_code == 404
