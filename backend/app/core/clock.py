from datetime import UTC, datetime


def utcnow() -> datetime:
    """Return the current UTC-aware datetime."""
    return datetime.now(UTC)


def ensure_utc(value: datetime) -> datetime:
    """Normalize a naive or offset datetime to a UTC-aware datetime."""
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def get_now() -> datetime:
    """FastAPI dependency providing the current UTC time (overridable in tests)."""
    return utcnow()
