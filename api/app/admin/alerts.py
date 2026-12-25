from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import ColumnElement, and_, or_, select
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.db import get_session
from app.delivery import get_now
from app.models import Message, Notification, Order

router = APIRouter(prefix="/alerts")

NEVER_TRIED = timedelta(minutes=5)


def is_problem(now: datetime) -> ColumnElement[bool]:
    """One failure is usually a short network problem that the next try solves.

    An alert that is long overdue means that nothing is sending, for example because
    Telegram was switched off. Finished orders and messages are left out: nobody
    needs their alerts.
    """
    waiting = Notification.status == "waiting"
    return and_(
        or_(
            Notification.status == "failed",
            and_(waiting, Notification.attempts >= 2),
            and_(waiting, Notification.next_attempt_at < now - NEVER_TRIED),
        ),
        or_(Order.status.in_(["new", "confirmed", "packed"]), Message.done.is_(False)),
    )


class Problem(BaseModel):
    # Both empty for an alert about a message.
    order_id: int | None
    number: str | None
    kind: str


class Alerts(BaseModel):
    ready: bool
    problems: list[Problem]


class Retried(BaseModel):
    retried: int


def get_alerts(session: Session, now: datetime) -> Alerts:
    rows = session.scalars(
        select(Notification)
        .outerjoin(Notification.order)
        .outerjoin(Notification.message)
        .options(joinedload(Notification.order))
        .where(is_problem(now))
        .order_by(Notification.id)
    )
    return Alerts(
        ready=bool(settings.telegram_bot_token or settings.shop_alert_email),
        problems=[
            Problem(
                order_id=row.order_id,
                number=f"KF-{row.order.number}" if row.order else None,
                kind=row.kind,
            )
            for row in rows
        ],
    )


@router.post("/retry")
def retry(
    session: Annotated[Session, Depends(get_session)],
    now: Annotated[datetime, Depends(get_now)],
) -> Retried:
    rows = session.scalars(
        select(Notification)
        .outerjoin(Notification.order)
        .outerjoin(Notification.message)
        .where(is_problem(now))
        .with_for_update(of=Notification)
    ).all()
    for row in rows:
        # Counts as one failure, so the next one is shown right away.
        row.status, row.attempts, row.next_attempt_at = "waiting", 1, now
    session.commit()
    return Retried(retried=len(rows))
