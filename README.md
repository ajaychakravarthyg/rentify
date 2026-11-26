# Rentify

A local rental marketplace. People list things they're willing to rent out, and
people who need something can post a **"wanted" request** for their area. Nearby
owners and requests are matched by category and distance.

Every account can switch between two modes:

- **Renter**: browse items nearby, post what you need, and see which listed items match your requests.
- **Owner**: see what people nearby are asking for, list your items, and see which wanted posts each listing could fill.

![Renter mode: my requests with a matching item](docs/screenshots/renter-my-requests.png)

| Owner: my listings + matches | Owner: wanted nearby | Phone (owner, dark) |
|---|---|---|
| ![](docs/screenshots/owner-my-listings.png) | ![](docs/screenshots/owner-wanted-nearby.png) | ![](docs/screenshots/mobile-owner.png) |

## Stack

- **frontend/**: React 18 + Vite + TypeScript, Leaflet/OpenStreetMap for the map
- **backend/**: FastAPI + SQLAlchemy + GeoAlchemy2, Alembic migrations, JWT login, photo uploads
- **db**: PostgreSQL 16 + PostGIS (distance search via `ST_DWithin`)

## Run locally

```bash
docker compose up --build
```

- App: http://localhost:5173
- API docs (Swagger): http://localhost:8000/docs

Migrations run automatically when the backend starts (`backend/start.sh`).

### Demo data

```bash
docker compose exec backend python scripts/seed.py
```

Creates 4 users, 6 listings around Bengaluru and 3 wanted posts.
Log in as `priya@demo.rentify` (or arjun / meera / rahul) with password `demo-password`.

### Changing the database schema

```bash
# edit app/models/entities.py, then:
docker compose exec backend alembic revision --autogenerate -m "add bookings"
docker compose exec backend alembic upgrade head
```
Review the generated file in `backend/alembic/versions/` before committing.

## Run backend tests

```bash
docker compose exec backend pytest -q
```

Tests use a separate `rentify_test` database and a temp upload folder, so they never touch your dev data.

## API (so far)

| Method | Path | What |
|---|---|---|
| POST | `/api/auth/register` | Sign up → returns a JWT |
| POST | `/api/auth/login` | Log in → returns a JWT |
| GET | `/api/auth/me` | Current user 🔒 |
| GET | `/api/me/items` | My listings (owner mode) 🔒 |
| GET | `/api/me/requests` | My wanted posts (renter mode) 🔒 |
| POST | `/api/items` | List an item for rent 🔒 |
| GET | `/api/items/{id}` | One item |
| DELETE | `/api/items/{id}` | Delete your item 🔒 |
| POST | `/api/items/{id}/photos` | Upload a photo to your item (JPEG/PNG/WebP, ≤ 5 MB, ≤ 8 per item) 🔒 |
| GET | `/api/items?lat=&lng=&radius_km=&category=&q=` | Items near a point |
| GET | `/api/items/{id}/matching-requests` | Wanted posts this item could fill |
| POST | `/api/requests` | Post a "wanted" request 🔒 |
| GET | `/api/requests?lat=&lng=&radius_km=&category=` | Wanted posts near a point |
| DELETE | `/api/requests/{id}` | Remove your wanted post 🔒 |
| GET | `/api/requests/{id}/matching-items` | Items that match a wanted post |

🔒 = needs `Authorization: Bearer <token>`.

## Configuration (env vars)

| Var | Default | Notes |
|---|---|---|
| `DATABASE_URL` | local postgres | |
| `JWT_SECRET` | `dev-only-change-me` | **Must** be set to a long random value outside dev |
| `UPLOAD_DIR` | `uploads` | Photos on local disk; move to S3/R2 for production |

## Roadmap

- [x] Listings + wanted requests with location search and matching
- [x] Email + password login (JWT)
- [x] Photo uploads (local disk)
- [x] Alembic migrations
- [x] Renter / Owner mode switch for every account
- [ ] Phone OTP / Google login
- [ ] Move photos to S3 / R2 + CDN, resize/thumbnail on upload
- [ ] Chat between renter and owner
- [ ] Booking flow: request → accept → pickup → return
- [ ] Notifications when a new item matches your wanted post (background worker + Redis)
- [ ] Payments + deposit hold, reviews, KYC
