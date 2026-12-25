from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.db import get_session
from app.delivery import get_now
from app.models import Notification, Order

router = APIRouter(prefix="/alerts")

# One failure is usually a short network problem that the next try solves.
# Finished orders are left out, because nobody needs their alerts any more.
PROBLEM = and_(
    or_(
        Notification.status == "failed",
        and_(Notification.status == "waiting", Notification.attempts >= 2),
    ),
    Order.status.in_(["new", "confirmed", "packed"]),
)


class Problem(BaseModel):
    order_id: int
    number: str
    kind: str


class Alerts(BaseModel):
    ready: bool
    problems: list[Problem]


class Retried(BaseModel):
    retried: int


def get_alerts(session: Session) -> Alerts:
    rows = session.scalars(
        select(Notification)
        .join(Notification.order)
        .options(joinedload(Notification.order))
        .where(PROBLEM)
        .order_by(Notification.id)
    )
    return Alerts(
        ready=bool(settings.telegram_bot_token or settings.shop_alert_email),
        problems=[
            Problem(
                order_id=row.order_id,
                number=f"KF-{row.order.number}",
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
        .join(Notification.order)
        .where(PROBLEM)
        .with_for_update(of=Notification)
    ).all()
    for row in rows:
        row.status, row.attempts, row.next_attempt_at = "waiting", 0, now
    session.commit()
    return Retried(retried=len(rows))
