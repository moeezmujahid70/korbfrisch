import json
import logging
from datetime import date

import httpx2
import pytest

from app import notifications, telegram_setup, texts
from app.channels import send, send_telegram
from app.config import settings
from app.models import Notification
from app.notifications import SendError

TOKEN = "123:very-secret"


@pytest.fixture(autouse=True)
def telegram(monkeypatch):
    monkeypatch.setattr(settings, "telegram_bot_token", TOKEN)
    monkeypatch.setattr(settings, "telegram_chat_id", "-100")
    monkeypatch.setattr(settings, "shop_url", "https://shop.example")


def answers(*responses):
    """A fake Telegram that gives these answers and keeps the requests."""
    requests = []

    def handle(request):
        requests.append(request)
        response = responses[len(requests) - 1]
        if isinstance(response, Exception):
            raise response
        return response

    return httpx2.Client(transport=httpx2.MockTransport(handle)), requests


def refused(status, **parameters):
    return httpx2.Response(status, json={"ok": False, "parameters": parameters})


OK = httpx2.Response(200, json={"ok": True})


@pytest.fixture
def big_order(make_order):
    return make_order(
        estimated_total_cents=123456,
        note="Secret note",
        email="alex@example.com",
        room="Room 77",
    )


def test_alert_text(big_order):
    link = f"https://shop.example/en/admin/orders/{big_order.id}"
    assert texts.new_order(big_order, "en") == (
        f"DEMO\nNew order KF-{big_order.number}\nDelivery: Friday, 15 January\n"
        f"Total: €1,234.56\nFrom: Website\n{link}"
    )
    assert texts.new_order(big_order, "de") == (
        f"DEMO\nNeue Bestellung KF-{big_order.number}\nLieferung: Freitag, 15. Januar\n"
        f"Summe: 1.234,56 €\nÜber: Website\n{link.replace('/en/', '/de/')}"
    )


def test_no_demo_mark_after_launch(order, monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", False)
    assert texts.new_order(order, "en").startswith("New order KF-")


@pytest.mark.parametrize("locale", ["de", "en"])
def test_alert_has_nothing_personal(big_order, locale):
    text = texts.new_order(big_order, locale)
    o = big_order
    secrets = [o.name, "Alex", o.phone, o.address, o.room, o.note, o.email]
    secrets += [name for item in o.items for name in (item.name_de, item.name_en)]
    for secret in secrets:
        assert secret not in text


@pytest.mark.parametrize(
    "day, de, en",
    [
        (date(2027, 3, 2), "Dienstag, 2. März", "Tuesday, 2 March"),
        (date(2027, 12, 31), "Freitag, 31. Dezember", "Friday, 31 December"),
    ],
)
def test_days(day, de, en):
    assert (texts.day(day, "de"), texts.day(day, "en")) == (de, en)


def test_message_is_sent_to_the_group():
    http, requests = answers(OK)
    send_telegram("Hello", http)
    assert str(requests[0].url) == f"https://api.telegram.org/bot{TOKEN}/sendMessage"
    body = json.loads(requests[0].content)
    assert (body["chat_id"], body["text"]) == ("-100", "Hello")
    assert body["link_preview_options"] == {"is_disabled": True}


def test_group_became_supergroup():
    http, requests = answers(refused(400, migrate_to_chat_id=-100999), OK)
    send_telegram("Hello", http)
    assert json.loads(requests[1].content)["chat_id"] == -100999


@pytest.mark.parametrize(
    "answer, code, retry_after",
    [
        (httpx2.ConnectTimeout(f"bot{TOKEN}"), "timeout", None),
        (httpx2.ConnectError(f"bot{TOKEN}"), "network", None),
        (refused(401), "http_401", None),
        (refused(429, retry_after=30), "http_429", 30),
        (httpx2.Response(502, text=f"<html>bot{TOKEN}"), "http_502", None),
    ],
)
def test_errors_have_a_code_and_never_the_token(caplog, answer, code, retry_after):
    http, _ = answers(answer)
    with caplog.at_level(logging.DEBUG), pytest.raises(SendError) as error:
        send_telegram("Hello", http)
    assert (error.value.code, error.value.retry_after) == (code, retry_after)
    # The original error, which holds the address, must not be shown with it.
    assert error.value.__context__ is None or error.value.__suppress_context__
    assert TOKEN not in caplog.text + str(error.value)


def test_token_is_not_logged_on_success(caplog):
    http, _ = answers(OK)
    with caplog.at_level(logging.DEBUG):
        send_telegram("Hello", http)
    assert TOKEN not in caplog.text


def test_alert_uses_the_chosen_language(session, order, monkeypatch):
    monkeypatch.setattr(settings, "alert_language", "de")
    http, requests = answers(OK)
    row = Notification(kind="telegram", order_id=order.id)
    session.add(row)
    session.commit()
    send(row, http)
    assert "Neue Bestellung" in json.loads(requests[0].content)["text"]


def test_no_transaction_is_open_while_sending(session, order):
    """Otherwise one slow answer could block a migration and then the whole shop."""
    row = Notification(kind="telegram", order_id=order.id)
    session.add(row)
    session.commit()
    open_ones = []

    def handle(request):
        open_ones.append(session.in_transaction())
        return OK

    send(row, httpx2.Client(transport=httpx2.MockTransport(handle)))
    assert open_ones == [False]


def test_background_thread_survives_errors(monkeypatch, caplog):
    """The database can be away for a moment."""
    rounds = []

    def send_due(session, now, send, limit):
        rounds.append(now)
        assert limit == 1  # so that every claim uses the current time
        if len(rounds) == 1:
            raise RuntimeError("secret details")
        return 0

    monkeypatch.setattr(settings, "send_alerts", True)
    monkeypatch.setattr(notifications, "CHECK_EVERY", 0.01)
    monkeypatch.setattr(notifications, "send_due", send_due)
    with notifications.sending() as thread:
        thread.join(0.3)
        assert thread.is_alive()
    assert not thread.is_alive()
    assert len(rounds) > 1
    assert "secret details" not in caplog.text


def update(chat_id, title="Orders", kind="group", key="message", **more):
    return {key: {"chat": {"id": chat_id, "title": title, "type": kind}, **more}}


def test_setup_finds_groups():
    updates = [
        update(5, kind="private"),
        update(-1, key="my_chat_member"),
        update(-1),
        update(-2, title="Old", migrate_to_chat_id=-1002),
        update(-1002, title="New", kind="supergroup"),
    ]
    assert telegram_setup.find_groups(updates) == {-1: "Orders", -1002: "New"}


def test_setup_sends_a_test_and_prints_the_id(capsys):
    found = httpx2.Response(200, json={"ok": True, "result": [update(-1), update(-2, "Other")]})
    http, requests = answers(found, OK)
    telegram_setup.run(TOKEN, http, choose=lambda question: "2")
    body = json.loads(requests[1].content)
    assert (body["chat_id"], body["text"]) == ("-2", "Korbfrisch alerts work.")
    printed = capsys.readouterr().out
    assert "TELEGRAM_CHAT_ID=-2" in printed
    assert "SHOP_URL=" in printed
    assert TOKEN not in printed


@pytest.mark.parametrize(
    "answer, message",
    [
        (httpx2.Response(200, json={"ok": True, "result": []}), "Send /start in your group"),
        (refused(401), "Telegram does not know this token"),
        (httpx2.ConnectError("x"), "No connection to Telegram"),
    ],
)
def test_setup_explains_problems(answer, message):
    http, _ = answers(answer)
    with pytest.raises(SystemExit) as stopped:
        telegram_setup.run(TOKEN, http, choose=lambda question: "1")
    assert message in str(stopped.value)
