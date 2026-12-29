"""Gym-local time. Render runs in UTC, but the gym's month and due day are Madrid dates."""
from datetime import date, datetime
from zoneinfo import ZoneInfo

GYM_TIMEZONE = ZoneInfo("Europe/Madrid")


def today_madrid() -> date:
    return datetime.now(GYM_TIMEZONE).date()


def current_period() -> str:
    today = today_madrid()
    return f"{today.year:04d}-{today.month:02d}"
