from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.db import create_session_factory
from app.main import app
from app.models.booking import Booking, BookingStatus
from app.models.event import Event, EventCategory
from app.models.user import User, UserRole
from app.services.booking_service import book_tickets


def _create_event(
    db: Session,
    *,
    code: str = "BOOK-01",
    date_time: datetime,
    price: Decimal = Decimal("40.00"),
    seats: int = 10,
) -> Event:
    event = Event(
        event_code=code,
        name="Live Show",
        venue="Main Stage",
        category=EventCategory.CONCERT,
        date_time=date_time,
        ticket_price=price,
        seats_available=seats,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def test_book_tickets_success_and_price_snapshot(
    client: TestClient,
    db_session: Session,
    user_headers: dict[str, str],
    admin_headers: dict[str, str],
) -> None:
    fixed_now = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
    app.dependency_overrides[get_now] = lambda: fixed_now

    event = _create_event(
        db_session,
        code="SNAP-01",
        date_time=fixed_now + timedelta(days=5),
        price=Decimal("35.50"),
        seats=10,
    )

    unauth = client.post(f"/api/events/{event.id}/book", json={"tickets": 2})
    assert unauth.status_code == 401

    res = client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 3},
        headers=user_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["event_id"] == event.id
    assert data["tickets"] == 3
    assert Decimal(str(data["total_price"])) == Decimal("106.50")
    assert data["status"] == "confirmed"
    assert "booked_at" in data

    db_session.expire_all()
    refreshed_event = db_session.get(Event, event.id)
    assert refreshed_event is not None
    assert refreshed_event.seats_available == 7

    # Admin updates price later -> existing booking total_price remains unchanged
    upd = client.put(
        f"/api/events/{event.id}",
        json={
            "event_code": "SNAP-01",
            "name": "Live Show",
            "venue": "Main Stage",
            "category": "concert",
            "date_time": (fixed_now + timedelta(days=5)).isoformat(),
            "ticket_price": "99.00",
            "seats_available": 7,
        },
        headers=admin_headers,
    )
    assert upd.status_code == 200

    booking = db_session.get(Booking, data["id"])
    assert booking is not None
    assert booking.total_price == Decimal("106.50")


def test_book_tickets_validation_and_error_cases(
    client: TestClient,
    db_session: Session,
    user_headers: dict[str, str],
) -> None:
    fixed_now = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
    app.dependency_overrides[get_now] = lambda: fixed_now

    upcoming = _create_event(
        db_session,
        code="VAL-01",
        date_time=fixed_now + timedelta(days=2),
        seats=4,
    )
    sold_out = _create_event(
        db_session,
        code="SOLD-01",
        date_time=fixed_now + timedelta(days=2),
        seats=0,
    )
    past = _create_event(
        db_session,
        code="PAST-01",
        date_time=fixed_now - timedelta(minutes=1),
        seats=10,
    )

    # Non-integer, boolean, 0, negative -> 422
    for bad in [0, -2, 1.5, "two", True]:
        res = client.post(
            f"/api/events/{upcoming.id}/book",
            json={"tickets": bad},
            headers=user_headers,
        )
        assert res.status_code == 422

    # Unknown event -> 404
    missing = client.post(
        "/api/events/99999/book",
        json={"tickets": 1},
        headers=user_headers,
    )
    assert missing.status_code == 404

    # Past event -> 400
    past_res = client.post(
        f"/api/events/{past.id}/book",
        json={"tickets": 1},
        headers=user_headers,
    )
    assert past_res.status_code == 400

    # More than available -> 409 with available count in detail, seats unchanged
    too_many = client.post(
        f"/api/events/{upcoming.id}/book",
        json={"tickets": 5},
        headers=user_headers,
    )
    assert too_many.status_code == 409
    assert "4" in too_many.json()["detail"]

    db_session.expire_all()
    assert db_session.get(Event, upcoming.id).seats_available == 4

    # Sold out -> 409 with 0 in detail
    sold_res = client.post(
        f"/api/events/{sold_out.id}/book",
        json={"tickets": 1},
        headers=user_headers,
    )
    assert sold_res.status_code == 409
    assert "0" in sold_res.json()["detail"]


def test_atomic_seat_decrement_prevents_overselling(
    db_engine: Engine,
    db_session: Session,
) -> None:
    fixed_now = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
    u1 = User(name="U1", email="u1@example.com", password_hash="h", role=UserRole.USER)
    u2 = User(name="U2", email="u2@example.com", password_hash="h", role=UserRole.USER)
    db_session.add_all([u1, u2])
    db_session.commit()
    db_session.refresh(u1)
    db_session.refresh(u2)

    event = _create_event(
        db_session,
        code="RACE-01",
        date_time=fixed_now + timedelta(days=3),
        seats=3,
    )

    session_factory = create_session_factory(db_engine)

    def _try_book(user_id: int) -> str:
        with session_factory() as s:
            try:
                booking = book_tickets(
                    s, user_id=user_id, event_id=event.id, tickets=2, now=fixed_now
                )
                return booking.status.value
            except Exception as exc:  # noqa: BLE001
                return f"error:{getattr(exc, 'status_code', type(exc).__name__)}"

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(_try_book, [u1.id, u2.id]))

    assert results.count(BookingStatus.CONFIRMED.value) == 1
    assert results.count("error:409") == 1

    db_session.expire_all()
    final_event = db_session.get(Event, event.id)
    assert final_event is not None
    assert final_event.seats_available == 1
