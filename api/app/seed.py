"""Demo data. Prices are placeholders from project.md, not real prices."""

from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import engine
from app.delivery import BERLIN, deadline_for, upcoming_dates
from app.models import DeliveryDay, Product, ProductOption, Settings


def _products() -> list[Product]:
    def kilo(**fields) -> ProductOption:
        return ProductOption(pack_amount=1000, pack_approx=True, **fields)

    return [
        Product(
            slug="chicken",
            category="meat",
            name_de="Hähnchen",
            name_en="Chicken",
            description_de="Ganzes Hähnchen, fertig geschnitten",
            description_en="Whole chicken, cut and ready to cook",
            options=[
                kilo(
                    name_de="Karahi-Schnitt",
                    name_en="karahi cut",
                    explanation_de="Kleine Stücke mit Knochen für Currys",
                    explanation_en="Small bone-in pieces for curry",
                    pieces="16-18",
                    serves="4-5",
                    price_cents=799,
                    is_default=True,
                ),
                kilo(
                    name_de="Curry-Schnitt",
                    name_en="curry cut",
                    explanation_de="Mittelgroße Stücke mit Knochen für Schmorgerichte",
                    explanation_en="Medium bone-in pieces for slow curries",
                    price_cents=799,
                    sort=1,
                ),
                kilo(
                    name_de="Biryani-Schnitt",
                    name_en="biryani cut",
                    explanation_de="Große Stücke mit Knochen, bleiben im Reis saftig",
                    explanation_en="Large bone-in pieces that stay juicy in rice",
                    price_cents=799,
                    sort=2,
                ),
            ],
        ),
        Product(
            slug="beef",
            category="meat",
            name_de="Rindfleisch",
            name_en="Beef",
            description_de="Für Eintöpfe und Currys",
            description_en="For stews and curries",
            options=[
                kilo(
                    name_de="Würfel ohne Knochen",
                    name_en="boneless cubes",
                    pieces="30-35",
                    serves="5-6",
                    price_cents=1499,
                    is_default=True,
                )
            ],
        ),
        Product(
            slug="mutton",
            category="meat",
            name_de="Hammelfleisch",
            name_en="Mutton",
            description_de="Gemischte Stücke mit Knochen",
            description_en="Mixed bone-in pieces",
            options=[
                kilo(
                    name_de="Curry-Schnitt",
                    name_en="curry cut",
                    pieces="20-24",
                    serves="5-6",
                    price_cents=1699,
                    is_default=True,
                )
            ],
        ),
        Product(
            slug="basmati-rice",
            category="groceries",
            name_de="Basmatireis",
            name_en="Basmati rice",
            description_de="Langkornreis im großen Beutel",
            description_en="Long-grain rice in a large bag",
            options=[
                ProductOption(pack_amount=5000, serves="60", price_cents=1299, is_default=True)
            ],
        ),
        Product(
            slug="red-lentils",
            category="groceries",
            name_de="Rote Linsen",
            name_en="Red lentils",
            description_de="Schnell gekocht, ideal für Dal",
            description_en="Quick to cook, ideal for dal",
            options=[
                ProductOption(pack_amount=1000, serves="15", price_cents=299, is_default=True)
            ],
        ),
        Product(
            slug="biryani-masala",
            category="masalas",
            name_de="Biryani-Masala",
            name_en="Biryani masala",
            description_de="Gewürzmischung für Biryani",
            description_en="Spice mix for biryani",
            options=[ProductOption(pack_amount=50, price_cents=179, is_default=True)],
        ),
    ]


# Suggested together with the product. The admin panel can change it.
GOES_WITH = {
    "chicken": ["biryani-masala", "basmati-rice"],
    "beef": ["basmati-rice", "red-lentils"],
    "mutton": ["biryani-masala", "basmati-rice"],
    "biryani-masala": ["basmati-rice"],
}


def seed(session: Session) -> None:
    """Add what is missing to a demo. Never changes products or settings that already exist."""
    if session.get(Settings, 1) is None:
        session.add(Settings(id=1, min_order_cents=3000, delivery_fee_cents=200))
    elif session.get_one(Settings, 1).opened_at is not None:
        return  # demo products have no place in an open shop
    existing = set(session.scalars(select(Product.slug)))
    for sort, product in enumerate(_products()):
        if product.slug not in existing:
            product.sort = sort
            session.add(product)
    session.flush()
    ids = dict(session.execute(select(Product.slug, Product.id)).all())
    for product in session.scalars(select(Product).where(Product.slug.in_(GOES_WITH))):
        if product.slug not in existing:
            product.goes_with = [ids[slug] for slug in GOES_WITH[product.slug]]
    session.commit()


def seed_delivery_days(session: Session, start: date, count: int = 8) -> None:
    existing = set(session.scalars(select(DeliveryDay.date)))
    for day in upcoming_dates(start, count):
        if day not in existing:
            session.add(DeliveryDay(date=day, deadline_at=deadline_for(day)))
    session.commit()


if __name__ == "__main__":
    with Session(engine) as session:
        seed(session)
        seed_delivery_days(session, datetime.now(BERLIN).date())
    print("Demo data is ready.")
