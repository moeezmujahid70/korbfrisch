"""Alerts and emails about orders and messages.

They are saved together with the order and sent by a background thread, so an order never
waits for Telegram or the email service and no alert is forgotten.
"""

import logging
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from threading import Event, Thread

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import settings
from app.db import engine
from app.models import Message, Notification, Order

log = logging.getLogger(__name__)

RETRY_AFTER = [60, 300, 1800, 7200, 21600]  # seconds after the first, second ... failure
MAX_ATTEMPTS = len(RETRY_AFTER) + 1
CHECK_EVERY = 5  # seconds


class SendError(Exception):
    """Holds a short code only. The original error can contain the Telegram token."""

    def __init__(self, code: str, retry_after: int | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.retry_after = retry_after


class Skip(Exception):
    """The message is no longer wanted."""


def add_alerts(subject: Order | Message) -> None:
    if settings.telegram_bot_token:
        subject.notifications.append(Notification(kind="telegram"))
    if settings.shop_alert_email:
        subject.notifications.append(Notification(kind="alert_email"))


def add_confirmation(session: Session, order: Order) -> None:
    """At most one email per order, unless an earlier one was dropped before it was sent."""
    if not (settings.shop_email_key and order.email):
        return
    session.execute(
        insert(Notification)
        .values(order_id=order.id, kind="confirmation_email")
        .on_conflict_do_update(
            index_elements=["order_id", "kind"],
            set_={"status": "waiting", "attempts": 0, "next_attempt_at": func.now()},
            where=Notification.status == "skipped",
        )
    )


def _claim(session: Session, now: datetime) -> Notification | None:
    row = session.scalar(
        select(Notification)
        .where(Notification.status == "waiting", Notification.next_attempt_at <= now)
        .order_by(Notification.next_attempt_at, Notification.id)
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    if row is not None:
        # Saved before sending: after a crash it is tried again, and nobody else takes it now.
        row.attempts += 1
        wait = RETRY_AFTER[min(row.attempts, len(RETRY_AFTER)) - 1]
        row.next_attempt_at = now + timedelta(seconds=wait)
    session.commit()
    return row


def send_due(
    session: Session,
    now: datetime,
    send: Callable[[Notification], None],
    limit: int | None = None,
) -> int:
    """Try the alerts that are due once, at most `limit`. Returns how many were tried."""
    tried = 0
    while (limit is None or tried < limit) and (row := _claim(session, now)):
        tried += 1
        try:
            send(row)
        except Skip:
            row.status = "skipped"
        except SendError as error:
            _failed(row, error.code)
            if error.retry_after is not None:
                asked = now + timedelta(seconds=error.retry_after)
                row.next_attempt_at = max(row.next_attempt_at, asked)
        except Exception as error:
            session.rollback()
            # Only the type, because the text can contain customer details or the token.
            log.error("Alert %s failed with %s", row.id, type(error).__name__)
            _failed(row, "unexpected")
        else:
            row.status = "sent"
            row.sent_at = now
            row.last_error = None
        session.commit()
    return tried


def _failed(row: Notification, code: str) -> None:
    row.last_error = code
    if row.attempts >= MAX_ATTEMPTS:
        row.status = "failed"


def _run(stop: Event, send: Callable[[Notification], None]) -> None:
    while not stop.wait(CHECK_EVERY):
        try:
            with Session(engine) as session:
                # One at a time with the current time. With an old time, a row claimed after
                # slow ones would already be due again, and a second sender could take it.
                while send_due(session, datetime.now(UTC), send, limit=1) and not stop.is_set():
                    pass
        except Exception as error:
            # Usually a lost database connection. The next round opens a new one.
            log.error("Sending alerts failed with %s", type(error).__name__)


@contextmanager
def sending() -> Iterator[Thread | None]:
    """Sends alerts in the background while the API runs."""
    if not (settings.send_alerts and (settings.telegram_bot_token or settings.shop_email_key)):
        yield None
        return
    from app.channels import send

    stop = Event()
    thread = Thread(target=_run, args=(stop, send), name="alerts", daemon=True)
    thread.start()
    try:
        yield thread
    finally:
        stop.set()
        thread.join(timeout=1)
