from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.config import settings

# hide_parameters keeps customer details out of error logs.
engine = create_engine(settings.database_url, pool_pre_ping=True, hide_parameters=True)


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
