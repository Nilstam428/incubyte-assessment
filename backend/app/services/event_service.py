from datetime import UTC, datetime
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.booking import Booking, BookingStatus
from app.models.event import Event, EventCategory
from app.schemas.event import EventCreate, EventUpdate


def _normalize_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _get_event_or_404(db: Session, event_id: int) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )
    return event


def list_upcoming_events(db: Session, now: datetime) -> list[Event]:
    """Return upcoming events (date_time > now) sorted ascending by date_time."""
    stmt = (
        select(Event)
        .where(Event.date_time > _normalize_utc(now))
        .order_by(Event.date_time.asc(), Event.id.asc())
    )
    return list(db.scalars(stmt).all())


def search_events(
    db: Session,
    now: datetime,
    *,
    name: str | None = None,
    venue: str | None = None,
    category: EventCategory | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    price_min: Decimal | None = None,
    price_max: Decimal | None = None,
    include_past: bool = False,
) -> list[Event]:
    """Search events with combinable filters and validated ranges."""
    norm_from = _normalize_utc(date_from) if date_from is not None else None
    norm_to = _normalize_utc(date_to) if date_to is not None else None

    if norm_from is not None and norm_to is not None and norm_from > norm_to:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="date_from must be before or equal to date_to",
        )
    if price_min is not None and price_max is not None and price_min > price_max:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="price_min must be less than or equal to price_max",
        )

    stmt = select(Event)
    if norm_from is not None:
        stmt = stmt.where(Event.date_time >= norm_from)
    elif not include_past:
        stmt = stmt.where(Event.date_time > _normalize_utc(now))

    if norm_to is not None:
        stmt = stmt.where(Event.date_time <= norm_to)
    if name is not None and name.strip():
        stmt = stmt.where(Event.name.ilike(f"%{name.strip()}%"))
    if venue is not None and venue.strip():
        stmt = stmt.where(Event.venue.ilike(f"%{venue.strip()}%"))
    if category is not None:
        stmt = stmt.where(Event.category == category)
    if price_min is not None:
        stmt = stmt.where(Event.ticket_price >= price_min)
    if price_max is not None:
        stmt = stmt.where(Event.ticket_price <= price_max)

    stmt = stmt.order_by(Event.date_time.asc(), Event.id.asc())
    return list(db.scalars(stmt).all())


def create_event(db: Session, payload: EventCreate) -> Event:
    """Create a new event, rejecting duplicate event_code with 409."""
    existing = db.scalar(select(Event).where(Event.event_code == payload.event_code))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Event code '{payload.event_code}' already exists",
        )

    event = Event(**payload.model_dump())
    db.add(event)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Event code '{payload.event_code}' already exists",
        ) from exc
    db.refresh(event)
    return event


def update_event(db: Session, event_id: int, payload: EventUpdate) -> Event:
    """Update an existing event, allowing its own event_code while rejecting collisions."""
    event = _get_event_or_404(db, event_id)

    conflict = db.scalar(
        select(Event).where(Event.event_code == payload.event_code, Event.id != event_id)
    )
    if conflict is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Event code '{payload.event_code}' already exists",
        )

    for field, value in payload.model_dump().items():
        setattr(event, field, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Event code '{payload.event_code}' already exists",
        ) from exc
    db.refresh(event)
    return event


def delete_event(db: Session, event_id: int) -> None:
    """Delete an event if it has no confirmed bookings; otherwise raise 409."""
    event = _get_event_or_404(db, event_id)

    has_confirmed = db.scalar(
        select(Booking.id).where(
            Booking.event_id == event_id,
            Booking.status == BookingStatus.CONFIRMED,
        )
    )
    if has_confirmed is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete event with confirmed bookings",
        )

    db.execute(delete(Booking).where(Booking.event_id == event_id))
    db.delete(event)
    db.commit()


def add_seats(db: Session, event_id: int, seats: int) -> Event:
    """Atomically increase available seats for an event."""
    result = db.execute(
        update(Event)
        .where(Event.id == event_id)
        .values(seats_available=Event.seats_available + seats)
    )
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )
    db.commit()
    return _get_event_or_404(db, event_id)
