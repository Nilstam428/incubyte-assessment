from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient

from app.core.clock import ensure_utc
from app.core.config import Settings, get_settings
from app.core.seed import main as seed_main


def test_openapi_docs_and_schema_complete(client: TestClient) -> None:
    docs = client.get("/docs")
    assert docs.status_code == 200

    schema = client.get("/openapi.json")
    assert schema.status_code == 200
    paths = schema.json()["paths"]
    expected = {
        "/health",
        "/api/auth/register",
        "/api/auth/login",
        "/api/auth/me",
        "/api/events",
        "/api/events/search",
        "/api/events/{event_id}",
        "/api/events/{event_id}/book",
        "/api/events/{event_id}/add-seats",
        "/api/bookings/me",
        "/api/bookings/{booking_id}/cancel",
    }
    assert expected.issubset(set(paths.keys()))


def test_ensure_utc_normalizes_naive_and_offset_datetimes() -> None:
    naive = datetime(2026, 12, 20, 10, 0)
    assert ensure_utc(naive) == datetime(2026, 12, 20, 10, 0, tzinfo=UTC)

    ist = timezone(timedelta(hours=5, minutes=30))
    aware_ist = datetime(2026, 12, 20, 15, 30, tzinfo=ist)
    assert ensure_utc(aware_ist) == datetime(2026, 12, 20, 10, 0, tzinfo=UTC)


def test_cors_origin_list_parses_comma_separated_origins() -> None:
    settings = Settings(cors_origins="http://localhost:5173, https://example.com ")
    assert settings.cors_origin_list == ["http://localhost:5173", "https://example.com"]


def test_token_missing_sub_or_unknown_user_returns_401(client: TestClient) -> None:
    settings = get_settings()
    no_sub = jwt.encode(
        {"role": "user", "exp": datetime.now(UTC) + timedelta(minutes=10)},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    no_sub_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {no_sub}"})
    assert no_sub_res.status_code == 401

    ghost_user = jwt.encode(
        {"sub": "999999", "role": "user", "exp": datetime.now(UTC) + timedelta(minutes=10)},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {ghost_user}"})
    assert res.status_code == 401


def test_seed_cli_main_creates_admin(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    db_file = tmp_path / "seed_test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file}")
    monkeypatch.setenv("ADMIN_EMAIL", "cli-admin@example.com")
    monkeypatch.setenv("ADMIN_PASSWORD", "CliAdminPass123!")
    get_settings.cache_clear()
    try:
        seed_main()
        captured = capsys.readouterr()
        assert "cli-admin@example.com" in captured.out
    finally:
        get_settings.cache_clear()
