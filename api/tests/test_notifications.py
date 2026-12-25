import logging
import uuid
from datetime import date, timedelta

import pytest
from pydantic import ValidationError
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.config import Config, settings
from app.db import engine
from app.delivery import deadline_for
from app.models import DeliveryDay, Notification, Order
from app.notifications import SendError, Skip, send_due
from tests.conftest import NOW


@pytest.fixture
def channels(monkeypatch):
    for name, value in {
        "telegram_bot_token": "1:token",
        "telegram_chat_id": "-100",
        "shop_email_key": "key",
        "shop_email_from": "shop@shop.example",
        "shop_alert_email": "team@shop.example",
        "shop_url": "https://shop.example",
    }.items():
        monkeypatch.setattr(settings, name, value)


@pytest.fixture
def waiting(session, order):
    """One alert that is due now."""
    row = Notification(order_id=order.id, kind="telegram", next_attempt_at=NOW)
    session.add(row)
    session.commit()
    return row


def order_body(client, source):
    shop = client.get("/api/catalogue").json()
    option = next(p for p in shop["products"] if p["slug"] == "mutton")["options"][0]
    return {
        "client_token": str(uuid.uuid4()),
        "source": source,
        "locale": "de",
        "name": "Alex Muster",
        "phone": "0151 23456789",
        "address": "Musterstraße 1",
        "delivery_day_id": shop["delivery_days"][0]["id"],
        "payment_method": "cash",
        "items": [{"option_id": option["id"], "quantity": 2}],
        "expected_total_cents": option["price_cents"] * 2 + 200,
    }


def kinds(session):
    return sorted(session.scalars(select(Notification.kind)))


def fail(code, retry_after=None):
    def send(row):
        raise SendError(code, retry_after)

    return send


@pytest.mark.parametrize("source", ["website", "website_whatsapp"])
def test_website_order_creates_alerts(client, session, shop, channels, source):
    assert client.post("/api/orders", json=order_body(client, source)).status_code == 201
    assert kinds(session) == ["alert_email", "telegram"]


def test_same_order_twice_creates_one_alert(client, session, shop, channels):
    body = order_body(client, "website")
    assert [client.post("/api/orders", json=body).status_code for _ in range(2)] == [201, 200]
    assert kinds(session) == ["alert_email", "telegram"]


def test_order_added_by_hand_creates_no_alert(admin, session, shop, channels):
    body = order_body(admin, "whatsapp_chat")
    assert admin.post("/api/admin/orders", json=body).status_code == 201
    assert kinds(session) == []


def test_no_alerts_while_nothing_is_configured(client, session, shop):
    assert client.post("/api/orders", json=order_body(client, "website")).status_code == 201
    assert kinds(session) == []


def test_sent_once(session, waiting):
    sent = []
    assert send_due(session, NOW, sent.append) == 1
    assert send_due(session, NOW + timedelta(days=1), sent.append) == 0
    assert sent == [waiting]
    assert (waiting.status, waiting.attempts, waiting.sent_at) == ("sent", 1, NOW)


def test_failed_alert_is_retried(session, waiting):
    send_due(session, NOW, fail("timeout"))
    assert (waiting.status, waiting.attempts, waiting.last_error) == ("waiting", 1, "timeout")
    assert waiting.next_attempt_at == NOW + timedelta(seconds=60)
    sent = []
    assert send_due(session, NOW + timedelta(seconds=59), sent.append) == 0
    assert send_due(session, NOW + timedelta(seconds=60), sent.append) == 1
    assert (waiting.status, waiting.last_error) == ("sent", None)


def test_gives_up_after_six_tries(session, waiting):
    for day in range(6):
        assert waiting.status == "waiting"
        send_due(session, NOW + timedelta(days=day), fail("timeout"))
    assert (waiting.status, waiting.attempts, waiting.last_error) == ("failed", 6, "timeout")
    assert send_due(session, NOW + timedelta(days=9), fail("timeout")) == 0


def test_retry_after_is_respected(session, waiting):
    send_due(session, NOW, fail("http_429", retry_after=400))
    assert waiting.next_attempt_at == NOW + timedelta(seconds=400)


def test_retry_after_zero_does_not_use_up_all_tries(session, waiting):
    assert send_due(session, NOW, fail("http_429", retry_after=0)) == 1
    assert (waiting.attempts, waiting.next_attempt_at) == (1, NOW + timedelta(seconds=60))


def test_limit(session, make_order, waiting):
    session.add(Notification(order_id=make_order().id, kind="telegram", next_attempt_at=NOW))
    session.commit()
    sent = []
    assert send_due(session, NOW, sent.append, limit=1) == 1
    assert sent == [waiting]


def test_skipped(session, waiting):
    def send(row):
        raise Skip

    send_due(session, NOW, send)
    assert waiting.status == "skipped"


def test_unexpected_error_does_not_stop_the_queue(session, make_order, waiting, caplog):
    second = Notification(order_id=make_order().id, kind="telegram", next_attempt_at=NOW)
    session.add(second)
    session.commit()

    def send(row):
        if row is waiting:
            raise ValueError("secret details")

    with caplog.at_level(logging.DEBUG):
        send_due(session, NOW, send)
    assert (waiting.status, waiting.last_error) == ("waiting", "unexpected")
    assert second.status == "sent"
    assert "ValueError" in caplog.text
    assert "secret details" not in caplog.text


@pytest.fixture
def saved_alert(migrated):
    """Really saved, so that a second connection can see it."""
    day = DeliveryDay(date=date(2031, 1, 7), deadline_at=deadline_for(date(2031, 1, 7)))
    order = Order(
        public_code=uuid.uuid4().hex,
        client_token=uuid.uuid4(),
        source="website",
        locale="de",
        name="Alex Muster",
        phone="+4915123456789",
        address="Musterstraße 1",
        payment_method="cash",
        delivery_fee_cents=200,
        estimated_total_cents=200,
        delivery_day=day,
        notifications=[Notification(kind="telegram", next_attempt_at=NOW)],
    )
    with Session(engine) as s:
        s.add(order)
        s.commit()
        ids = order.id, day.id, order.notifications[0].id
    yield ids[2]
    with Session(engine) as s:
        s.execute(delete(Notification).where(Notification.order_id == ids[0]))
        s.execute(delete(Order).where(Order.id == ids[0]))
        s.execute(delete(DeliveryDay).where(DeliveryDay.id == ids[1]))
        s.commit()


def test_two_senders_do_not_share_a_row(saved_alert):
    with Session(engine) as first, Session(engine) as second:
        # While the first is claiming the row, the second passes over it without waiting.
        first.execute(
            select(Notification).where(Notification.id == saved_alert).with_for_update()
        ).one()
        assert send_due(second, NOW, fail("must not run")) == 0
        first.rollback()

        # While the first is sending, nothing is locked and the second still finds nothing.
        found = []

        def send(row):
            found.append(send_due(second, NOW, fail("must not run")))
            second.execute(update(Notification).values(last_error=None))
            second.rollback()

        assert send_due(first, NOW, send) == 1
        assert found == [0]


COMPLETE = {
    "TELEGRAM_BOT_TOKEN": "1:token",
    "TELEGRAM_CHAT_ID": "-100",
    "SHOP_EMAIL_KEY": "key",
    "SHOP_EMAIL_FROM": "shop@shop.example",
    "SHOP_ALERT_EMAIL": "team@shop.example",
    "SHOP_URL": "https://shop.example/",
}


def test_shop_url_must_be_a_full_address(monkeypatch):
    monkeypatch.setenv("SHOP_URL", "shop.example")
    with pytest.raises(ValidationError):
        Config(_env_file=None)


@pytest.mark.parametrize("value, language", [("", "en"), ("DE", "de")])
def test_language_is_forgiving(monkeypatch, value, language):
    monkeypatch.setenv("ALERT_LANGUAGE", value)
    assert Config(_env_file=None).alert_language == language


@pytest.mark.parametrize("missing", [None, *COMPLETE])
def test_half_configured_is_refused(monkeypatch, missing):
    for name, value in COMPLETE.items():
        monkeypatch.setenv(name, "" if name == missing else value)
    if missing in (None, "SHOP_ALERT_EMAIL"):
        assert Config(_env_file=None).shop_url == "https://shop.example"
    else:
        with pytest.raises(ValidationError) as error:
            Config(_env_file=None)
        assert "1:token" not in str(error.value)
