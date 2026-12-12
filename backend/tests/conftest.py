from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session

import app.models  # noqa: F401
from app.core.config import Settings
from app.core.db import Base, create_db_engine, create_session_factory, get_db
from app.core.seed import seed_admin
from app.main import app


@pytest.fixture
def test_db_path(tmp_path: Path) -> Path:
    """Provide a fresh temporary SQLite database file path per test."""
    return tmp_path / "test.db"


@pytest.fixture
def db_engine(test_db_path: Path) -> Generator[Engine, None, None]:
    """Create an isolated temporary SQLite file database engine with all tables."""
    engine = create_db_engine(f"sqlite:///{test_db_path}")
    Base.metadata.create_all(bind=engine)
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture
def db_session(db_engine: Engine) -> Generator[Session, None, None]:
    """Provide a database session bound to the isolated test SQLite file."""
    session_factory = create_session_factory(db_engine)
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db_engine: Engine) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated temporary SQLite file."""
    session_factory = create_session_factory(db_engine)

    def _override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.state.testing = True
    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
        app.state.testing = False


@pytest.fixture
def user_headers(client: TestClient) -> dict[str, str]:
    """Register and authenticate a standard user, returning Bearer auth headers."""
    client.post(
        "/api/auth/register",
        json={"name": "Regular User", "email": "user@example.com", "password": "Password123!"},
    )
    res = client.post(
        "/api/auth/login",
        json={"email": "user@example.com", "password": "Password123!"},
    )
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def admin_headers(client: TestClient, db_session: Session) -> dict[str, str]:
    """Seed and authenticate an admin user, returning Bearer auth headers."""
    settings = Settings()
    seed_admin(db_session, settings)
    res = client.post(
        "/api/auth/login",
        json={"email": settings.admin_email, "password": settings.admin_password},
    )
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
