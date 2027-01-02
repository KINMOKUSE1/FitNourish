import json
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo


@dataclass
class RequestClock:
    day: date | None = None


_clock: ContextVar[RequestClock | None] = ContextVar("business_clock", default=None)
_override: ContextVar[date | None] = ContextVar("historical_day", default=None)
DEMO_CLOCK_FILE = Path(__file__).resolve().parents[2] / ".local" / "demo-clock.json"


@contextmanager
def request_clock():
    clock = RequestClock()
    token = _clock.set(clock)
    try:
        yield clock
    finally:
        _clock.reset(token)


@contextmanager
def historical_day(day):
    token = _override.set(day)
    try:
        yield
    finally:
        _override.reset(token)


def identify_account(account_id):
    clock = _clock.get()
    if clock is None:
        return
    clock.day = None
    if DEMO_CLOCK_FILE.exists():
        config = json.loads(DEMO_CLOCK_FILE.read_text(encoding="utf-8"))
        if str(account_id) in config["accountIds"]:
            clock.day = date.fromisoformat(config["day"])


def today():
    clock = _clock.get()
    return (
        _override.get()
        or (clock.day if clock else None)
        or datetime.now(ZoneInfo("Asia/Shanghai")).date()
    )
