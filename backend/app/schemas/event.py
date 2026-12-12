from datetime import UTC, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

from app.models.event import EventCategory


class EventPayload(BaseModel):
    """Shared validated payload for creating or updating an event."""

    event_code: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=200)
    venue: str = Field(..., min_length=1, max_length=200)
    category: EventCategory
    date_time: datetime
    ticket_price: Decimal = Field(..., ge=Decimal("0.00"), max_digits=10, decimal_places=2)
    seats_available: StrictInt = Field(..., ge=0)

    @field_validator("event_code", "name", "venue")
    @classmethod
    def _strip_non_empty(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field must not be blank")
        return stripped

    @field_validator("date_time")
    @classmethod
    def _ensure_utc(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)


class EventCreate(EventPayload):
    """Request payload for creating an event."""


class EventUpdate(EventPayload):
    """Request payload for updating an event."""


class AddSeatsRequest(BaseModel):
    """Payload to increase available seats on an event."""

    seats: StrictInt = Field(..., ge=1)


class EventResponse(BaseModel):
    """Serialized event details returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    event_code: str
    name: str
    venue: str
    category: EventCategory
    date_time: datetime
    ticket_price: Decimal
    seats_available: int
    created_at: datetime
