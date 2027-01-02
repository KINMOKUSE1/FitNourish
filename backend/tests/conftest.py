import os
from datetime import UTC, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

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


@pytest.fixture
def business_clock(monkeypatch):
    class ControlledDateTime(datetime):
        current_day = datetime.now(ZoneInfo("Asia/Shanghai")).date()
        instant_utc = None

        @classmethod
        def now(cls, tz=None):
            point = cls.instant_utc or datetime.combine(
                cls.current_day, datetime.min.time(), UTC
            ) + timedelta(hours=4)
            return point.astimezone(tz) if tz else point.replace(tzinfo=None)

    # Only the external clock is controlled; all business reads/writes use HTTP.
    monkeypatch.setattr("app.business_time.datetime", ControlledDateTime)
    return ControlledDateTime
