# Rentify

A local rental marketplace. People list things they're willing to rent out, and
people who need something can post a **"wanted" request** for their area. Nearby
owners and requests are matched by category and distance.

## Stack

- **frontend/**: React 18 + Vite + TypeScript, Leaflet/OpenStreetMap for the map
- **backend/**: FastAPI + SQLAlchemy + GeoAlchemy2
- **db**: PostgreSQL 16 + PostGIS (distance search via `ST_DWithin`)

## Run locally

```bash
docker compose up --build
```

- App: http://localhost:5173
- API docs (Swagger): http://localhost:8000/docs

## Run backend tests

```bash
docker compose up -d db
cd backend && python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt && pytest -q
```

## API (so far)

| Method | Path | What |
|---|---|---|
| POST | `/api/users` | Create a user (temporary, until real auth) |
| POST | `/api/items` | List an item for rent |
| GET | `/api/items?lat=&lng=&radius_km=&category=&q=` | Items near a point |
| GET | `/api/items/{id}/matching-requests` | Wanted posts this item could fill |
| POST | `/api/requests` | Post a "wanted" request |
| GET | `/api/requests?lat=&lng=&radius_km=&category=` | Wanted posts near a point |
| GET | `/api/requests/{id}/matching-items` | Items that match a wanted post |

## Roadmap

- [x] Listings + wanted requests with location search and matching
- [ ] Auth (phone OTP / Google), replacing the throwaway-user flow
- [ ] Photo uploads (S3 / R2)
- [ ] Alembic migrations (currently `create_all` on startup)
- [ ] Chat between renter and owner
- [ ] Booking flow: request → accept → pickup → return
- [ ] Notifications when a new item matches your wanted post (background worker + Redis)
- [ ] Payments + deposit hold, reviews, KYC
