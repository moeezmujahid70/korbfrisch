from datetime import date

from sqlalchemy import func, select

from app.models import DeliveryDay, Product, ProductOption, Settings
from app.seed import seed, seed_delivery_days


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_seed_twice_gives_same_products(session):
    seed(session)
    seed(session)
    assert session.scalar(select(func.count(Product.id))) == 6
    rice = session.scalar(select(ProductOption).join(Product).where(Product.slug == "basmati-rice"))
    assert (rice.price_cents, rice.pack_amount) == (1299, 5000)


def test_seed_keeps_changed_prices_and_settings(session):
    seed(session)
    session.scalar(select(Settings)).min_order_cents = 4000
    option = session.scalar(
        select(ProductOption).join(Product).where(Product.slug == "red-lentils")
    )
    option.price_cents = 349
    seed(session)
    session.expire_all()
    assert session.scalar(select(Settings.min_order_cents)) == 4000
    assert option.price_cents == 349


def test_every_product_has_exactly_one_default_option(session):
    seed(session)
    for product in session.scalars(select(Product)):
        assert [o.is_default for o in product.options].count(True) == 1


def test_delivery_days_are_added_once(session):
    seed_delivery_days(session, date(2027, 1, 10))
    seed_delivery_days(session, date(2027, 1, 10))
    assert session.scalar(select(func.count(DeliveryDay.id))) == 8


def test_demo_products_suggest_each_other(session):
    seed(session)
    products = {p.slug: p for p in session.scalars(select(Product))}
    names = {p.id: slug for slug, p in products.items()}
    assert [names[i] for i in products["mutton"].goes_with] == ["biryani-masala", "basmati-rice"]


def test_seed_keeps_chosen_matches(session):
    seed(session)
    mutton = session.scalar(select(Product).where(Product.slug == "mutton"))
    mutton.goes_with = []
    session.commit()
    seed(session)
    session.refresh(mutton)
    assert mutton.goes_with == []
