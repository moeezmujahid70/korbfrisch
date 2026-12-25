import os
import secrets
import uuid
from datetime import UTC, date, datetime

import pytest
from argon2 import PasswordHasher
from sqlalchemy import select
from sqlalchemy.engine import make_url

TEST_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://korbfrisch@127.0.0.1:5433/korbfrisch_test"
)
if not (make_url(TEST_URL).database or "").endswith("_test"):
    raise RuntimeError("Tests only run against a database whose name ends in _test")
os.environ["DATABASE_URL"] = TEST_URL
os.environ["WHATSAPP_NUMBER"] = ""
os.environ["COOKIE_SECURE"] = "true"
# Tests never send anything.
os.environ["SEND_ALERTS"] = "false"
for name in (
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_CHAT_ID",
    "SHOP_EMAIL_KEY",
    "SHOP_EMAIL_FROM",
    "SHOP_ALERT_EMAIL",
    "SHOP_URL",
):
    os.environ[name] = ""
PASSWORD = "a long test password"
# Cheap settings keep the tests fast.
os.environ["ADMIN_PASSWORD_HASH"] = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1).hash(
    PASSWORD
)

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.db import engine, get_session  # noqa: E402
from app.delivery import deadline_for, get_now  # noqa: E402
from app.limits import all_logins_limiter, login_limiter, order_limiter  # noqa: E402
from app.main import app  # noqa: E402
from app.models import DeliveryDay, Order, OrderItem, Product, ProductOption  # noqa: E402
from app.seed import seed, seed_delivery_days  # noqa: E402

NOW = datetime(2027, 1, 13, 9, tzinfo=UTC)


@pytest.fixture(scope="session")
def migrated():
    config = Config("alembic.ini")
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    yield
    engine.dispose()


@pytest.fixture
def session(migrated):
    """A session whose commits are undone after the test."""
    with engine.connect() as connection:
        transaction = connection.begin()
        with Session(connection, join_transaction_mode="create_savepoint") as s:
            yield s
        transaction.rollback()


@pytest.fixture
def client(session):
    app.dependency_overrides[get_session] = lambda: session
    app.dependency_overrides[get_now] = lambda: NOW
    # https, because the login cookie is only sent over a secure connection.
    with TestClient(app, base_url="https://testserver") as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def fresh_limits():
    login_limiter.clear()
    all_logins_limiter.clear()
    order_limiter.clear()


@pytest.fixture
def admin(client):
    """A second browser that is logged in. `client` stays a normal customer."""
    c = TestClient(app, base_url="https://testserver")
    assert c.post("/api/admin/login", json={"password": PASSWORD}).status_code == 204
    return c


@pytest.fixture
def shop(session):
    """Demo products, plus delivery days from 12 January 2027."""
    seed(session)
    seed_delivery_days(session, datetime(2027, 1, 10, tzinfo=UTC).date())


@pytest.fixture
def make_order(session, shop):
    """Saves orders directly. Default: 1 kg mutton and 1 kg red lentils for Friday 15 January."""

    def make(day=date(2027, 1, 15), slugs=("mutton", "red-lentils"), **fields):
        delivery_day = session.scalar(select(DeliveryDay).where(DeliveryDay.date == day))
        if delivery_day is None:
            delivery_day = DeliveryDay(date=day, deadline_at=deadline_for(day))
        options = [
            session.scalar(
                select(ProductOption)
                .join(Product)
                .where(Product.slug == slug, ProductOption.is_default)
            )
            for slug in slugs
        ]
        order = Order(
            **{
                "public_code": secrets.token_urlsafe(16),
                "client_token": uuid.uuid4(),
                "source": "website",
                "locale": "de",
                "name": "Alex Muster",
                "phone": "+4915123456789",
                "address": "Musterstraße 1",
                "payment_method": "cash",
                "delivery_fee_cents": 200,
                "estimated_total_cents": 200 + sum(o.price_cents for o in options),
                "delivery_day": delivery_day,
                "items": [
                    OrderItem(
                        product_id=o.product_id,
                        option_id=o.id,
                        name_de=o.product.name_de,
                        name_en=o.product.name_en,
                        option_name_de=o.name_de,
                        option_name_en=o.name_en,
                        pack_amount=o.pack_amount,
                        pack_unit=o.pack_unit,
                        unit_price_cents=o.price_cents,
                        quantity=1,
                    )
                    for o in options
                ],
                **fields,
            }
        )
        session.add(order)
        session.commit()
        return order

    return make


@pytest.fixture
def order(make_order):
    return make_order()


def option(session, slug, index=0):
    return session.scalar(select(Product).where(Product.slug == slug)).options[index]


@pytest.fixture
def valid_order(session, shop):
    friday = session.scalar(select(DeliveryDay).where(DeliveryDay.date == date(2027, 1, 15)))
    base = {
        "source": "website",
        "locale": "en",
        "name": "Alex Muster",
        "phone": "0151 23456789",
        "address": "Example Dorm, Musterstraße 1",
        "room": "214",
        "note": "Please ring at the main door.",
        "email": "alex@example.com",
        "delivery_day_id": friday.id,
        "payment_method": "cash",
        "items": [
            {"option_id": option(session, "chicken").id, "quantity": 2},
            {"option_id": option(session, "mutton").id, "quantity": 1},
            {"option_id": option(session, "biryani-masala").id, "quantity": 1},
        ],
        "expected_total_cents": 3676,
    }
    return lambda **changes: base | {"client_token": str(uuid.uuid4())} | changes
