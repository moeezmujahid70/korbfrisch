"""Everyone who has logged in. Guests have no account and are not listed."""

import re
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, StringConstraints
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.admin.orders import PAGE_SIZE, OrderRow, to_row
from app.admin.reports import COUNTS, SOLD, TOTAL
from app.config import settings
from app.customers import remove_customer
from app.db import get_session
from app.models import STORABLE, Customer, Order
from app.orders import Id

router = APIRouter(prefix="/customers")
DbSession = Annotated[Session, Depends(get_session)]


class CustomerRow(BaseModel):
    id: int
    name: str | None
    email: str
    phone: str | None
    created_at: datetime
    orders: int  # without cancelled ones, like the total
    total_cents: int


class CustomerPage(BaseModel):
    customers: list[CustomerRow]
    next: int | None
    accounts: bool  # logging in needs the email service


class CustomerDetail(CustomerRow):
    address: str | None
    room: str | None
    payment_method: str | None
    recent: list[OrderRow]


class SearchIn(BaseModel):
    query: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=100, pattern=STORABLE)
    ] = ""
    before: Id | None = None


def _rows():
    """Customers with the number and value of their orders."""
    sums = (
        select(
            Order.customer_id,
            func.count(Order.id).label("orders"),
            func.sum(TOTAL).label("total"),
        )
        .where(SOLD, COUNTS, Order.customer_id.is_not(None))
        .group_by(Order.customer_id)
        .subquery()
    )
    return select(
        Customer, func.coalesce(sums.c.orders, 0), func.coalesce(sums.c.total, 0)
    ).outerjoin(sums, sums.c.customer_id == Customer.id)


def _fields(customer: Customer, orders: int, total_cents: int) -> dict[str, object]:
    return {
        "id": customer.id,
        "name": customer.name,
        "email": customer.email,
        "phone": customer.phone,
        "created_at": customer.created_at,
        "orders": orders,
        "total_cents": total_cents,
    }


def _matches(query: str):
    texts = (Customer.name, Customer.email)
    conditions = [text.icontains(query, autoescape=True) for text in texts]
    if re.fullmatch(r"[\d\s+()/.-]+", query):
        # Saved as +49151..., but often typed as 0151... or 0049151...
        digits = re.sub(r"^(0049|49|0)", "", re.sub(r"\D", "", query))
        if len(digits) >= 3:
            conditions.append(Customer.phone.contains(digits))
    return or_(*conditions)


@router.get("")
def first_customers(session: DbSession) -> CustomerPage:
    return search_customers(SearchIn(), session)


@router.post("/search")
def search_customers(data: SearchIn, session: DbSession) -> CustomerPage:
    """A POST, because names and phone numbers in an address would end up in logs."""
    query = _rows().order_by(Customer.id.desc()).limit(PAGE_SIZE + 1)
    if data.query:
        query = query.where(_matches(data.query))
    if data.before is not None:
        query = query.where(Customer.id < data.before)
    found = session.execute(query).all()
    page = [CustomerRow(**_fields(*row)) for row in found[:PAGE_SIZE]]
    return CustomerPage(
        customers=page,
        next=page[-1].id if len(found) > PAGE_SIZE else None,
        accounts=bool(settings.shop_email_key),
    )


@router.get("/{customer_id}")
def get_customer(customer_id: Id, session: DbSession) -> CustomerDetail:
    row = session.execute(_rows().where(Customer.id == customer_id)).one_or_none()
    if row is None:
        raise HTTPException(404, {"code": "not_found"})
    customer = row[0]
    recent = session.scalars(
        select(Order)
        .where(Order.customer_id == customer_id)
        .options(joinedload(Order.delivery_day))
        .order_by(Order.id.desc())
        .limit(PAGE_SIZE)
    )
    return CustomerDetail(
        **_fields(*row),
        address=customer.address,
        room=customer.room,
        payment_method=customer.payment_method,
        recent=[to_row(order) for order in recent],
    )


@router.delete("/{customer_id}", status_code=204)
def delete_customer(customer_id: Id, session: DbSession) -> None:
    customer = session.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(404, {"code": "not_found"})
    remove_customer(session, customer)
