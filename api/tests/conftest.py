import os
from datetime import UTC, datetime

import pytest
from sqlalchemy.engine import make_url

TEST_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://korbfrisch@127.0.0.1:5433/korbfrisch_test"
)
if not (make_url(TEST_URL).database or "").endswith("_test"):
    raise RuntimeError("Tests only run against a database whose name ends in _test")
os.environ["DATABASE_URL"] = TEST_URL
os.environ["WHATSAPP_NUMBER"] = ""
os.environ["DEMO_MODE"] = "true"

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.db import engine, get_session  # noqa: E402
from app.delivery import get_now  # noqa: E402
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
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def shop(session):
    """Demo products, plus delivery days from 12 January 2027."""
    seed(session)
    seed_delivery_days(session, datetime(2027, 1, 10, tzinfo=UTC).date())
