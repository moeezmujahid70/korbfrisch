import os

import pytest
from sqlalchemy.engine import make_url

TEST_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://korbfrisch@127.0.0.1:5433/korbfrisch_test"
)
if not (make_url(TEST_URL).database or "").endswith("_test"):
    raise RuntimeError("Tests only run against a database whose name ends in _test")
os.environ["DATABASE_URL"] = TEST_URL

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.db import engine, get_session  # noqa: E402
from app.main import app  # noqa: E402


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
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
