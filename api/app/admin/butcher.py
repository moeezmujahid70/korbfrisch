import datetime as dt
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import DeliveryDay, Order, OrderItem, Product, ProductOption
from app.orders import Id

router = APIRouter()

COUNTED = ["confirmed", "packed", "delivered"]
IS_MEAT = func.coalesce(OrderItem.copied_category, Product.category) == "meat"


class Line(BaseModel):
    name_de: str
    name_en: str
    option_name_de: str | None
    option_name_en: str | None
    pack_amount: int
    approx: bool
    packs: int
    total_g: int


class ButcherList(BaseModel):
    date: dt.date
    orders: int
    waiting: int  # new orders with meat, not in the list yet
    total_g: int
    lines: list[Line]


@router.get("/butcher-list")
def get_butcher_list(
    delivery_day_id: Id, session: Annotated[Session, Depends(get_session)]
) -> ButcherList:
    """Meat for one delivery day, added up by product, cut and pack size."""
    day = session.get(DeliveryDay, delivery_day_id)
    if day is None:
        raise HTTPException(404, {"code": "not_found"})
    meat = (Order.delivery_day_id == day.id, IS_MEAT, OrderItem.pack_unit == "g")

    def orders(*statuses: str) -> int:
        return session.scalar(
            select(func.count(Order.id.distinct()))
            .join(Order.items)
            .join(OrderItem.product)
            .where(*meat, Order.status.in_(statuses))
        )

    packs = func.sum(OrderItem.quantity)
    # The names from the orders, so editing a cut later does not change what was ordered.
    ordered = (
        OrderItem.name_de,
        OrderItem.name_en,
        OrderItem.option_name_de,
        OrderItem.option_name_en,
        OrderItem.pack_amount,
    )
    rows = session.execute(
        select(*ordered, ProductOption.pack_approx, packs)
        .select_from(OrderItem)
        .join(OrderItem.order)
        .join(OrderItem.product)
        .join(ProductOption, ProductOption.id == OrderItem.option_id)
        .where(*meat, Order.status.in_(COUNTED))
        .group_by(Product.id, ProductOption.id, *ordered)
        .order_by(
            Product.sort,
            Product.id,
            ProductOption.sort,
            ProductOption.id,
            OrderItem.pack_amount.desc(),
            func.min(OrderItem.id),
        )
    )
    lines = [
        Line(
            name_de=name_de,
            name_en=name_en,
            option_name_de=option_de,
            option_name_en=option_en,
            pack_amount=amount,
            approx=approx,
            packs=count,
            total_g=amount * count,
        )
        for name_de, name_en, option_de, option_en, amount, approx, count in rows
    ]
    return ButcherList(
        date=day.date,
        orders=orders(*COUNTED),
        waiting=orders("new"),
        total_g=sum(line.total_g for line in lines),
        lines=lines,
    )
