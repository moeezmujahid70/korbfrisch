from datetime import date, datetime
from typing import Annotated

import phonenumbers
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, computed_field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import launch
from app.config import settings as config
from app.db import get_session
from app.delivery import BERLIN, full_days, get_now, is_orderable
from app.models import DeliveryDay, LegalPage, Product, Settings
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
    producer_de: str | None
    producer_en: str | None
    nutrition_de: str | None
    nutrition_en: str | None
    image_key: str | None
    available: bool
    goes_with: list[int]
    options: Annotated[list[OptionOut], Field(validation_alias="visible_options")]


class DeliveryDayOut(FromRow):
    id: int
    date: date
    deadline_at: datetime


class NoticeOut(BaseModel):
    text_de: str
    text_en: str


class ShopSettingsOut(BaseModel):
    min_order_cents: int
    delivery_fee_cents: int
    free_delivery_from_cents: int | None
    notice: NoticeOut | None
    whatsapp_number: str
    demo_mode: bool
    accounts: bool  # logging in needs the email service


class HalalOut(BaseModel):
    text_de: str
    text_en: str
    valid_until: date | None
    certificate_key: str | None


class InfoOut(BaseModel):
    phone: str | None
    email: str | None
    telegram: str | None
    halal: HalalOut | None
    legal: list[str]


class CatalogueOut(BaseModel):
    products: list[ProductOut]
    delivery_days: list[DeliveryDayOut]
    settings: ShopSettingsOut
    info: InfoOut


def readable(phone: str) -> str:
    """+4915123456789 becomes +49 1512 3456789."""
    return phonenumbers.format_number(
        phonenumbers.parse(phone), phonenumbers.PhoneNumberFormat.INTERNATIONAL
    )


def shop_notice(shop: Settings, today: date) -> NoticeOut | None:
    ended = shop.notice_until is not None and shop.notice_until < today
    if not (shop.notice_de and shop.notice_en) or ended:
        return None
    return NoticeOut(text_de=shop.notice_de, text_en=shop.notice_en)


def halal_info(shop: Settings, today: date) -> HalalOut | None:
    """Nothing is claimed without a text, or after the certificate has ended."""
    if not (shop.halal_de and shop.halal_en) or shop.halal_expired(today):
        return None
    return HalalOut(
        text_de=shop.halal_de,
        text_en=shop.halal_en,
        valid_until=shop.halal_valid_until,
        certificate_key=shop.halal_certificate_key,
    )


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
    today = now.astimezone(BERLIN).date()
    full = full_days(session, shop.max_orders_per_day)
    return {
        "products": products,
        "delivery_days": [day for day in days if is_orderable(day, now) and day.id not in full],
        "settings": {
            "min_order_cents": shop.min_order_cents,
            "delivery_fee_cents": shop.delivery_fee_cents,
            "free_delivery_from_cents": shop.free_delivery_from_cents,
            "notice": shop_notice(shop, today),
            "whatsapp_number": config.whatsapp_number,
            "demo_mode": shop.opened_at is None,
            "accounts": bool(config.shop_email_key),
        },
        "info": {
            "phone": shop.contact_phone and readable(shop.contact_phone),
            "email": shop.contact_email,
            "telegram": shop.contact_telegram,
            "halal": halal_info(shop, today),
            "legal": launch.published(session),
        },
    }


class LegalOut(FromRow):
    text_de: str
    text_en: str


@router.get("/legal/{kind}")
def get_legal(kind: str, session: Annotated[Session, Depends(get_session)]) -> LegalOut:
    if kind not in launch.published(session):
        raise HTTPException(404, {"code": "not_found"})
    return LegalOut.model_validate(session.get_one(LegalPage, kind))
