from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.event import Event, EventCategory


def test_add_seats_admin_succeeds_and_guards_apply(
    client: TestClient,
    db_session: Session,
    user_headers: dict[str, str],
    admin_headers: dict[str, str],
) -> None:
    event = Event(
        event_code="SEATS-01",
        name="Seat Test",
        venue="Hall C",
        category=EventCategory.THEATRE,
        date_time=datetime.now(UTC) + timedelta(days=5),
        ticket_price=Decimal("50.00"),
        seats_available=20,
    )
    db_session.add(event)
    db_session.commit()
    db_session.refresh(event)

    unauth = client.post(f"/api/events/{event.id}/add-seats", json={"seats": 10})
    assert unauth.status_code == 401

    forbidden = client.post(
        f"/api/events/{event.id}/add-seats",
        json={"seats": 10},
        headers=user_headers,
    )
    assert forbidden.status_code == 403

    for bad in [0, -5, 2.5, "five", True]:
        bad_res = client.post(
            f"/api/events/{event.id}/add-seats",
            json={"seats": bad},
            headers=admin_headers,
        )
        assert bad_res.status_code == 422

    missing = client.post(
        "/api/events/99999/add-seats",
        json={"seats": 5},
        headers=admin_headers,
    )
    assert missing.status_code == 404

    ok = client.post(
        f"/api/events/{event.id}/add-seats",
        json={"seats": 15},
        headers=admin_headers,
    )
    assert ok.status_code == 200
    assert ok.json()["seats_available"] == 35

    db_session.expire_all()
    refreshed = db_session.get(Event, event.id)
    assert refreshed is not None
    assert refreshed.seats_available == 35
