from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def test_db_path(tmp_path: Path) -> Path:
    """Provide a fresh temporary SQLite database file path per test."""
    return tmp_path / "test.db"


@pytest.fixture
def client(test_db_path: Path) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to an isolated test environment."""
    with TestClient(app) as test_client:
        yield test_client
