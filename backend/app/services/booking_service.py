from datetime import UTC, datetime
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.booking import Booking, BookingStatus
from app.models.event import Event


def _normalize_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def book_tickets(
    db: Session,
    *,
    user_id: int,
    event_id: int,
    tickets: int,
    now: datetime,
) -> Booking:
    """Book tickets for an upcoming event using an atomic seat-decrement update."""
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )

    norm_now = _normalize_utc(now)
    if _normalize_utc(event.date_time) <= norm_now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot book a past or already started event",
        )

    unit_price = Decimal(event.ticket_price)

    result = db.execute(
        update(Event)
        .where(Event.id == event_id, Event.seats_available >= tickets)
        .values(seats_available=Event.seats_available - tickets)
    )
    if result.rowcount != 1:
        db.rollback()
        available = db.scalar(select(Event.seats_available).where(Event.id == event_id))
        remaining = available if available is not None else 0
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only {remaining} seats available",
        )

    total_price = (unit_price * tickets).quantize(Decimal("0.01"))
    booking = Booking(
        user_id=user_id,
        event_id=event_id,
        tickets=tickets,
        total_price=total_price,
        booked_at=norm_now,
        status=BookingStatus.CONFIRMED,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking
