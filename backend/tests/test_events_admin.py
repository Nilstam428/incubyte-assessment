from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.booking import Booking, BookingStatus
from app.models.event import Event, EventCategory
from app.models.user import User, UserRole


def _event_payload(code: str = "EVT-101") -> dict[str, object]:
    future = (datetime.now(UTC) + timedelta(days=7)).isoformat()
    return {
        "event_code": code,
        "name": "Symphony Night",
        "venue": "Grand Hall",
        "category": "concert",
        "date_time": future,
        "ticket_price": "75.50",
        "seats_available": 120,
    }


def test_admin_creates_event_and_non_admin_gets_403(
    client: TestClient,
    user_headers: dict[str, str],
    admin_headers: dict[str, str],
) -> None:
    payload = _event_payload("EVT-001")

    unauth = client.post("/api/events", json=payload)
    assert unauth.status_code == 401

    forbidden = client.post("/api/events", json=payload, headers=user_headers)
    assert forbidden.status_code == 403

    created = client.post("/api/events", json=payload, headers=admin_headers)
    assert created.status_code == 201
    data = created.json()
    assert data["event_code"] == "EVT-001"
    assert data["name"] == "Symphony Night"
    assert data["venue"] == "Grand Hall"
    assert data["category"] == "concert"
    assert Decimal(str(data["ticket_price"])) == Decimal("75.50")
    assert data["seats_available"] == 120
    assert "id" in data


def test_create_event_duplicate_code_returns_409_and_validation_returns_422(
    client: TestClient,
    admin_headers: dict[str, str],
) -> None:
    first = client.post("/api/events", json=_event_payload("DUP-01"), headers=admin_headers)
    assert first.status_code == 201

    dup = client.post("/api/events", json=_event_payload("DUP-01"), headers=admin_headers)
    assert dup.status_code == 409
    assert "detail" in dup.json()

    invalid_cases = [
        {**_event_payload("INV-1"), "name": "  "},
        {**_event_payload("INV-2"), "venue": ""},
        {**_event_payload("INV-3"), "event_code": " "},
        {**_event_payload("INV-4"), "category": "circus"},
        {**_event_payload("INV-5"), "ticket_price": "-1.00"},
        {**_event_payload("INV-6"), "seats_available": -5},
    ]
    for bad in invalid_cases:
        res = client.post("/api/events", json=bad, headers=admin_headers)
        assert res.status_code == 422


def test_update_event_own_code_ok_duplicate_409_missing_404_and_negative_seats_422(
    client: TestClient,
    user_headers: dict[str, str],
    admin_headers: dict[str, str],
) -> None:
    e1 = client.post("/api/events", json=_event_payload("UPD-01"), headers=admin_headers).json()
    client.post("/api/events", json=_event_payload("UPD-02"), headers=admin_headers)

    forbidden = client.put(
        f"/api/events/{e1['id']}", json=_event_payload("UPD-01"), headers=user_headers
    )
    assert forbidden.status_code == 403

    updated = client.put(
        f"/api/events/{e1['id']}",
        json={**_event_payload("UPD-01"), "name": "Updated Symphony", "seats_available": 80},
        headers=admin_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Updated Symphony"
    assert updated.json()["seats_available"] == 80

    conflict = client.put(
        f"/api/events/{e1['id']}",
        json=_event_payload("UPD-02"),
        headers=admin_headers,
    )
    assert conflict.status_code == 409

    bad_seats = client.put(
        f"/api/events/{e1['id']}",
        json={**_event_payload("UPD-01"), "seats_available": -1},
        headers=admin_headers,
    )
    assert bad_seats.status_code == 422

    missing = client.put(
        "/api/events/99999",
        json=_event_payload("MISS-01"),
        headers=admin_headers,
    )
    assert missing.status_code == 404


def test_delete_event_rules(
    client: TestClient,
    db_session: Session,
    user_headers: dict[str, str],
    admin_headers: dict[str, str],
) -> None:
    created = client.post(
        "/api/events", json=_event_payload("DEL-01"), headers=admin_headers
    ).json()
    event_id = created["id"]

    forbidden = client.delete(f"/api/events/{event_id}", headers=user_headers)
    assert forbidden.status_code == 403

    missing = client.delete("/api/events/99999", headers=admin_headers)
    assert missing.status_code == 404

    # Create a confirmed booking on the event -> delete must fail with 409
    user = User(name="Booker", email="booker@example.com", password_hash="h", role=UserRole.USER)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    booking = Booking(
        user_id=user.id,
        event_id=event_id,
        tickets=2,
        total_price=Decimal("151.00"),
        status=BookingStatus.CONFIRMED,
    )
    db_session.add(booking)
    db_session.commit()

    blocked = client.delete(f"/api/events/{event_id}", headers=admin_headers)
    assert blocked.status_code == 409

    # If the booking is cancelled, deleting the event succeeds
    booking.status = BookingStatus.CANCELLED
    db_session.commit()

    deleted = client.delete(f"/api/events/{event_id}", headers=admin_headers)
    assert deleted.status_code == 204
    assert db_session.get(Event, event_id) is None

    # Create and delete clean event with zero bookings
    clean_event = Event(
        event_code="DEL-02",
        name="Clean Event",
        venue="Room 1",
        category=EventCategory.CONFERENCE,
        date_time=datetime.now(UTC) + timedelta(days=4),
        ticket_price=Decimal("10.00"),
        seats_available=10,
    )
    db_session.add(clean_event)
    db_session.commit()
    db_session.refresh(clean_event)

    res = client.delete(f"/api/events/{clean_event.id}", headers=admin_headers)
    assert res.status_code == 204
