"""Customer accounts: login with a code by email, saved details and past orders."""

import hmac
import re
import secrets
from datetime import datetime, timedelta
from typing import Annotated, Literal

import httpx2
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import AfterValidator, BaseModel, EmailStr, Field
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from app import email_design, texts
from app.channels import send_email
from app.config import settings
from app.customers import COOKIE, CurrentCustomer, CurrentLogin, remove_customer
from app.db import get_session
from app.delivery import get_now
from app.limits import (
    address_code_limiter,
    all_codes_limiter,
    code_entry_limiter,
    code_limiter,
)
from app.models import Customer, CustomerSession, LoginCode, Order
from app.notifications import SendError
from app.orders import (
    Blankable,
    ItemOut,
    OptionalText,
    OrderOut,
    PhoneNumber,
    RequiredText,
    to_out,
)
from app.security import client_ip, sha256

CODE_LENGTH = timedelta(minutes=10)
WAIT = timedelta(seconds=60)
MAX_TRIES = 5
MAX_ADDRESSES = 5
SESSION_LENGTH = timedelta(days=90)

router = APIRouter(prefix="/api/account")
DbSession = Annotated[Session, Depends(get_session)]
Now = Annotated[datetime, Depends(get_now)]

Email = Annotated[EmailStr, Field(max_length=200), AfterValidator(str.lower)]


class CodeIn(BaseModel):
    email: Email
    locale: Literal["de", "en"]


class LoginIn(BaseModel):
    email: Email
    code: Annotated[str, Field(max_length=20)]
    order_code: Annotated[str | None, Field(max_length=100)] = None


class Details(BaseModel):
    name: OptionalText(100)
    phone: Annotated[PhoneNumber | None, Blankable]
    address: OptionalText(200)
    room: OptionalText(50)
    payment_method: Literal["cash", "bank_transfer"] | None


class SavedAddress(BaseModel):
    label: OptionalText(50) = None
    address: RequiredText(200)
    room: OptionalText(50) = None


class DetailsIn(Details):
    # Left out, they stay as they are.
    addresses: Annotated[list[SavedAddress], Field(max_length=MAX_ADDRESSES)] | None = None


class AccountOut(Details):
    email: str
    addresses: list[SavedAddress]


class AccountItemOut(ItemOut):
    option_id: int  # to order it again


class AccountOrderOut(OrderOut):
    created_at: datetime
    items: list[AccountItemOut]


def account_out(customer: Customer) -> AccountOut:
    return AccountOut.model_construct(
        email=customer.email,
        addresses=[SavedAddress(**address) for address in customer.addresses],
        **{key: getattr(customer, key) for key in Details.model_fields},
    )


def email_client() -> httpx2.Client:
    return httpx2.Client(timeout=10)


def hash_code(email: str, code: str) -> str:
    return sha256(f"{email}:{code}")


@router.post("/code", status_code=204)
def send_code(data: CodeIn, request: Request, session: DbSession, now: Now) -> None:
    if not settings.shop_email_key:
        raise HTTPException(503, {"code": "not_configured"})
    last = session.scalar(select(LoginCode.sent_at).where(LoginCode.email == data.email))
    if (last is not None and now < last + WAIT) or not (
        code_limiter.hit(client_ip(request))
        and address_code_limiter.hit(data.email)
        and all_codes_limiter.hit("all")
    ):
        raise HTTPException(429, {"code": "too_many"})

    code = f"{secrets.randbelow(1_000_000):06}"
    values = {
        "code_hash": hash_code(data.email, code),
        "sent_at": now,
        "expires_at": now + CODE_LENGTH,
        "tries": 0,
    }
    session.execute(delete(LoginCode).where(LoginCode.expires_at <= now))
    session.execute(
        insert(LoginCode)
        .values(email=data.email, **values)
        .on_conflict_do_update(index_elements=["email"], set_=values)
    )
    session.commit()  # ends the transaction before waiting for the network
    try:
        with email_client() as http:
            design = email_design.login_code(code, data.locale)
            send_email(data.email, *texts.login_code(code, data.locale), http, design)
    except SendError:
        session.execute(delete(LoginCode).where(LoginCode.email == data.email))
        session.commit()
        raise HTTPException(503, {"code": "email_failed"}) from None


@router.post("/login")
def login(
    data: LoginIn, request: Request, response: Response, session: DbSession, now: Now
) -> AccountOut:
    if not code_entry_limiter.hit(client_ip(request)):
        raise HTTPException(429, {"code": "too_many"})
    # Locked, so parallel tries are counted one after another.
    saved = session.get(LoginCode, data.email, with_for_update=True)
    right = (
        saved is not None
        and saved.expires_at > now
        and saved.tries < MAX_TRIES
        and hmac.compare_digest(
            saved.code_hash, hash_code(data.email, re.sub(r"\D", "", data.code))
        )
    )
    if not right:
        if saved is not None:
            saved.tries += 1
        session.commit()
        raise HTTPException(401, {"code": "wrong_code"})

    session.delete(saved)
    session.execute(insert(Customer).values(email=data.email).on_conflict_do_nothing())
    customer = session.scalars(select(Customer).where(Customer.email == data.email)).one()
    # Guest orders with this address, and the one just placed. Only the link: name and address
    # stay out, because the order may be for someone else and its code may have been shared.
    mine = func.lower(Order.email) == data.email
    if data.order_code:
        mine = or_(mine, Order.public_code == data.order_code)
    session.execute(
        update(Order).where(mine, Order.customer_id.is_(None)).values(customer_id=customer.id)
    )
    token = secrets.token_urlsafe(32)
    session.execute(delete(CustomerSession).where(CustomerSession.expires_at <= now))
    session.add(
        CustomerSession(
            token_hash=sha256(token), customer_id=customer.id, expires_at=now + SESSION_LENGTH
        )
    )
    session.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=int(SESSION_LENGTH.total_seconds()),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )
    return account_out(customer)


def forget_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE, httponly=True, secure=settings.cookie_secure, samesite="lax")


@router.post("/logout", status_code=204)
def logout(response: Response, session: DbSession, current: CurrentLogin) -> None:
    session.delete(current)
    session.commit()
    forget_cookie(response)


@router.get("")
def get_account(customer: CurrentCustomer) -> AccountOut:
    return account_out(customer)


@router.put("")
def change_account(data: DetailsIn, session: DbSession, customer: CurrentCustomer) -> AccountOut:
    values = data.model_dump()
    if data.addresses is None:
        del values["addresses"]
    for key, value in values.items():
        setattr(customer, key, value)
    session.commit()
    return account_out(customer)


@router.delete("", status_code=204)
def delete_account(response: Response, session: DbSession, customer: CurrentCustomer) -> None:
    remove_customer(session, customer)
    forget_cookie(response)


@router.get("/orders")
def list_orders(session: DbSession, customer: CurrentCustomer) -> list[AccountOrderOut]:
    orders = session.scalars(
        select(Order)
        .where(Order.customer_id == customer.id)
        .options(selectinload(Order.items), selectinload(Order.delivery_day))
        .order_by(Order.id.desc())
        .limit(50)
    )
    return [
        AccountOrderOut(
            **to_out(order).model_dump(exclude={"items"}),
            created_at=order.created_at,
            items=[AccountItemOut.model_validate(item) for item in order.items],
        )
        for order in orders
    ]
