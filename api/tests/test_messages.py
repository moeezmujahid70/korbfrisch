import pytest
from sqlalchemy import func, select

from app import texts
from app.channels import send
from app.config import settings
from app.models import Message, Notification
from app.notifications import SendError, send_due
from tests.conftest import NOW
from tests.test_telegram import OK, answers

MESSAGE = {
    "name": "Alex Muster",
    "contact": "0151 23456789",
    "text": "Do you have lamb?",
    "locale": "en",
}


def write(client, **changes):
    return client.post("/api/messages", json=MESSAGE | changes)


def inbox(admin):
    return admin.get("/api/admin/messages").json()


@pytest.fixture
def telegram(monkeypatch):
    monkeypatch.setattr(settings, "telegram_bot_token", "1:token")
    monkeypatch.setattr(settings, "telegram_chat_id", "-100")
    monkeypatch.setattr(settings, "shop_url", "https://shop.example")


def test_message_arrives_in_the_inbox(client, admin, shop):
    assert write(client).status_code == 204
    [message] = inbox(admin)
    assert message | MESSAGE | {"contact": "+4915123456789", "done": False} == message
    assert write(client, contact=" Alex@Example.com ").status_code == 204
    assert inbox(admin)[0]["contact"] == "Alex@example.com"


@pytest.mark.parametrize(
    "changes",
    [
        {"name": " "},
        {"text": ""},
        {"text": "x" * 2001},
        {"contact": ""},
        {"contact": "12"},
        {"contact": "alex@"},
        {"locale": "fr"},
    ],
)
def test_incomplete_messages_are_refused(client, session, changes):
    assert write(client, **changes).status_code == 422
    assert session.scalar(select(func.count(Message.id))) == 0


def test_bots_and_floods_are_stopped(client, session):
    assert write(client, website="https://spam.example").status_code == 400
    answers = [write(client).status_code for _ in range(11)]
    assert answers == [204] * 10 + [429]


def test_done_messages_come_last_and_can_be_deleted(client, admin, shop):
    for text in ("one", "two", "three"):
        write(client, text=text)
    third = inbox(admin)[0]
    assert third["text"] == "three"
    path = f"/api/admin/messages/{third['id']}"
    assert admin.patch(path, json={"done": True}).json()["done"] is True
    assert [m["text"] for m in inbox(admin)] == ["two", "one", "three"]
    assert admin.get("/api/admin/today").json()["open_messages"] == 2
    assert admin.delete(path).status_code == 204
    assert [m["text"] for m in inbox(admin)] == ["two", "one"]
    assert admin.delete(path).status_code == 404
    assert admin.patch(path, json={"done": True}).status_code == 404


def test_alert_without_any_details(client, session, telegram):
    write(client)
    http, requests = answers(OK)
    assert send_due(session, NOW, lambda row: send(row, http)) == 1
    body = requests[0].content.decode()
    assert "New message" in body and "https://shop.example/en/admin/messages" in body
    for private in ("Alex", "4915", "lamb"):
        assert private not in body
    assert texts.new_message("de").startswith("Neue Nachricht")


def test_alert_email(client, session, monkeypatch, telegram):
    monkeypatch.setattr(settings, "shop_alert_email", "team@shop.example")
    write(client)
    http, requests = answers(OK, OK)
    assert send_due(session, NOW, lambda row: send(row, http)) == 2
    assert sum(b"team@shop.example" in request.content for request in requests) == 1


def test_failed_alert_is_shown_until_the_message_is_done(client, admin, session, shop, telegram):
    def broken(row):
        raise SendError("timeout")

    write(client)
    send_due(session, NOW, broken)
    session.scalar(select(Notification)).attempts = 2
    session.commit()

    def problems():
        return admin.get("/api/admin/today").json()["alerts"]["problems"]

    assert problems() == [{"order_id": None, "number": None, "kind": "telegram"}]
    assert admin.post("/api/admin/alerts/retry").json() == {"retried": 1}
    session.scalar(select(Notification)).attempts = 2
    session.commit()
    path = f"/api/admin/messages/{inbox(admin)[0]['id']}"
    admin.patch(path, json={"done": True})
    assert problems() == []
    assert admin.delete(path).status_code == 204  # with its alert
    assert session.scalar(select(func.count(Notification.id))) == 0


@pytest.mark.parametrize(
    "typed", ["korbfrisch", "@korbfrisch", "https://t.me/korbfrisch", " t.me/korbfrisch/ "]
)
def test_telegram_name(client, admin, shop, typed):
    info = admin.get("/api/admin/info").json()
    answer = admin.put("/api/admin/info", json=info | {"telegram": typed})
    assert answer.json()["telegram"] == "korbfrisch"
    assert client.get("/api/catalogue").json()["info"]["telegram"] == "korbfrisch"


@pytest.mark.parametrize(
    "typed", ["abc", "my shop", "https://evil.example/shop", "a/../b", "ümlaut"]
)
def test_bad_telegram_name(admin, shop, typed):
    info = admin.get("/api/admin/info").json()
    assert admin.put("/api/admin/info", json=info | {"telegram": typed}).status_code == 422


def test_order_agreed_on_telegram(admin, shop, valid_order):
    answer = admin.post("/api/admin/orders", json=valid_order(source="telegram_chat"))
    assert answer.status_code == 201, answer.text
    assert answer.json()["source"] == "telegram_chat"
    assert len(admin.get("/api/admin/orders?source=telegram_chat").json()["orders"]) == 1


def test_customers_cannot_choose_the_chat_sources(client, shop, valid_order):
    assert client.post("/api/orders", json=valid_order(source="telegram_chat")).status_code == 422
