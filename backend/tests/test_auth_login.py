from datetime import UTC, datetime, timedelta

import jwt
from fastapi import APIRouter, Depends
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.deps import get_current_user, require_admin
from app.core.seed import seed_admin
from app.main import app
from app.models.user import User, UserRole


def _register_and_login(client: TestClient, email: str, password: str) -> str:
    client.post(
        "/api/auth/register",
        json={"name": "Test User", "email": email, "password": password},
    )
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_login_valid_returns_jwt_with_sub_role_exp(
    client: TestClient, db_session: Session
) -> None:
    reg = client.post(
        "/api/auth/register",
        json={"name": "Alice", "email": "alice@example.com", "password": "Password123!"},
    )
    assert reg.status_code == 201
    user_id = reg.json()["id"]

    res = client.post(
        "/api/auth/login",
        json={"email": "ALICE@example.com", "password": "Password123!"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    token = body["access_token"]

    settings = get_settings()
    payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    assert payload["sub"] == str(user_id)
    assert payload["role"] == "user"
    assert "exp" in payload


def test_login_wrong_password_or_unknown_email_returns_generic_401(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"name": "Alice", "email": "alice@example.com", "password": "Password123!"},
    )

    bad_pw = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "WrongPassword!"},
    )
    assert bad_pw.status_code == 401

    unknown = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "Password123!"},
    )
    assert unknown.status_code == 401
    assert bad_pw.json()["detail"] == unknown.json()["detail"]


def test_protected_route_token_guards(client: TestClient) -> None:
    missing = client.get("/api/auth/me")
    assert missing.status_code == 401

    bad_header = client.get("/api/auth/me", headers={"Authorization": "Basic abc"})
    assert bad_header.status_code == 401

    invalid_token = client.get("/api/auth/me", headers={"Authorization": "Bearer not.a.jwt"})
    assert invalid_token.status_code == 401

    settings = get_settings()
    expired_token = jwt.encode(
        {
            "sub": "1",
            "role": "user",
            "exp": datetime.now(UTC) - timedelta(minutes=5),
        },
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    expired = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert expired.status_code == 401

    token = _register_and_login(client, "valid@example.com", "Password123!")
    ok = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert ok.status_code == 200
    assert ok.json()["email"] == "valid@example.com"


def test_require_admin_rejects_non_admin_with_403_and_allows_seeded_admin(
    client: TestClient, db_session: Session
) -> None:
    guard_router = APIRouter()

    @guard_router.get("/api/_test/admin-only")
    def _admin_only(admin: User = Depends(require_admin)) -> dict[str, str]:  # noqa: B008
        return {"email": admin.email}

    @guard_router.get("/api/_test/auth-only")
    def _auth_only(user: User = Depends(get_current_user)) -> dict[str, str]:  # noqa: B008
        return {"email": user.email}

    app.include_router(guard_router)

    user_token = _register_and_login(client, "regular@example.com", "Password123!")
    res_user = client.get(
        "/api/_test/admin-only", headers={"Authorization": f"Bearer {user_token}"}
    )
    assert res_user.status_code == 403

    settings = Settings(
        admin_email="seeded-admin@example.com",
        admin_password="AdminSecretPassword123!",
        admin_name="Seeded Admin",
    )
    admin_user = seed_admin(db_session, settings)
    assert admin_user.role == UserRole.ADMIN
    # Idempotent second call does not duplicate
    seed_admin(db_session, settings)
    admins = db_session.scalars(select(User).where(User.email == "seeded-admin@example.com")).all()
    assert len(admins) == 1

    login_res = client.post(
        "/api/auth/login",
        json={"email": "seeded-admin@example.com", "password": "AdminSecretPassword123!"},
    )
    assert login_res.status_code == 200
    admin_token = login_res.json()["access_token"]

    res_admin = client.get(
        "/api/_test/admin-only", headers={"Authorization": f"Bearer {admin_token}"}
    )
    assert res_admin.status_code == 200
    assert res_admin.json()["email"] == "seeded-admin@example.com"
