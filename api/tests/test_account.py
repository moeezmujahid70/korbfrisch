import json
import re
from datetime import timedelta

import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import account, email_design
from app.config import settings
from app.delivery import get_now
from app.main import app
from app.models import Customer, CustomerSession, LoginCode, Order
from tests.conftest import NOW

EMAIL = "alex@example.com"
DETAILS = {
    "name": "Alex Muster",
    "phone": "+4915123456789",
    "address": "Musterstraße 1",
    "room": "214",
    "payment_method": "bank_transfer",
    "addresses": [{"label": "Work", "address": "Arbeitsweg 2", "room": None}],
}
EMPTY = dict.fromkeys(DETAILS) | {"addresses": []}


@pytest.fixture
def mails(monkeypatch):
    """Everything sent to the email service. `mails.status` is its answer."""

    class Mails(list):
        status = 201

    sent = Mails()

    def handle(request):
        sent.append(json.loads(request.content))
        return httpx2.Response(sent.status, json={})

    monkeypatch.setattr(settings, "shop_email_key", "key")
    monkeypatch.setattr(settings, "shop_email_from", "shop@shop.example")
    monkeypatch.setattr(
        account, "email_client", lambda: httpx2.Client(transport=httpx2.MockTransport(handle))
    )
    return sent


def ask(client, email=EMAIL, locale="en"):
    return client.post("/api/account/code", json={"email": email, "locale": locale})


def code_in(mail):
    return re.search(r"\b\d{6}\b", mail["textContent"])[0]


def enter(client, code, email=EMAIL, **more):
    return client.post("/api/account/login", json={"email": email, "code": code} | more)


def later(**time):
    app.dependency_overrides[get_now] = lambda: NOW + timedelta(**time)


@pytest.fixture
def log_in(client, mails):
    """Logs in a new browser."""

    def go(email=EMAIL, **more):
        browser = TestClient(app, base_url="https://testserver")
        assert ask(browser, email).status_code == 204
        answer = enter(browser, code_in(mails[-1]), email, **more)
        assert answer.status_code == 200, answer.text
        return browser

    return go


def test_code_by_email(client, session, mails):
    assert ask(client, " Alex@Example.com ", "de").status_code == 204
    [mail] = mails
    code = code_in(mail)
    assert mail["to"] == [{"email": EMAIL}]
    assert code in mail["subject"] and "10 Minuten" in mail["textContent"]
    assert mail["htmlContent"] == email_design.login_code(code, "de")
    saved = session.scalar(select(LoginCode))
    assert saved.email == EMAIL and code not in saved.code_hash
    assert session.scalar(select(func.count(Customer.id))) == 0

    answer = enter(client, f" {code[:3]} {code[3:]} ")
    assert answer.json() == {"email": EMAIL} | EMPTY
    cookie = answer.headers["set-cookie"]
    assert "HttpOnly" in cookie and "Secure" in cookie and "SameSite=lax" in cookie
    assert answer.headers["cache-control"] == "no-store"
    assert client.cookies["kf_customer"] not in session.scalar(select(CustomerSession)).token_hash
    assert client.get("/api/account").json()["email"] == EMAIL


def test_same_email_is_the_same_account(session, log_in):
    first = log_in()
    first.put("/api/account", json=DETAILS)
    later(minutes=2)
    assert log_in("ALEX@example.com").get("/api/account").json()["name"] == "Alex Muster"
    assert session.scalar(select(func.count(Customer.id))) == 1


def test_a_code_works_once(client, mails):
    ask(client)
    assert enter(client, code_in(mails[0])).status_code == 200
    assert enter(client, code_in(mails[0])).json()["detail"] == {"code": "wrong_code"}


def test_a_code_ends_after_ten_minutes(client, mails):
    ask(client)
    later(minutes=10)
    assert enter(client, code_in(mails[0])).status_code == 401


def test_a_code_belongs_to_one_address(client, mails):
    ask(client)
    ask(client, "sam@example.com")
    assert enter(client, code_in(mails[0]), "sam@example.com").status_code == 401


def test_five_wrong_tries_end_the_code(client, mails):
    ask(client)
    right = code_in(mails[0])
    wrong = "000000" if right != "000000" else "111111"
    for _ in range(5):
        assert enter(client, wrong).status_code == 401
    assert enter(client, right).status_code == 401


def test_a_new_code_replaces_the_old_one(client, mails):
    ask(client)
    assert ask(client).json()["detail"] == {"code": "too_many"}
    later(seconds=61)
    assert ask(client).status_code == 204
    old, new = map(code_in, mails)
    if old != new:
        assert enter(client, old).status_code == 401
    assert enter(client, new).status_code == 200


def test_codes_per_address_are_limited(client, mails):
    for minute in range(0, 10, 2):
        later(minutes=minute)
        assert ask(client).status_code == 204
    later(minutes=12)
    assert ask(client).status_code == 429
    assert ask(client, "sam@example.com").status_code == 204
    assert len(mails) == 6


def test_guessing_from_one_connection_is_limited(client, mails):
    answers = [enter(client, "123456", f"a{n}@example.com").status_code for n in range(31)]
    assert answers == [401] * 30 + [429]


def test_email_service_down(client, mails, caplog):
    mails.status = 500
    answer = ask(client)
    assert (answer.status_code, answer.json()["detail"]) == (503, {"code": "email_failed"})
    assert EMAIL not in caplog.text
    mails.status = 201
    assert ask(client).status_code == 204  # without waiting a minute


def test_without_an_email_service_there_are_no_accounts(client, shop):
    assert client.get("/api/catalogue").json()["settings"]["accounts"] is False
    assert ask(client).json()["detail"] == {"code": "not_configured"}


def test_catalogue_says_that_accounts_exist(client, shop, mails):
    assert client.get("/api/catalogue").json()["settings"]["accounts"] is True


@pytest.mark.parametrize("email", ["", "alex", "a@b", "x" * 300 + "@example.com"])
def test_bad_address(client, mails, email):
    assert ask(client, email).status_code == 422
    assert mails == []


def test_details_are_saved(log_in):
    browser = log_in()
    answer = browser.put("/api/account", json=DETAILS | {"phone": "0151 23456789"})
    assert answer.json() == browser.get("/api/account").json() == {"email": EMAIL} | DETAILS
    assert browser.put("/api/account", json=DETAILS | {"phone": "12"}).status_code == 422
    assert browser.put("/api/account", json=EMPTY).json() == {"email": EMAIL} | EMPTY


def test_further_addresses(log_in):
    browser = log_in()
    browser.put("/api/account", json=DETAILS)
    # The login page saves the details of an order and knows nothing about these.
    without = {key: value for key, value in DETAILS.items() if key != "addresses"}
    assert browser.put("/api/account", json=without).json()["addresses"] == DETAILS["addresses"]
    home = {"label": " ", "address": " Heimweg 3 ", "room": "12"}
    answer = browser.put("/api/account", json=DETAILS | {"addresses": [home]}).json()
    assert answer["addresses"] == [{"label": None, "address": "Heimweg 3", "room": "12"}]
    assert browser.put("/api/account", json=DETAILS | {"addresses": []}).json()["addresses"] == []


@pytest.mark.parametrize(
    "addresses",
    [
        [{"address": "Heimweg 3"}] * 6,
        [{"address": " "}],
        [{"label": "Home"}],
        [{"address": "x" * 201}],
        [{"address": "Heimweg\x00"}],
    ],
)
def test_wrong_addresses(log_in, addresses):
    browser = log_in()
    assert browser.put("/api/account", json=DETAILS | {"addresses": addresses}).status_code == 422
    assert browser.get("/api/account").json()["addresses"] == []


def test_session_ends(log_in):
    browser = log_in()
    later(days=89)
    assert browser.get("/api/account").status_code == 200
    later(days=90)
    assert browser.get("/api/account").status_code == 401


def test_logging_out_ends_only_this_session(log_in):
    here = log_in()
    later(minutes=2)
    there = log_in()
    token = here.cookies["kf_customer"]
    assert here.post("/api/account/logout").status_code == 204
    here.cookies.set("kf_customer", token)
    assert here.get("/api/account").status_code == 401
    assert there.get("/api/account").status_code == 200


# Orders


def place(browser, body):
    answer = browser.post("/api/orders", json=body)
    assert answer.status_code == 201
    return answer.json()["public_code"]


def test_own_orders(client, log_in, valid_order):
    alex, sam = log_in(), log_in("sam@example.com")
    place(client, valid_order())
    first, second = place(alex, valid_order()), place(alex, valid_order())
    orders = alex.get("/api/account/orders").json()
    assert [order["public_code"] for order in orders] == [second, first]
    assert orders[0]["items"][0]["option_id"] == valid_order()["items"][0]["option_id"]
    assert orders[0]["status"] == "new"
    assert sam.get("/api/account/orders").json() == []
    for private in ("Alex Muster", "+49151", "Musterstraße"):
        assert private not in json.dumps(orders)


def test_first_order_fills_in_the_details(log_in, valid_order):
    browser = log_in()
    place(browser, valid_order())
    saved = browser.get("/api/account").json()
    assert (saved["name"], saved["phone"], saved["room"]) == (
        "Alex Muster",
        "+4915123456789",
        "214",
    )
    place(browser, valid_order(name="A Friend", address="Elsewhere 2"))
    assert browser.get("/api/account").json() == saved


def test_guest_order_is_added_with_its_code(client, session, log_in, valid_order):
    code = place(client, valid_order())
    alex = log_in(order_code=code)
    assert [o["public_code"] for o in alex.get("/api/account/orders").json()] == [code]
    # The code alone must not reveal who ordered.
    assert alex.get("/api/account").json()["name"] is None
    sam = log_in("sam@example.com", order_code=code)
    assert sam.get("/api/account/orders").json() == []
    assert len(alex.get("/api/account/orders").json()) == 1
    assert log_in("kim@example.com", order_code="unknown").get("/api/account").is_success


def test_logging_in_finds_earlier_guest_orders(client, log_in, valid_order):
    first = place(client, valid_order(email="Alex@Example.com"))
    second = place(client, valid_order(email=EMAIL))
    place(client, valid_order(email="sam@example.com"))
    place(client, valid_order(email=None))
    alex = log_in()
    orders = alex.get("/api/account/orders").json()
    assert [order["public_code"] for order in orders] == [second, first]
    # The orders may have been for someone else, so nothing typed into them is shown.
    assert alex.get("/api/account").json() == {"email": EMAIL} | EMPTY


def test_orders_of_another_account_stay_there(log_in, valid_order):
    sam = log_in("sam@example.com")
    code = place(sam, valid_order(email=EMAIL))
    assert log_in().get("/api/account/orders").json() == []
    assert [o["public_code"] for o in sam.get("/api/account/orders").json()] == [code]


def test_a_wrong_code_links_nothing(client, session, mails, valid_order):
    place(client, valid_order(email=EMAIL))
    ask(client)
    right = code_in(mails[-1])
    assert enter(client, "000000" if right != "000000" else "111111").status_code == 401
    assert session.scalar(select(Order.customer_id)) is None


def test_deleting_the_account_keeps_the_order(client, session, log_in, valid_order):
    browser = log_in()
    code = place(browser, valid_order())
    assert browser.delete("/api/account").status_code == 204
    assert browser.get("/api/account").status_code == 401
    for table in (Customer, CustomerSession, LoginCode):
        assert session.scalar(select(func.count()).select_from(table)) == 0
    session.expire_all()
    assert session.scalar(select(Order).where(Order.public_code == code)).customer_id is None
    assert client.get(f"/api/orders/{code}").status_code == 200


@pytest.mark.parametrize(
    "method, path",
    [("GET", ""), ("PUT", ""), ("DELETE", ""), ("GET", "/orders"), ("POST", "/logout")],
)
def test_needs_a_login(client, admin, method, path):
    client.cookies.set("kf_customer", "made-up")
    assert client.request(method, f"/api/account{path}", json=EMPTY).status_code == 401
    # The admin login is something else.
    admin_only = admin.request(method, f"/api/account{path}", json=EMPTY)
    assert admin_only.status_code == 401


def test_customers_cannot_open_the_admin_panel(log_in):
    browser = log_in()
    browser.cookies.set("kf_admin", browser.cookies["kf_customer"])
    assert browser.get("/api/admin/today").status_code == 401


def test_an_outdated_login_does_not_stop_an_order(client, valid_order):
    client.cookies.set("kf_customer", "outdated")
    place(client, valid_order())
