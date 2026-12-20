"""Small helpers that turn bad query-string input into a clean 400 instead of a 500."""
from datetime import date, datetime

from rest_framework.exceptions import ValidationError


def parse_date_param(params, name: str) -> date | None:
    """Return the YYYY-MM-DD date in params[name], None if absent/blank. Bad input -> HTTP 400."""
    raw = params.get(name)
    if raw in (None, ''):
        return None
    try:
        return datetime.strptime(str(raw).strip(), '%Y-%m-%d').date()
    except ValueError:
        raise ValidationError({name: f"Invalid date '{raw}'. Use YYYY-MM-DD."})


def parse_int_param(params, name: str) -> int | None:
    raw = params.get(name)
    if raw in (None, ''):
        return None
    try:
        return int(str(raw).strip())
    except ValueError:
        raise ValidationError({name: f"'{raw}' is not a valid number."})


def parse_date_range(params, start_name='date_from', end_name='date_to'):
    start = parse_date_param(params, start_name)
    end = parse_date_param(params, end_name)
    if start and end and start > end:
        raise ValidationError({start_name: f'{start_name} must not be after {end_name}.'})
    return start, end
