"""What has to be ready before the shop may take real orders."""

from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings as config
from app.delivery import BERLIN
from app.models import DeliveryDay, LegalPage, Order, Product, Settings

LEGAL_KINDS = ("imprint", "privacy", "terms", "returns")

# Only the founder can know these, so they are ticked by hand.
CHECKS = (
    "food_business",
    "trade",
    "residence",
    "meat_rules",
    "hygiene",
    "butcher",
    "insurance",
    "tax",
    "legal_texts",
    "contract",
    "nutrition",
    "prices",
    "offers",
)

DETAILS = ("ingredients", "allergens", "storage", "producer")


def missing_details(product) -> list[str]:
    names = (*DETAILS, "origin") if product.category == "meat" else DETAILS
    return [
        name
        for name in names
        if not (getattr(product, f"{name}_de") and getattr(product, f"{name}_en"))
    ]


def published(session: Session) -> list[str]:
    found = set(session.scalars(select(LegalPage.kind).where(LegalPage.published)))
    return [kind for kind in LEGAL_KINDS if kind in found]


def visible_products(session: Session) -> list[Product]:
    query = select(Product).where(Product.hidden.is_(False)).order_by(Product.sort, Product.id)
    return list(session.scalars(query))


def get_points(session: Session, shop: Settings, now: datetime) -> dict[str, bool]:
    """The points the software can check itself."""
    products = visible_products(session)
    halal = bool(shop.halal_de and shop.halal_en) and not shop.halal_expired(
        now.astimezone(BERLIN).date()
    )
    days = session.scalar(
        select(func.count(DeliveryDay.id)).where(DeliveryDay.is_open, DeliveryDay.deadline_at > now)
    )
    demo_orders = session.scalar(
        select(func.count(Order.id)).where(
            Order.demo, Order.status.in_(["new", "confirmed", "packed"])
        )
    )
    return {
        "products": bool(products) and not any(missing_details(p) for p in products),
        "legal": len(published(session)) == len(LEGAL_KINDS),
        "contact": bool(shop.contact_phone and shop.contact_email),
        "halal": halal or all(p.category != "meat" for p in products),
        "alerts": bool(config.telegram_bot_token or config.shop_alert_email),
        "delivery_days": days > 0,
        "demo_orders": demo_orders == 0,
    }
