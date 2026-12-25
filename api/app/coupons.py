"""Coupons: the calculation, and every reason why a code does not work."""

import re
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import AfterValidator, BaseModel, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.catalogue import FromRow
from app.db import get_session
from app.delivery import BERLIN, get_now
from app.limits import coupon_limiter
from app.models import STORABLE, Coupon, Order, Settings
from app.security import client_ip

router = APIRouter(prefix="/api/coupons")


def normalise(code: str) -> str:
    """Capitals, spaces and hyphens do not matter."""
    return re.sub(r"[\s-]", "", code).upper()


# As typed by someone. An unknown code is refused later, with a reason.
CodeIn = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=40, pattern=STORABLE),
    AfterValidator(normalise),
]


def discount_cents(kind: str | None, value: int, goods_cents: int, delivery_fee_cents: int) -> int:
    """Also used for the packed weights, with the copies in the order."""
    match kind:
        case "percent":
            return (goods_cents * value + 50) // 100
        case "fixed":
            return min(value, goods_cents)
        case "free_delivery":
            return delivery_fee_cents
    return 0


def counted(shop: Settings) -> list:
    """The orders that use up a coupon. Test orders stop counting once the shop is open."""
    conditions = [Order.status != "cancelled"]
    if shop.opened_at is not None:
        conditions.append(Order.demo.is_(False))
    return conditions


@dataclass
class Uses:
    total: int
    by_phone: int


def count_uses(session: Session, coupon: Coupon, shop: Settings, phone: str | None) -> Uses:
    total, by_phone = session.execute(
        select(func.count(Order.id), func.count(Order.id).filter(Order.phone == phone)).where(
            Order.coupon_id == coupon.id, *counted(shop)
        )
    ).one()
    return Uses(total, by_phone)


def state_of(coupon: Coupon, uses: int, today: date) -> str:
    if coupon.paused:
        return "paused"
    if today > coupon.ends_on:
        return "ended"
    if coupon.max_uses is not None and uses >= coupon.max_uses:
        return "used_up"
    return "planned" if today < coupon.starts_on else "active"


def problem_with(
    session: Session,
    coupon: Coupon,
    shop: Settings,
    now: datetime,
    *,
    goods_cents: int | None = None,
    phone: str | None = None,
) -> str | None:
    """Why the coupon cannot be used, or None. Goods and phone are left out while unknown."""
    uses = count_uses(session, coupon, shop, phone)
    state = state_of(coupon, uses.total, now.astimezone(BERLIN).date())
    if state == "planned":
        return "not_started"
    if state != "active":
        return state
    if goods_cents is not None and goods_cents < (coupon.min_order_cents or 0):
        return "minimum"
    # Last, because it says something about a person.
    limit = coupon.max_uses_per_phone
    if phone is not None and limit is not None and uses.by_phone >= limit:
        return "used_phone"
    return None


def refuse_coupon(reason: str, **details: object) -> HTTPException:
    # Customers are not told that a coupon is paused.
    reason = "unknown" if reason == "paused" else reason
    return HTTPException(409, {"code": "coupon", "reason": reason, **details})


def find_coupon(session: Session, code: str, *, lock: bool = False) -> Coupon | None:
    query = select(Coupon).where(Coupon.key == code)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return session.scalar(query)


@contextmanager
def limit_guesses(ip: str) -> Iterator[None]:
    """Only wrong codes and used phones count, because a whole dorm can share one address.

    Counted before the lookup and given back afterwards, so parallel tries cannot slip through.
    """
    if not coupon_limiter.hit(ip):
        raise HTTPException(429, {"code": "too_many"})
    guessed = False
    try:
        yield
    except HTTPException as refusal:
        guessed = refusal.detail.get("reason") in ("unknown", "used_phone")
        raise
    finally:
        if not guessed:
            coupon_limiter.give_back(ip)


class CouponOut(FromRow):
    """What customers may see."""

    code: str
    kind: str
    value: int
    min_order_cents: int | None
    ends_on: date


class CheckIn(BaseModel):
    code: CodeIn


@router.post("/check")
def check_coupon(
    data: CheckIn,
    request: Request,
    session: Annotated[Session, Depends(get_session)],
    now: Annotated[datetime, Depends(get_now)],
) -> CouponOut:
    with limit_guesses(client_ip(request)):
        coupon = find_coupon(session, data.code)
        if coupon is None:
            raise refuse_coupon("unknown")
        if problem := problem_with(session, coupon, session.get_one(Settings, 1), now):
            raise refuse_coupon(problem)
        return CouponOut.model_validate(coupon)
