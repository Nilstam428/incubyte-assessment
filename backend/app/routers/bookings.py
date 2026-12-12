from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.booking import Booking
from app.models.user import User
from app.schemas.booking import BookingWithEventResponse
from app.services.booking_service import cancel_booking, list_user_bookings

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


@router.get("/me", response_model=list[BookingWithEventResponse])
def my_bookings_endpoint(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[Booking]:
    """List bookings made by the currently authenticated user."""
    return list_user_bookings(db, current_user.id)


@router.post("/{booking_id}/cancel", response_model=BookingWithEventResponse)
def cancel_booking_endpoint(
    booking_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    now: Annotated[datetime, Depends(get_now)],
) -> Booking:
    """Cancel a confirmed booking owned by the current user before the event starts."""
    return cancel_booking(db, booking_id=booking_id, user_id=current_user.id, now=now)
