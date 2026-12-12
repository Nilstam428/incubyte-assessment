from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401
from app.core.config import get_settings
from app.core.db import Base, get_engine
from app.routers.auth import router as auth_router
from app.routers.bookings import router as bookings_router
from app.routers.events import router as events_router


@asynccontextmanager
async def lifespan(fastapi_app: FastAPI) -> AsyncIterator[None]:
    """Ensure database tables exist on application startup unless running in test mode."""
    if not getattr(fastapi_app.state, "testing", False):
        Base.metadata.create_all(bind=get_engine())
    yield


app = FastAPI(
    title="Event Ticket Booking API",
    description="REST API for browsing upcoming events, booking tickets, and managing events.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(events_router)
app.include_router(bookings_router)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Return service health status."""
    return {"status": "ok"}
