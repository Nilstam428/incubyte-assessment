from datetime import UTC, datetime


def utcnow() -> datetime:
    """Return the current UTC-aware datetime."""
    return datetime.now(UTC)


def get_now() -> datetime:
    """FastAPI dependency providing the current UTC time (overridable in tests)."""
    return utcnow()
