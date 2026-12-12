from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError

from app.core.config import Settings
from app.core.db import Base, create_db_engine, create_session_factory
from app.models.booking import Booking, BookingStatus
from app.models.event import Event, EventCategory
from app.models.user import User, UserRole


def test_tables_created_in_sqlite_file(test_db_path: Path) -> None:
    engine = create_db_engine(f"sqlite:///{test_db_path}")
    Base.metadata.create_all(bind=engine)

    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    assert {"users", "events", "bookings"}.issubset(tables)
    engine.dispose()


def test_user_email_must_be_unique(test_db_path: Path) -> None:
    engine = create_db_engine(f"sqlite:///{test_db_path}")
    Base.metadata.create_all(bind=engine)
    SessionLocal = create_session_factory(engine)

    with SessionLocal() as db:
        db.add(
            User(name="Alice", email="alice@example.com", password_hash="h1", role=UserRole.USER)
        )
        db.commit()

        db.add(
            User(name="Alice 2", email="alice@example.com", password_hash="h2", role=UserRole.USER)
        )
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    engine.dispose()


def test_event_code_must_be_unique(test_db_path: Path) -> None:
    engine = create_db_engine(f"sqlite:///{test_db_path}")
    Base.metadata.create_all(bind=engine)
    SessionLocal = create_session_factory(engine)
    future = datetime.now(UTC) + timedelta(days=5)

    with SessionLocal() as db:
        db.add(
            Event(
                event_code="CONF-01",
                name="PyConf",
                venue="Hall A",
                category=EventCategory.CONFERENCE,
                date_time=future,
                ticket_price=Decimal("49.99"),
                seats_available=100,
            )
        )
        db.commit()

        db.add(
            Event(
                event_code="CONF-01",
                name="Other Conf",
                venue="Hall B",
                category=EventCategory.CONFERENCE,
                date_time=future,
                ticket_price=Decimal("20.00"),
                seats_available=50,
            )
        )
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    engine.dispose()


def test_event_and_booking_check_and_fk_constraints(test_db_path: Path) -> None:
    engine = create_db_engine(f"sqlite:///{test_db_path}")
    Base.metadata.create_all(bind=engine)
    SessionLocal = create_session_factory(engine)
    future = datetime.now(UTC) + timedelta(days=3)

    with SessionLocal() as db:
        bad_event = Event(
            event_code="BAD-SEATS",
            name="Bad Event",
            venue="Hall",
            category=EventCategory.CONCERT,
            date_time=future,
            ticket_price=Decimal("10.00"),
            seats_available=-1,
        )
        db.add(bad_event)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        user = User(name="Bob", email="bob@example.com", password_hash="h", role=UserRole.USER)
        event = Event(
            event_code="GOOD-01",
            name="Rock Live",
            venue="Arena",
            category=EventCategory.CONCERT,
            date_time=future,
            ticket_price=Decimal("25.50"),
            seats_available=10,
        )
        db.add_all([user, event])
        db.commit()
        db.refresh(user)
        db.refresh(event)

        assert event.date_time.tzinfo == UTC

        bad_booking = Booking(
            user_id=user.id,
            event_id=event.id,
            tickets=0,
            total_price=Decimal("0.00"),
            status=BookingStatus.CONFIRMED,
        )
        db.add(bad_booking)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        orphan_booking = Booking(
            user_id=9999,
            event_id=event.id,
            tickets=1,
            total_price=Decimal("25.50"),
            status=BookingStatus.CONFIRMED,
        )
        db.add(orphan_booking)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    engine.dispose()


def test_settings_reads_env_overrides(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./custom.db")
    monkeypatch.setenv("JWT_SECRET", "super-secret-key")
    monkeypatch.setenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30")
    monkeypatch.setenv("ADMIN_EMAIL", "boss@example.com")

    settings = Settings()
    assert settings.database_url == "sqlite:///./custom.db"
    assert settings.jwt_secret == "super-secret-key"
    assert settings.access_token_expire_minutes == 30
    assert settings.admin_email == "boss@example.com"
