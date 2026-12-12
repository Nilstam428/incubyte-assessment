from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.main import app
from app.models.event import Event, EventCategory


def _seed_events(db: Session, base_now: datetime) -> list[Event]:
    events = [
        Event(
            event_code="PAST-01",
            name="Past Jazz",
            venue="Old Club",
            category=EventCategory.CONCERT,
            date_time=base_now - timedelta(days=2),
            ticket_price=Decimal("30.00"),
            seats_available=50,
        ),
        Event(
            event_code="FUT-02",
            name="Tech Summit 2027",
            venue="Metro Convention Center",
            category=EventCategory.CONFERENCE,
            date_time=base_now + timedelta(days=10),
            ticket_price=Decimal("150.00"),
            seats_available=200,
        ),
        Event(
            event_code="FUT-01",
            name="Midnight Rock Concert",
            venue="City Arena",
            category=EventCategory.CONCERT,
            date_time=base_now + timedelta(days=3),
            ticket_price=Decimal("60.00"),
            seats_available=80,
        ),
        Event(
            event_code="FUT-03",
            name="Championship Finals",
            venue="National Stadium",
            category=EventCategory.SPORTS,
            date_time=base_now + timedelta(days=20),
            ticket_price=Decimal("95.00"),
            seats_available=500,
        ),
        Event(
            event_code="FUT-04",
            name="Hamlet Live",
            venue="Royal Theatre",
            category=EventCategory.THEATRE,
            date_time=base_now + timedelta(days=5),
            ticket_price=Decimal("45.00"),
            seats_available=40,
        ),
    ]
    db.add_all(events)
    db.commit()
    return events


def test_list_upcoming_events_sorted_and_excludes_past(
    client: TestClient,
    db_session: Session,
    user_headers: dict[str, str],
) -> None:
    fixed_now = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
    _seed_events(db_session, fixed_now)
    app.dependency_overrides[get_now] = lambda: fixed_now

    unauth = client.get("/api/events")
    assert unauth.status_code == 401

    res = client.get("/api/events", headers=user_headers)
    assert res.status_code == 200
    codes = [item["event_code"] for item in res.json()]
    assert codes == ["FUT-01", "FUT-04", "FUT-02", "FUT-03"]


def test_search_events_filters_and_combinations(
    client: TestClient,
    db_session: Session,
    user_headers: dict[str, str],
) -> None:
    fixed_now = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
    _seed_events(db_session, fixed_now)
    app.dependency_overrides[get_now] = lambda: fixed_now

    # Route ordering check: /api/events/search must not be swallowed by /{id}
    by_name = client.get("/api/events/search", params={"name": "rock"}, headers=user_headers)
    assert by_name.status_code == 200
    assert [e["event_code"] for e in by_name.json()] == ["FUT-01"]

    by_venue = client.get("/api/events/search", params={"venue": "THEATRE"}, headers=user_headers)
    assert by_venue.status_code == 200
    assert [e["event_code"] for e in by_venue.json()] == ["FUT-04"]

    by_category = client.get(
        "/api/events/search", params={"category": "conference"}, headers=user_headers
    )
    assert by_category.status_code == 200
    assert [e["event_code"] for e in by_category.json()] == ["FUT-02"]

    by_price = client.get(
        "/api/events/search",
        params={"price_min": "45", "price_max": "100"},
        headers=user_headers,
    )
    assert by_price.status_code == 200
    assert [e["event_code"] for e in by_price.json()] == ["FUT-01", "FUT-04", "FUT-03"]

    by_dates = client.get(
        "/api/events/search",
        params={
            "date_from": (fixed_now + timedelta(days=4)).isoformat(),
            "date_to": (fixed_now + timedelta(days=12)).isoformat(),
        },
        headers=user_headers,
    )
    assert by_dates.status_code == 200
    assert [e["event_code"] for e in by_dates.json()] == ["FUT-04", "FUT-02"]

    combined = client.get(
        "/api/events/search",
        params={"venue": "arena", "category": "concert", "price_max": "70"},
        headers=user_headers,
    )
    assert combined.status_code == 200
    assert [e["event_code"] for e in combined.json()] == ["FUT-01"]

    no_match = client.get(
        "/api/events/search", params={"name": "nonexistent"}, headers=user_headers
    )
    assert no_match.status_code == 200
    assert no_match.json() == []


def test_search_invalid_ranges_return_422(
    client: TestClient,
    user_headers: dict[str, str],
) -> None:
    bad_price = client.get(
        "/api/events/search",
        params={"price_min": "100", "price_max": "50"},
        headers=user_headers,
    )
    assert bad_price.status_code == 422

    now = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
    bad_dates = client.get(
        "/api/events/search",
        params={
            "date_from": (now + timedelta(days=10)).isoformat(),
            "date_to": (now + timedelta(days=2)).isoformat(),
        },
        headers=user_headers,
    )
    assert bad_dates.status_code == 422
