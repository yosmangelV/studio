"""Pure business rules for students. No I/O, so they are easy to test.

The same rules live in the `students_normalize()` trigger (migration 005), because CSV imports
skip the API. Keep both in sync.
"""
from datetime import date, datetime
from zoneinfo import ZoneInfo

from app.config import settings

ADULT_AGE = 18
MIN_BIRTH_YEAR = 1900
TRIM_CHARS = " \t\r\n"


def today_local() -> date:
    """Today's date in the gym's timezone (Europe/Madrid by default)."""
    return datetime.now(ZoneInfo(settings.school_timezone)).date()


def is_minor(birth_date: date, on: date) -> bool:
    """True when `birth_date + 18 years > on`.

    Matches PostgreSQL `date + interval '18 years'`: a 29 February birthday turns 18 on 28 February
    when the target year is not a leap year.
    """
    year = birth_date.year + ADULT_AGE
    if year > date.max.year:
        # Out of range for `date`: far in the future, so still a minor (never a 500).
        return True
    try:
        adult_on = birth_date.replace(year=year)
    except ValueError:
        adult_on = birth_date.replace(year=year, day=28)
    return adult_on > on


def birth_date_in_range(birth_date: date, today: date) -> bool:
    """A believable birth date: not in the future and not before `MIN_BIRTH_YEAR`."""
    return MIN_BIRTH_YEAR <= birth_date.year and birth_date <= today


def clean_text(value: object) -> object:
    """Trim spaces; an empty string becomes None. Non-strings pass through for Pydantic to reject."""
    if isinstance(value, str):
        return value.strip(TRIM_CHARS) or None
    return value


def clean_email(value: object) -> object:
    """Same as `clean_text`, plus lower case."""
    cleaned = clean_text(value)
    return cleaned.lower() if isinstance(cleaned, str) else cleaned


def guardian_incomplete(guardian_name: str | None, guardian_phone: str | None, guardian_email: str | None) -> bool:
    return not (guardian_name and guardian_phone and guardian_email)
