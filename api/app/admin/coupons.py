"""Coupons are paused, never deleted. Code, type and value stay as they were shared."""

import re
import secrets
from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AfterValidator, BaseModel, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.admin.reports import DISCOUNT, TOTAL
from app.coupons import (
    CodeIn,
    CouponOut,
    counted,
    find_coupon,
    normalise,
    problem_with,
    refuse_coupon,
    state_of,
)
from app.db import get_session
from app.delivery import BERLIN, get_now
from app.models import Coupon, Order, Settings
from app.orders import Blankable, Id, OptionalText, international, refuse

router = APIRouter(prefix="/coupons")
DbSession = Annotated[Session, Depends(get_session)]
Now = Annotated[datetime, Depends(get_now)]

LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # without lookalikes such as 0 and O


def _checked(code: str) -> str:
    code = normalise(code)
    if not re.fullmatch(r"[A-Z0-9]{4,20}", code):
        raise ValueError("4 to 20 letters and digits")
    return code


def _generated() -> str:
    code = "".join(secrets.choice(LETTERS) for _ in range(8))
    return f"{code[:4]}-{code[4:]}"


class Terms(BaseModel):
    """What can still be changed after a coupon was shared."""

    min_order_cents: Annotated[int, Field(ge=1, le=50_000)] | None
    starts_on: date
    ends_on: date
    max_uses: Annotated[int, Field(ge=1, le=100_000)] | None
    max_uses_per_phone: Annotated[int, Field(ge=1, le=1000)] | None
    note: OptionalText(200)

    @model_validator(mode="after")
    def dates_in_order(self):
        if self.ends_on < self.starts_on:
            raise ValueError("ends before it starts")
        return self


class NewCoupon(Terms):
    code: Annotated[Annotated[str, AfterValidator(_checked)] | None, Blankable] = None
    kind: Literal["percent", "fixed", "free_delivery"]
    value: Annotated[int, Field(ge=0, le=50_000)]

    @model_validator(mode="after")
    def value_fits(self):
        if self.kind == "free_delivery":
            self.value = 0
        elif self.value < 1 or (self.kind == "percent" and self.value > 100):
            raise ValueError("invalid value")
        return self


class AdminCouponOut(CouponOut):
    id: int
    starts_on: date
    max_uses: int | None
    max_uses_per_phone: int | None
    note: str | None
    state: Literal["active", "planned", "ended", "used_up", "paused"]
    # Without cancelled orders.
    uses: int
    discount_cents: int
    sales_cents: int


def _load(session: Session, now: datetime, *conditions) -> list[AdminCouponOut]:
    sums = (
        select(
            Order.coupon_id,
            func.count(Order.id).label("uses"),
            func.sum(DISCOUNT).label("discount"),
            func.sum(TOTAL).label("sales"),
        )
        .where(Order.coupon_id.is_not(None), *counted(session.get_one(Settings, 1)))
        .group_by(Order.coupon_id)
        .subquery()
    )
    today = now.astimezone(BERLIN).date()
    found = session.execute(
        select(
            Coupon,
            func.coalesce(sums.c.uses, 0),
            func.coalesce(sums.c.discount, 0),
            func.coalesce(sums.c.sales, 0),
        )
        .outerjoin(sums, sums.c.coupon_id == Coupon.id)
        .where(*conditions)
        .order_by(Coupon.id.desc())
        .execution_options(populate_existing=True)
    )
    return [
        AdminCouponOut(
            **CouponOut.model_validate(coupon).model_dump(),
            id=coupon.id,
            starts_on=coupon.starts_on,
            max_uses=coupon.max_uses,
            max_uses_per_phone=coupon.max_uses_per_phone,
            note=coupon.note,
            state=state_of(coupon, uses, today),
            uses=uses,
            discount_cents=given,
            sales_cents=sales,
        )
        for coupon, uses, given, sales in found
    ]


def _one(session: Session, now: datetime, coupon_id: int) -> AdminCouponOut:
    found = _load(session, now, Coupon.id == coupon_id)
    if not found:
        raise HTTPException(404, {"code": "not_found"})
    return found[0]


def _change(session: Session, coupon_id: int, changes: dict[str, object]) -> None:
    coupon = session.get(Coupon, coupon_id, with_for_update=True)
    if coupon is None:
        raise HTTPException(404, {"code": "not_found"})
    for key, value in changes.items():
        setattr(coupon, key, value)
    session.commit()


@router.get("")
def list_coupons(session: DbSession, now: Now) -> list[AdminCouponOut]:
    return _load(session, now)


@router.post("", status_code=201)
def add_coupon(data: NewCoupon, session: DbSession, now: Now) -> AdminCouponOut:
    fields = data.model_dump(exclude={"code"})
    # A generated code is practically never taken, so a second try is enough.
    for code in [data.code] if data.code else [_generated(), _generated()]:
        coupon = Coupon(code=code, key=normalise(code), **fields)
        session.add(coupon)
        try:
            session.commit()
        except IntegrityError:
            session.rollback()
            continue
        return _one(session, now, coupon.id)
    raise refuse("code_exists")


class AdminCheckIn(BaseModel):
    code: CodeIn
    goods_cents: Annotated[int, Field(ge=0)]
    phone: str = ""


class AdminCheckOut(BaseModel):
    coupon: CouponOut
    problem: str | None  # only a warning, the founder may use the coupon anyway


@router.post("/check")
def check(data: AdminCheckIn, session: DbSession, now: Now) -> AdminCheckOut:
    coupon = find_coupon(session, data.code)
    if coupon is None:
        raise refuse_coupon("unknown")
    try:
        phone = international(data.phone)
    except ValueError:
        phone = None  # not typed in yet
    shop = session.get_one(Settings, 1)
    return AdminCheckOut(
        coupon=CouponOut.model_validate(coupon),
        problem=problem_with(session, coupon, shop, now, goods_cents=data.goods_cents, phone=phone),
    )


@router.get("/{coupon_id}")
def get_coupon(coupon_id: Id, session: DbSession, now: Now) -> AdminCouponOut:
    return _one(session, now, coupon_id)


@router.put("/{coupon_id}")
def change_terms(coupon_id: Id, data: Terms, session: DbSession, now: Now) -> AdminCouponOut:
    _change(session, coupon_id, data.model_dump())
    return _one(session, now, coupon_id)


class PausedIn(BaseModel):
    paused: bool


@router.patch("/{coupon_id}/paused")
def change_paused(coupon_id: Id, data: PausedIn, session: DbSession, now: Now) -> AdminCouponOut:
    _change(session, coupon_id, {"paused": data.paused})
    return _one(session, now, coupon_id)
