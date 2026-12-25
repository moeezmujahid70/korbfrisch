import json
import logging
import re
from pathlib import Path

import httpx2
import pytest
from sqlalchemy import select

from app import email_design, texts
from app.channels import send, send_email
from app.config import settings
from app.models import Notification
from app.notifications import SendError, send_due
from tests.conftest import NOW

EMAIL = "alex@example.com"


@pytest.fixture(autouse=True)
def email(monkeypatch):
    monkeypatch.setattr(settings, "shop_email_key", "very-secret")
    monkeypatch.setattr(settings, "shop_email_from", "shop@shop.example")
    monkeypatch.setattr(settings, "shop_alert_email", "team@shop.example")
    monkeypatch.setattr(settings, "shop_url", "https://shop.example")


def service(status=201):
    requests = []

    def handle(request):
        requests.append(json.loads(request.content) | {"key": request.headers["api-key"]})
        return httpx2.Response(status, json={}, headers={"x-sib-ratelimit-reset": "40"})

    return httpx2.Client(transport=httpx2.MockTransport(handle)), requests


def move(admin, order, *statuses):
    for old, new in zip(statuses, statuses[1:], strict=False):
        response = admin.patch(
            f"/api/admin/orders/{order.id}/status", json={"from": old, "to": new}
        )
        assert response.status_code == 200


def rows(session):
    return session.scalars(select(Notification).execution_options(populate_existing=True)).all()


def deliver(session):
    http, requests = service()
    send_due(session, NOW, lambda row: send(row, http))
    return requests


def test_request_to_the_email_service():
    http, requests = service()
    send_email(EMAIL, "Subject", "1 < 2\nhttps://shop.example/en", http)
    [body] = requests
    assert body["key"] == "very-secret"
    assert body["sender"] == {"name": "Korbfrisch", "email": "shop@shop.example"}
    assert (body["to"], body["subject"]) == ([{"email": EMAIL}], "Subject")
    assert body["textContent"] == "1 < 2\nhttps://shop.example/en"
    link = '<a href="https://shop.example/en">https://shop.example/en</a>'
    assert f"1 &lt; 2<br>\n{link}" in body["htmlContent"]


@pytest.mark.parametrize("status, retry_after", [(429, 40), (401, None)])
def test_errors_do_not_contain_the_address(caplog, status, retry_after):
    http, _ = service(status)
    with caplog.at_level(logging.DEBUG), pytest.raises(SendError) as error:
        send_email(EMAIL, "Subject", "Text", http)
    assert (error.value.code, error.value.retry_after) == (f"http_{status}", retry_after)
    assert EMAIL not in caplog.text + str(error.value)


def test_alert_email_has_the_telegram_text(session, order):
    session.add(Notification(order_id=order.id, kind="alert_email"))
    session.commit()
    [body] = deliver(session)
    assert body["to"] == [{"email": "team@shop.example"}]
    assert body["subject"] == f"DEMO New order KF-{order.number}"
    assert body["textContent"] == texts.new_order(order, "en")


def test_confirming_sends_one_email(admin, session, make_order):
    order = make_order(email=EMAIL)
    move(admin, order, "new", "confirmed", "new", "confirmed", "packed", "confirmed")
    assert [r["to"] for r in deliver(session)] == [[{"email": EMAIL}]]
    move(admin, order, "confirmed", "new", "confirmed")
    assert deliver(session) == []


def test_refused_confirmation_sends_nothing(admin, session, make_order):
    order = make_order(email=EMAIL, status="cancelled")
    body = {"from": "new", "to": "confirmed"}
    assert admin.patch(f"/api/admin/orders/{order.id}/status", json=body).status_code == 409
    assert rows(session) == []


def test_no_email_address_no_row(admin, session, make_order, monkeypatch):
    move(admin, make_order(), "new", "confirmed")
    monkeypatch.setattr(settings, "shop_email_key", "")
    move(admin, make_order(email=EMAIL), "new", "confirmed")
    assert rows(session) == []


def test_cancelled_before_sending(admin, session, make_order):
    order = make_order(email=EMAIL)
    move(admin, order, "new", "confirmed", "cancelled")
    assert deliver(session) == []
    assert [r.status for r in rows(session)] == ["skipped"]
    # Reopened and confirmed after all: now the customer should hear about it.
    move(admin, order, "cancelled", "new", "confirmed")
    assert len(deliver(session)) == 1


def test_late_confirmation_is_dropped_after_delivery(admin, session, make_order):
    move(admin, make_order(email=EMAIL), "new", "confirmed", "packed", "delivered")
    assert deliver(session) == []


def test_confirmation_text(session, make_order):
    order = make_order(email=EMAIL, note="Secret note", payment_method="bank_transfer")
    link = f"https://shop.example/de/order/{order.public_code}"
    subject, text = texts.confirmation(order)
    assert subject == f"DEMO Deine Bestellung KF-{order.number} ist bestätigt"
    assert text == (
        f"DEMO\nDeine Bestellung KF-{order.number} ist bestätigt.\n"
        "Lieferung: Freitag, 15. Januar\nGesamt: 21,98 € (voraussichtlich)\n"
        f"Zahlung: Überweisung\n\nDeine Bestellung ansehen:\n{link}\n\nKorbfrisch"
    )
    order.locale, order.payment_method, order.final_total_cents = "en", "cash", 2334
    subject, text = texts.confirmation(order)
    assert text == (
        f"DEMO\nYour order KF-{order.number} is confirmed.\n"
        "Delivery: Friday, 15 January\nTotal: €23.34\n"
        f"Payment: Cash\n\nView your order:\n{link.replace('/de/', '/en/')}\n\nKorbfrisch"
    )
    item_names = [n for i in order.items for n in (i.name_de, i.name_en)]
    for secret in ["Alex", order.phone, order.address, order.note, *item_names]:
        assert secret not in subject + text


def test_designed_code_email():
    html = email_design.login_code("012345", "de")
    assert '<html lang="de">' in html and ">012345<" in html
    assert "Dein Code für Korbfrisch" in html and "Er gilt 10 Minuten." in html
    assert "Your code" not in html
    assert ">012345<" in email_design.login_code("012345", "en")


def test_designed_confirmation(session, make_order):
    order = make_order(email=EMAIL, note="Secret note", payment_method="bank_transfer")
    html = email_design.confirmation(order)
    link = f"https://shop.example/de/order/{order.public_code}"
    assert f'href="{link}"' in html and "Deine Bestellung ansehen" in html
    for part in ["DEMO", f"KF-{order.number}", "Freitag, 15. Januar", "21,98 €", "Überweisung"]:
        assert part in html
    assert f'<span style="white-space:nowrap">KF-{order.number}</span>' in html
    names = [n for i in order.items for n in (i.name_de, i.name_en)]
    for secret in ["Alex", order.phone, order.address, order.note, *names]:
        assert secret not in html
    order.demo = False
    assert "DEMO" not in email_design.confirmation(order)


def test_customers_get_the_design(admin, session, make_order):
    order = make_order(email=EMAIL)
    move(admin, order, "new", "confirmed")
    [body] = deliver(session)
    assert body["htmlContent"] == email_design.confirmation(order)
    assert body["textContent"] == texts.confirmation(order)[1]


def test_design_uses_the_colours_of_the_shop():
    shop = Path(__file__).parents[2] / "web/app/globals.css"
    used = set(re.findall(r"#[0-9a-f]{6}", email_design.login_code("012345", "de")))
    assert used and used <= set(re.findall(r"#[0-9a-f]{6}", shop.read_text()))
