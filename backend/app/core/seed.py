from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import Base, create_session_factory, get_engine
from app.core.security import hash_password
from app.models.user import User, UserRole


def seed_admin(db: Session, settings: Settings | None = None) -> User:
    """Idempotently ensure the configured admin account exists in the database."""
    cfg = settings or get_settings()
    normalized_email = cfg.admin_email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        return existing

    admin = User(
        name=cfg.admin_name.strip() or "System Admin",
        email=normalized_email,
        password_hash=hash_password(cfg.admin_password),
        role=UserRole.ADMIN,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def main() -> None:
    """CLI entrypoint to initialize tables and seed the admin account."""
    engine = get_engine()
    Base.metadata.create_all(bind=engine)
    session_factory = create_session_factory(engine)
    with session_factory() as db:
        admin = seed_admin(db)
        print(f"Admin ready: {admin.email} (id={admin.id})")


if __name__ == "__main__":
    main()
