from fastapi import FastAPI

app = FastAPI(
    title="Event Ticket Booking API",
    description="REST API for browsing upcoming events, booking tickets, and managing events.",
    version="0.1.0",
)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Return service health status."""
    return {"status": "ok"}
