from datetime import timedelta

import pytest
from sqlalchemy import select

from app.config import settings
from app.models import Notification
from app.notifications import SendError, send_due
from tests.conftest import NOW


@pytest.fixture
def alert(session, make_order):
    def add(status="waiting", attempts=0, kind="telegram", **order):
        row = Notification(
            order=make_order(**order),
            kind=kind,
            status=status,
            attempts=attempts,
            next_attempt_at=NOW,
            last_error="timeout" if attempts else None,
        )
        session.add(row)
        session.commit()
        return row

    return add


def problems(admin):
    return admin.get("/api/admin/today").json()["alerts"]["problems"]


def test_problems(admin, alert):
    alert(attempts=1)
    alert(status="sent", attempts=3)
    alert(status="skipped", attempts=2)
    slow = alert(attempts=2)
    lost = alert(status="failed", attempts=6, kind="confirmation_email")
    assert problems(admin) == [
        {
            "order_id": row.order_id,
            "number": f"KF-{row.order.number}",
            "kind": row.kind,
        }
        for row in (slow, lost)
    ]


@pytest.mark.parametrize("status", ["delivered", "cancelled"])
def test_finished_orders_are_not_shown(admin, alert, status):
    failed = alert(status="failed", attempts=6)
    failed.order.status = status
    assert problems(admin) == []


def test_retry(admin, session, alert):
    lost = alert(status="failed", attempts=6)
    alert(status="sent", attempts=1)
    alert(status="failed", attempts=6).order.status = "delivered"
    fresh = alert(attempts=1)
    before = fresh.next_attempt_at
    assert admin.post("/api/admin/alerts/retry").json() == {"retried": 1}
    session.expire_all()
    assert (lost.status, lost.attempts, lost.next_attempt_at) == ("waiting", 1, NOW)
    assert fresh.next_attempt_at == before
    assert problems(admin) == []


def test_alerts_nobody_tried_are_shown(admin, session, alert):
    """For example after Telegram was switched off again."""
    row = alert()
    row.next_attempt_at = NOW - timedelta(minutes=4)
    session.commit()
    assert problems(admin) == []
    row.next_attempt_at = NOW - timedelta(minutes=6)
    session.commit()
    assert len(problems(admin)) == 1


def test_a_retry_that_fails_again_is_shown_at_once(admin, session, alert):
    alert(status="failed", attempts=6)
    admin.post("/api/admin/alerts/retry")

    def fail(row):
        raise SendError("http_401")

    send_due(session, NOW, fail)
    assert len(problems(admin)) == 1


def test_retry_needs_a_login(client, session, alert):
    alert(status="failed", attempts=6)
    assert client.post("/api/admin/alerts/retry").status_code == 401
    assert session.scalar(select(Notification.status)) == "failed"


@pytest.mark.parametrize("setting", ["telegram_bot_token", "shop_alert_email"])
def test_alerts_ready(admin, shop, monkeypatch, setting):
    assert admin.get("/api/admin/today").json()["alerts"]["ready"] is False
    monkeypatch.setattr(settings, setting, "set")
    assert admin.get("/api/admin/today").json()["alerts"]["ready"] is True
