import os
from datetime import UTC, datetime

import pytest
from argon2 import PasswordHasher
from sqlalchemy.engine import make_url

TEST_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://korbfrisch@127.0.0.1:5433/korbfrisch_test"
)
if not (make_url(TEST_URL).database or "").endswith("_test"):
    raise RuntimeError("Tests only run against a database whose name ends in _test")
os.environ["DATABASE_URL"] = TEST_URL
os.environ["WHATSAPP_NUMBER"] = ""
os.environ["DEMO_MODE"] = "true"
os.environ["COOKIE_SECURE"] = "true"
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
from app.delivery import get_now  # noqa: E402
from app.limits import login_limiter, order_limiter  # noqa: E402
from app.main import app  # noqa: E402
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
