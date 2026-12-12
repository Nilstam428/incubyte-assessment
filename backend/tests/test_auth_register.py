import bcrypt
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user import User, UserRole


def test_register_success_returns_user_without_password(
    client: TestClient, db_session: Session
) -> None:
    payload = {
        "name": "Alice Johnson",
        "email": "Alice@Example.com",
        "password": "StrongPassword123",
    }
    response = client.post("/api/auth/register", json=payload)

    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "Alice Johnson"
    assert data["email"] == "alice@example.com"
    assert data["role"] == "user"
    assert "id" in data
    assert "created_at" in data
    assert "password" not in data
    assert "password_hash" not in data

    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    assert user is not None
    assert user.role == UserRole.USER
    assert user.password_hash != "StrongPassword123"
    assert bcrypt.checkpw(b"StrongPassword123", user.password_hash.encode("utf-8"))


def test_register_always_assigns_user_role_even_if_admin_requested(client: TestClient) -> None:
    response = client.post(
        "/api/auth/register",
        json={
            "name": "Sneaky User",
            "email": "sneaky@example.com",
            "password": "Password123!",
            "role": "admin",
        },
    )
    assert response.status_code == 201
    assert response.json()["role"] == "user"


def test_register_duplicate_email_returns_409(client: TestClient) -> None:
    payload = {
        "name": "Alice",
        "email": "dup@example.com",
        "password": "Password123!",
    }
    first = client.post("/api/auth/register", json=payload)
    assert first.status_code == 201

    second = client.post(
        "/api/auth/register",
        json={
            "name": "Alice Two",
            "email": "DUP@example.com",
            "password": "OtherPassword123!",
        },
    )
    assert second.status_code == 409
    assert "detail" in second.json()


def test_register_invalid_email_short_password_and_empty_name_return_422(
    client: TestClient,
) -> None:
    bad_email = client.post(
        "/api/auth/register",
        json={"name": "Alice", "email": "not-an-email", "password": "Password123!"},
    )
    assert bad_email.status_code == 422

    short_pw = client.post(
        "/api/auth/register",
        json={"name": "Alice", "email": "alice@example.com", "password": "short"},
    )
    assert short_pw.status_code == 422

    empty_name = client.post(
        "/api/auth/register",
        json={"name": "   ", "email": "alice@example.com", "password": "Password123!"},
    )
    assert empty_name.status_code == 422
