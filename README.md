# StagePass — Event Ticket Booking System

A full-stack Event Ticket Booking System built with **FastAPI**, **SQLite** (SQLAlchemy 2.x), **React (Vite)**, and **Tailwind CSS**, developed strictly following **Red-Green-Refactor TDD** with separate commits per phase.

---

## Overview & Roles

- **User**: Register, sign in, browse and filter upcoming events, book tickets with atomic seat guarantees, view personal bookings, and cancel upcoming confirmed bookings.
- **Admin**: All user capabilities, plus creating, updating, and deleting events and adding seat capacity.

### Design Decisions & Assumptions

- **Timestamps**: All datetimes are stored and compared in **UTC** (enforced by a custom `UTCDateTime` SQLAlchemy `TypeDecorator` in SQLite). The React frontend formats timestamps in the user's local timezone.
- **Registration & Admin Provisioning**: `POST /api/auth/register` always assigns the `user` role (ignoring any client-supplied role). Admin accounts are provisioned idempotently via `python -m app.core.seed` using `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME`.
- **Auth Protection**: Every endpoint except `/health`, `/api/auth/register`, and `/api/auth/login` requires a valid HS256 Bearer JWT.
- **Database**: Production/dev uses file-backed SQLite (`app.db`) with `PRAGMA foreign_keys=ON` and `PRAGMA busy_timeout=5000`. Automated tests use an isolated temporary SQLite file (`tmp_path / "test.db"`) per test rather than `:memory:`.
- **Event Deletion Guard**: Deleting an event with any `confirmed` booking is rejected with `409 Conflict` to preserve active reservations.
- **Concurrency Safety**: Ticket booking uses an atomic conditional `UPDATE events SET seats_available = seats_available - :n WHERE id = :id AND seats_available >= :n` inside a single transaction so simultaneous bookings cannot oversell.

---

## Monorepo Layout

```text
event-ticket-booking/
├── backend/
│   ├── app/
│   │   ├── core/        # config, clock, db, deps, security, seed
│   │   ├── models/      # SQLAlchemy ORM models (User, Event, Booking)
│   │   ├── routers/     # FastAPI HTTP routers (auth, events, bookings)
│   │   ├── schemas/     # Pydantic v2 request/response schemas
│   │   ├── services/    # Business rules & atomic transactions
│   │   └── main.py
│   ├── tests/           # Pytest suite (isolated temp SQLite file per test)
│   ├── pyproject.toml   # Ruff lint & format configuration
│   ├── pytest.ini
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/         # Fetch client & endpoint helpers
│   │   ├── components/  # EventCard, BookingModal, EventFormModal, AddSeatsModal, etc.
│   │   ├── context/     # AuthContext, ToastContext
│   │   ├── hooks/       # useDebounce
│   │   ├── pages/       # Login, Register, Events, My Bookings, Admin
│   │   └── test/        # Vitest + RTL + MSW setup
│   ├── tailwind.config.js
│   └── vite.config.js
├── prompts/             # Unedited AI session exports
├── screenshots/         # Application UI screenshots
└── README.md
```

---

## Getting Started

### Prerequisites

- Python 3.11+ (with `uv` or `pip`)
- Node.js 20+ or Bun 1.x

### 1. Backend Setup

```bash
cd backend
source .venv/bin/activate   # or: python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Seed the default admin account (uses ADMIN_EMAIL / ADMIN_PASSWORD or defaults)
python -m app.core.seed

# Start FastAPI server
uvicorn app.main:app --reload --port 8000
```

Interactive Swagger docs are available at `http://127.0.0.1:8000/docs`.

#### Backend Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./app.db` | SQLAlchemy SQLite connection string |
| `JWT_SECRET` | `change-me-in-production-use-32-plus-bytes` | HS256 signing secret |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | JWT expiration window |
| `ADMIN_EMAIL` | `admin@example.com` | Seeded admin email |
| `ADMIN_PASSWORD` | `AdminPass123!` | Seeded admin password |
| `ADMIN_NAME` | `System Admin` | Seeded admin display name |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed origins |

### 2. Frontend Setup

```bash
cd frontend
bun install   # or: npm install
bun run dev   # or: npm run dev
```

The Vite dev server runs at `http://127.0.0.1:5173` and proxies `/api` and `/health` requests to `http://127.0.0.1:8000`.

---

## Deployment Guide

You can deploy the backend on **Render** or **Railway** and the frontend SPA on **Vercel** or **Netlify**.

### 1. Deploy the Backend (Render / Railway)

1. Create a new **Web Service** pointing to your repository with **Root Directory** set to `backend`.
2. Set the **Build Command**:
   ```bash
   pip install -r requirements.txt
   ```
3. Set the **Start Command** (seeds the admin idempotently on boot, then launches Uvicorn):
   ```bash
   python -m app.core.seed && uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```
4. Configure **Environment Variables**:
   - `JWT_SECRET`: A strong random 32+ character secret (e.g. `openssl rand -hex 32`).
   - `ADMIN_EMAIL`: Admin login email to seed on startup.
   - `ADMIN_PASSWORD`: Strong admin password.
   - `ADMIN_NAME`: Display name for the seeded admin (optional, defaults to `System Admin`).
   - `CORS_ORIGINS`: Your deployed frontend URL, e.g. `https://stagepass.vercel.app` (comma-separated if multiple, no trailing slash).
   - `DATABASE_URL`: Point to a mounted persistent disk so SQLite data survives redeploys, e.g. `sqlite:////var/data/app.db` (mount a persistent disk at `/var/data` on Render or a volume on Railway).
5. Set **Health Check Path** to `/health` (returns `200` `{"status": "ok"}`).

### 2. Deploy the Frontend (Vercel / Netlify)

1. Import the repository into **Vercel** or **Netlify** with **Root Directory** set to `frontend`.
2. Configure build settings:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build` (or `bun run build`)
   - **Output Directory**: `dist`
3. Add the **Environment Variable**:
   - `VITE_API_URL`: Your deployed backend base URL, e.g. `https://stagepass-api.onrender.com` (no trailing slash).
4. Configure **SPA fallback rewrites** so direct visits or refreshes on `/login`, `/bookings`, or `/admin` serve `index.html`:
   - **Vercel** (`frontend/vercel.json`):
     ```json
     {
       "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
     }
     ```
   - **Netlify** (`frontend/public/_redirects`):
     ```text
     /*  /index.html  200
     ```
5. Redeploy the frontend if you change `VITE_API_URL` (Vite bakes `VITE_*` variables at build time).

### 3. Post-Deploy Verification

1. Confirm `GET https://<your-backend-url>/health` returns `{"status":"ok"}`.
2. Update `CORS_ORIGINS` on the backend service to match your exact frontend origin (`https://<your-frontend-url>`), then restart/redeploy the backend.
3. Open the frontend URL, sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, and verify creating an event on `/admin` and booking tickets on `/`.

---

## API Summary

| Method & Path | Access | Purpose |
|---|---|---|
| `GET /health` | Public | Service health check |
| `POST /api/auth/register` | Public | Register a new `user` (bcrypt password, returns user without password) |
| `POST /api/auth/login` | Public | Authenticate and return `{ access_token, token_type }` |
| `GET /api/auth/me` | Auth | Get current authenticated user profile |
| `POST /api/events` | Admin | Create an event (`409` on duplicate `event_code`) |
| `GET /api/events` | Auth | List upcoming events (`date_time > now`) sorted ascending |
| `GET /api/events/search` | Auth | Filter by `name`, `venue`, `category`, `date_from`, `date_to`, `price_min`, `price_max` |
| `PUT /api/events/{id}` | Admin | Update event details (`seats_available >= 0`) |
| `DELETE /api/events/{id}` | Admin | Delete event (`409` if confirmed bookings exist) |
| `POST /api/events/{id}/book` | Auth | Book `{ tickets }` atomically with price snapshot |
| `POST /api/events/{id}/add-seats` | Admin | Atomically add `{ seats }` (`>= 1`) |
| `GET /api/bookings/me` | Auth | List current user's bookings with event info |
| `POST /api/bookings/{id}/cancel` | Owner | Cancel confirmed booking before event start and restore seats |

---

## Test & Coverage Reports

### Backend (`pytest` + `pytest-cov` + `ruff`)

```text
All checks passed!
37 files already formatted
============================= test session starts ==============================
platform linux -- Python 3.11.15, pytest-9.2.0, pluggy-1.7.0
rootdir: /home/nilesh/Desktop/incubyte assessment/event-ticket-booking/backend
configfile: pytest.ini
testpaths: tests
plugins: cov-7.1.0, anyio-4.16.0
collecting ... 
collected 32 items                                                             

tests/test_add_seats.py .                                                [  3%]
tests/test_auth_login.py ....                                            [ 15%]
tests/test_auth_register.py ....                                         [ 28%]
tests/test_bookings.py ...                                               [ 37%]
tests/test_edge_cases.py .....                                           [ 53%]
tests/test_events_admin.py ....                                          [ 65%]
tests/test_events_list_search.py ...                                     [ 75%]
tests/test_health.py .                                                   [ 78%]
tests/test_models.py .....                                               [ 93%]
tests/test_my_bookings_cancel.py ..                                      [100%]

================================ tests coverage ================================
_______________ coverage: platform linux, python 3.11.15-final-0 _______________

Name                              Stmts   Miss  Cover   Missing
---------------------------------------------------------------
app/core/clock.py                     9      0   100%
app/core/config.py                   18      0   100%
app/core/db.py                       41      5    88%   65-70
app/core/deps.py                     29      0   100%
app/core/security.py                 20      0   100%
app/core/seed.py                     26      1    96%   41
app/main.py                          23      1    96%   19
app/models/booking.py                22      0   100%
app/models/event.py                  25      0   100%
app/models/user.py                   18      0   100%
app/routers/auth.py                  21      0   100%
app/routers/bookings.py              18      0   100%
app/routers/events.py                37      0   100%
app/schemas/auth.py                  28      0   100%
app/schemas/booking.py               18      0   100%
app/schemas/event.py                 39      0   100%
app/services/auth_service.py         30      3    90%   34-36
app/services/booking_service.py      51      2    96%   116-117
app/services/event_service.py        86      6    93%   99-101, 127-129
---------------------------------------------------------------
TOTAL                               563     18    97%
======================== 32 passed, 1 warning in 26.59s ========================
```

### Frontend (`vitest` + React Testing Library + MSW)

```text
 ✓ src/App.test.jsx (1 test) 347ms
 ✓ src/context/AuthContext.test.jsx (1 test) 477ms
 ✓ src/pages/BookingsPage.test.jsx (1 test) 878ms
 ✓ src/components/BookingModal.test.jsx (2 tests) 1502ms
 ✓ src/pages/AuthPages.test.jsx (4 tests) 1918ms
 ✓ src/pages/EventsPage.test.jsx (1 test) 1882ms
 ✓ src/pages/AdminPage.test.jsx (2 tests) 3061ms

 Test Files  7 passed (7)
      Tests  12 passed (12)

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |   94.65 |    81.21 |   89.01 |   94.65 |                   
-------------------|---------|----------|---------|---------|-------------------
```

---

## Screenshots

Live UI screenshots belong in `screenshots/` (e.g. `login.png`, `events-dashboard.png`, `booking-modal.png`, `my-bookings.png`, `admin-dashboard.png`). Note: automated browser capture via Chrome DevTools MCP was skipped because Chrome remote debugging (`chrome://inspect/#remote-debugging`) was not active in the environment.

---

## My AI Usage

### Tools Used
- **Antigravity AI coding assistant**: Used across backend and frontend phases following the Red-Green-Refactor TDD cadence specified in the SRS.

### How AI Was Used
1. **TDD Phase Execution**: For each phase (0–17), failing tests (`test:` commits) were authored and verified red before implementing the corresponding routers, services, schemas, or React components (`feat:` commits).
2. **Backend Architecture & Edge Cases**:
   - Implemented an injectable `get_now` clock dependency so time-dependent rules (past event booking `400`, post-start cancellation `400`, upcoming event sorting) are deterministic in tests.
   - Designed a `UTCDateTime` SQLAlchemy `TypeDecorator` plus `PRAGMA foreign_keys=ON` and `PRAGMA busy_timeout=5000` so SQLite enforces foreign keys, preserves UTC timezone awareness, and handles concurrent ticket bookings cleanly.
   - Added a `ThreadPoolExecutor` concurrency test verifying that the conditional `UPDATE ... WHERE seats_available >= :n` prevents overselling when two requests race on remaining seats.
3. **Frontend & MSW Integration**:
   - Built React Router v6 route guards (`ProtectedRoute`, `AdminRoute`), fetch API client with automatic `401` logout, debounced `/api/events/search` filters, accessible modals (`BookingModal`, `EventFormModal`, `AddSeatsModal`, `ConfirmDialog`), and MSW-backed behavioral tests.
4. **Bugs Caught & Corrected During Verification**:
   - **Infinite re-render loop in `ToastContext`**: When `EventsPage` was rendered in route tests without `ToastProvider`, `useToast()` returned a fresh `{ addToast: () => {} }` object every render, invalidating `useCallback` dependencies and hanging tests. Extracting a module-level `NOOP_TOAST` constant resolved the loop immediately.
   - **Duplicate error text in `BookingModal` tests**: Both the modal's `role="alert"` banner and the error toast rendered server error messages simultaneously; assertions were updated to target `getByRole('alert')` specifically.
   - **Ruff lint & FastAPI `B008` rule**: Replaced default `Depends(...)` parameters with `Annotated[..., Depends(...)]` and centralized duplicated UTC normalization into `app/core/clock.py`.

### Reflection
Pairing strict Red-Green-Refactor commits with isolated SQLite file tests and MSW behavioral tests forced clean separation between HTTP routing, business logic, and UI state. The automated test suites caught subtle issues (like unstable hook fallback objects, SQLite naive datetime stripping, and strict integer vs boolean validation in Pydantic) far earlier than manual testing would have.
