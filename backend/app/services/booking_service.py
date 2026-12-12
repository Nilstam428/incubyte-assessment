from datetime import UTC, datetime
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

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


def list_user_bookings(db: Session, user_id: int) -> list[Booking]:
    """Return all bookings belonging to the user with their associated events."""
    stmt = (
        select(Booking)
        .options(joinedload(Booking.event))
        .where(Booking.user_id == user_id)
        .order_by(Booking.booked_at.desc(), Booking.id.desc())
    )
    return list(db.scalars(stmt).all())


def cancel_booking(
    db: Session,
    *,
    booking_id: int,
    user_id: int,
    now: datetime,
) -> Booking:
    """Cancel a confirmed booking owned by the user before the event starts and restore seats."""
    booking = db.scalar(
        select(Booking).options(joinedload(Booking.event)).where(Booking.id == booking_id)
    )
    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )
    if booking.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only cancel your own bookings",
        )
    if booking.status == BookingStatus.CANCELLED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Booking is already cancelled",
        )
    if _normalize_utc(booking.event.date_time) <= _normalize_utc(now):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot cancel booking after the event has started",
        )

    booking_update = db.execute(
        update(Booking)
        .where(Booking.id == booking_id, Booking.status == BookingStatus.CONFIRMED)
        .values(status=BookingStatus.CANCELLED)
    )
    if booking_update.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Booking is already cancelled",
        )

    db.execute(
        update(Event)
        .where(Event.id == booking.event_id)
        .values(seats_available=Event.seats_available + booking.tickets)
    )
    db.commit()
    db.expire_all()
    refreshed = db.scalar(
        select(Booking).options(joinedload(Booking.event)).where(Booking.id == booking_id)
    )
    assert refreshed is not None
    return refreshed
