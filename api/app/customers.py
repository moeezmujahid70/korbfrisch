"""Finds out which customer sends a request. Being logged in is never required to order."""

from datetime import datetime
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.db import get_session
from app.delivery import get_now
from app.models import Customer, CustomerSession, LoginCode
from app.security import sha256

COOKIE = "kf_customer"


def get_customer_session(
    request: Request,
    session: Annotated[Session, Depends(get_session)],
    now: Annotated[datetime, Depends(get_now)],
) -> CustomerSession | None:
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    return session.scalar(
        select(CustomerSession)
        .where(CustomerSession.token_hash == sha256(token), CustomerSession.expires_at > now)
        .options(joinedload(CustomerSession.customer))
    )


OptionalLogin = Annotated[CustomerSession | None, Depends(get_customer_session)]


def require_customer_session(found: OptionalLogin) -> CustomerSession:
    if found is None:
        raise HTTPException(401, {"code": "login_required"})
    return found


CurrentLogin = Annotated[CustomerSession, Depends(require_customer_session)]


def require_customer(current: CurrentLogin) -> Customer:
    return current.customer


CurrentCustomer = Annotated[Customer, Depends(require_customer)]


def remove_customer(session: Session, customer: Customer) -> None:
    """Orders stay for bookkeeping, without a link to the account."""
    session.execute(delete(LoginCode).where(LoginCode.email == customer.email))
    # The database ends the sessions and clears the link in the orders.
    session.execute(delete(Customer).where(Customer.id == customer.id))
    session.commit()
