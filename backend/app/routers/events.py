from datetime import datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.db import get_db
from app.core.deps import get_current_user, require_admin
from app.models.event import Event, EventCategory
from app.models.user import User
from app.schemas.booking import BookingResponse, BookTicketsRequest
from app.schemas.event import AddSeatsRequest, EventCreate, EventResponse, EventUpdate
from app.services.booking_service import book_tickets
from app.services.event_service import (
    add_seats,
    create_event,
    delete_event,
    list_upcoming_events,
    search_events,
    update_event,
)

router = APIRouter(prefix="/api/events", tags=["events"])


@router.get("", response_model=list[EventResponse])
def list_events_endpoint(
    db: Annotated[Session, Depends(get_db)],
    _user: Annotated[User, Depends(get_current_user)],
    now: Annotated[datetime, Depends(get_now)],
) -> list[Event]:
    """List upcoming events sorted by date and time."""
    return list_upcoming_events(db, now)


@router.get("/search", response_model=list[EventResponse])
def search_events_endpoint(
    db: Annotated[Session, Depends(get_db)],
    _user: Annotated[User, Depends(get_current_user)],
    now: Annotated[datetime, Depends(get_now)],
    name: str | None = None,
    venue: str | None = None,
    category: EventCategory | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    price_min: Annotated[Decimal | None, Query(ge=Decimal("0.00"))] = None,
    price_max: Annotated[Decimal | None, Query(ge=Decimal("0.00"))] = None,
    include_past: bool = False,
) -> list[Event]:
    """Filter events by name, venue, category, date range, and price range."""
    return search_events(
        db,
        now,
        name=name,
        venue=venue,
        category=category,
        date_from=date_from,
        date_to=date_to,
        price_min=price_min,
        price_max=price_max,
        include_past=include_past,
    )


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event_endpoint(
    payload: EventCreate,
    db: Annotated[Session, Depends(get_db)],
    _admin: Annotated[User, Depends(require_admin)],
) -> Event:
    """Create a new event (admin only)."""
    return create_event(db, payload)


@router.put("/{event_id}", response_model=EventResponse)
def update_event_endpoint(
    event_id: int,
    payload: EventUpdate,
    db: Annotated[Session, Depends(get_db)],
    _admin: Annotated[User, Depends(require_admin)],
) -> Event:
    """Update an existing event (admin only)."""
    return update_event(db, event_id, payload)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event_endpoint(
    event_id: int,
    db: Annotated[Session, Depends(get_db)],
    _admin: Annotated[User, Depends(require_admin)],
) -> Response:
    """Delete an event if it has no confirmed bookings (admin only)."""
    delete_event(db, event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{event_id}/book",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def book_event_endpoint(
    event_id: int,
    payload: BookTicketsRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    now: Annotated[datetime, Depends(get_now)],
) -> object:
    """Book one or more tickets for an upcoming event."""
    return book_tickets(
        db,
        user_id=current_user.id,
        event_id=event_id,
        tickets=payload.tickets,
        now=now,
    )


@router.post("/{event_id}/add-seats", response_model=EventResponse)
def add_seats_endpoint(
    event_id: int,
    payload: AddSeatsRequest,
    db: Annotated[Session, Depends(get_db)],
    _admin: Annotated[User, Depends(require_admin)],
) -> Event:
    """Increase available seats for an event (admin only)."""
    return add_seats(db, event_id, payload.seats)
