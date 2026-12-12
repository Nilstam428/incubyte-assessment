from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.main import app
from app.models.event import Event, EventCategory


def _register_and_login(client: TestClient, email: str) -> dict[str, str]:
    client.post(
        "/api/auth/register",
        json={"name": email.split("@")[0], "email": email, "password": "Password123!"},
    )
    res = client.post("/api/auth/login", json={"email": email, "password": "Password123!"})
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_my_bookings_returns_only_own_bookings_with_event_info(
    client: TestClient,
    db_session: Session,
) -> None:
    fixed_now = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
    app.dependency_overrides[get_now] = lambda: fixed_now

    event = Event(
        event_code="ME-01",
        name="Indie Fest",
        venue="Park Stage",
        category=EventCategory.CONCERT,
        date_time=fixed_now + timedelta(days=10),
        ticket_price=Decimal("40.00"),
        seats_available=20,
    )
    db_session.add(event)
    db_session.commit()
    db_session.refresh(event)

    user1_headers = _register_and_login(client, "one@example.com")
    user2_headers = _register_and_login(client, "two@example.com")

    unauth = client.get("/api/bookings/me")
    assert unauth.status_code == 401

    client.post(f"/api/events/{event.id}/book", json={"tickets": 2}, headers=user1_headers)
    client.post(f"/api/events/{event.id}/book", json={"tickets": 3}, headers=user2_headers)

    me1 = client.get("/api/bookings/me", headers=user1_headers)
    assert me1.status_code == 200
    items = me1.json()
    assert len(items) == 1
    assert items[0]["tickets"] == 2
    assert Decimal(str(items[0]["total_price"])) == Decimal("80.00")
    assert items[0]["status"] == "confirmed"
    assert items[0]["event"]["name"] == "Indie Fest"
    assert items[0]["event"]["event_code"] == "ME-01"


def test_cancel_booking_restores_seats_and_enforces_ownership_status_and_time_rules(
    client: TestClient,
    db_session: Session,
) -> None:
    booking_time = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
    event_start = booking_time + timedelta(days=2)
    current_clock = booking_time
    app.dependency_overrides[get_now] = lambda: current_clock

    event = Event(
        event_code="CANC-01",
        name="Tech Talk",
        venue="Auditorium",
        category=EventCategory.CONFERENCE,
        date_time=event_start,
        ticket_price=Decimal("50.00"),
        seats_available=10,
    )
    db_session.add(event)
    db_session.commit()
    db_session.refresh(event)

    owner_headers = _register_and_login(client, "owner@example.com")
    other_headers = _register_and_login(client, "other@example.com")

    b1 = client.post(f"/api/events/{event.id}/book", json={"tickets": 3}, headers=owner_headers)
    b2 = client.post(f"/api/events/{event.id}/book", json={"tickets": 2}, headers=owner_headers)
    assert b1.status_code == 201
    assert b2.status_code == 201
    booking1_id = b1.json()["id"]
    booking2_id = b2.json()["id"]

    # Unknown booking -> 404
    missing = client.post("/api/bookings/99999/cancel", headers=owner_headers)
    assert missing.status_code == 404

    # Another user -> 403
    forbidden = client.post(f"/api/bookings/{booking1_id}/cancel", headers=other_headers)
    assert forbidden.status_code == 403

    # Owner cancels before event start -> 200, seats restored
    cancelled = client.post(f"/api/bookings/{booking1_id}/cancel", headers=owner_headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    db_session.expire_all()
    assert db_session.get(Event, event.id).seats_available == 8

    # Double cancel -> 409
    double_cancel = client.post(f"/api/bookings/{booking1_id}/cancel", headers=owner_headers)
    assert double_cancel.status_code == 409

    # Advance injectable clock past event start -> 400
    current_clock = event_start + timedelta(minutes=1)
    too_late = client.post(f"/api/bookings/{booking2_id}/cancel", headers=owner_headers)
    assert too_late.status_code == 400
