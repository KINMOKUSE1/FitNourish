import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy.engine import make_url

# A separate, explicitly named database is mandatory; never migrate the dev DB.
test_url = os.environ.get("TEST_DATABASE_URL")
if not test_url or not (make_url(test_url).database or "").endswith("_test"):
    raise RuntimeError(
        "Set TEST_DATABASE_URL to a dedicated PostgreSQL database ending in _test"
    )
if not make_url(test_url).drivername.startswith("postgresql"):
    raise RuntimeError("Integration tests require PostgreSQL")
os.environ["DATABASE_URL"] = test_url


@pytest.fixture(scope="session", autouse=True)
def migrated_database():
    command.upgrade(Config(str(Path(__file__).parents[1] / "alembic.ini")), "head")
