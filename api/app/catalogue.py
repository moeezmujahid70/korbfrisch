from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field, computed_field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import settings as config
from app.db import get_session
from app.delivery import get_now, is_orderable
from app.models import DeliveryDay, Product, Settings
from app.pricing import price_per_kg_cents

router = APIRouter(prefix="/api")


class FromRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class OptionOut(FromRow):
    id: int
    name_de: str | None
    name_en: str | None
    explanation_de: str | None
    explanation_en: str | None
    pieces: str | None
    serves: str | None
    pack_amount: int
    pack_unit: str
    pack_approx: bool
    price_cents: int
    available: bool
    is_default: bool

    @computed_field
    @property
    def price_per_kg_cents(self) -> int:
        return price_per_kg_cents(self.price_cents, self.pack_amount)


class ProductOut(FromRow):
    id: int
    slug: str
    category: str
    name_de: str
    name_en: str
    description_de: str
    description_en: str
    origin_de: str | None
    origin_en: str | None
    ingredients_de: str | None
    ingredients_en: str | None
    allergens_de: str | None
    allergens_en: str | None
    storage_de: str | None
    storage_en: str | None
    image_key: str | None
    available: bool
    options: Annotated[list[OptionOut], Field(validation_alias="visible_options")]


class DeliveryDayOut(FromRow):
    id: int
    date: date
    deadline_at: datetime


class ShopSettingsOut(BaseModel):
    min_order_cents: int
    delivery_fee_cents: int
    whatsapp_number: str
    demo_mode: bool


class CatalogueOut(BaseModel):
    products: list[ProductOut]
    delivery_days: list[DeliveryDayOut]
    settings: ShopSettingsOut


@router.get("/catalogue", response_model=CatalogueOut)
def get_catalogue(
    session: Annotated[Session, Depends(get_session)],
    now: Annotated[datetime, Depends(get_now)],
):
    products = session.scalars(
        select(Product)
        .where(Product.hidden.is_(False))
        .options(selectinload(Product.options))
        .order_by(Product.sort, Product.id)
    ).all()
    days = session.scalars(
        select(DeliveryDay).where(DeliveryDay.deadline_at > now).order_by(DeliveryDay.date)
    )
    shop = session.get_one(Settings, 1)
    return {
        "products": products,
        "delivery_days": [day for day in days if is_orderable(day, now)],
        "settings": {
            "min_order_cents": shop.min_order_cents,
            "delivery_fee_cents": shop.delivery_fee_cents,
            "whatsapp_number": config.whatsapp_number,
            "demo_mode": config.demo_mode,
        },
    }
