# Rentify

[![CI/CD & DevSecOps](https://github.com/ajaychakravarthyg/rentify/actions/workflows/ci.yml/badge.svg)](https://github.com/ajaychakravarthyg/rentify/actions/workflows/ci.yml)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React%2018-61DAFB?logo=react&logoColor=black)
![PostGIS](https://img.shields.io/badge/PostgreSQL%2016%20%2B%20PostGIS-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker%20Compose-2496ED?logo=docker&logoColor=white)
![Trivy](https://img.shields.io/badge/Trivy%20%2B%20SBOM%20%2B%20SLSA-1904DA?logo=aquasecurity&logoColor=white)

A local rental marketplace. People list things they're willing to rent out, and
people who need something can post a **"wanted" request** for their area. Nearby
owners and requests are matched by category and distance.

## How it works

1. **Log in / sign up with your phone**: number → 6-digit OTP → (new numbers only) name + email. Email + password still works as a fallback.
2. **Where are you?**: "Use my current location" (city detected offline from a built-in list of Indian
   cities, nothing sent anywhere), type city + area, or skip
3. **Choose a role**: Borrower or Lender. You can switch any time from the top bar or your profile.
4. **Browse freely**: Home, Map, item and request pages need no verification
5. **Verify only when you transact**: posting an item or request (and, later, booking) asks for your details →
   ID document (Aadhaar / PAN / driving licence / passport + photo + selfie) → admin review, then returns you
   to what you were doing. Set `KYC_AUTO_APPROVE=true` when testing alone.

| Login | OTP | KYC |
|---|---|---|
| ![](docs/screenshots/login.png) | ![](docs/screenshots/otp.png) | ![](docs/screenshots/06-kyc.png) |

| Home (Borrower) | Map: spotlight tour | Map (owner): hover a wanted post |
|---|---|---|
| ![](docs/screenshots/10-home-renter.png) | ![](docs/screenshots/12-map-hover.png) | ![](docs/screenshots/13-map-owner-hover.png) |

| Choose a role | Phone login | Phone home |
|---|---|---|
| ![](docs/screenshots/09-role.png) | ![](docs/screenshots/mobile-login.png) | ![](docs/screenshots/mobile-home.png) |

![Admin KYC queue](docs/screenshots/08-admin-queue.png)

### Phone OTP

- Codes are 6 digits, stored only as an HMAC, valid 5 minutes, single use.
- 5 wrong tries locks the code; 30 s between resends; at most 5 codes per number per hour.
- A new number gets a 15-minute *sign-up token* (not a login token) to finish name + email.
- **No SMS provider yet.** With `OTP_DEV_MODE=true` (the docker-compose default) the code is shown on
  screen and in the backend log. Wire a provider into `backend/app/services/otp.py::send_sms`
  (MSG91, Twilio, Gupshup…) and set `OTP_DEV_MODE=false` before going live.

### KYC and privacy

- Only the **last 4 digits** of the ID number are stored. The full number is validated and discarded.
- Document photos and selfies go to `KYC_DIR`, which is **not** served by the web server. Only admins
  can fetch them, through `/api/admin/kyc/{id}/file/...`.
- Format checks only. Real verification needs a provider (DigiLocker, Signzy, HyperVerge, …).
- Posting items or requests requires a completed profile **and** verified KYC; the API answers
  `403 {"code": "verification_required", "verification_step": ...}` so the app can send users to `/verify`.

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

Creates verified demo users, 6 listings around Bengaluru and 3 wanted posts. Log in by **phone** (OTP shown on screen in dev) or by email with password `demo-password`.

| Account | What it shows |
|---|---|
| `priya@demo.rentify` · 98765 00001, `arjun@demo.rentify` · 98765 00002 | Owners with listings |
| `rahul@demo.rentify` · 98765 00004, `meera@demo.rentify` · 98765 00003 | Renters with wanted posts |
| `kiran@demo.rentify` · 98765 00005 | KYC pending (approve it as admin) |
| `admin@demo.rentify` · 98765 00000 | Admin: Profile → KYC review queue |

Make an existing account an admin: `docker compose exec backend python scripts/make_admin.py you@example.com`

### Changing the database schema

```bash
# edit app/models/entities.py, then:
docker compose exec backend alembic revision --autogenerate -m "add bookings"
docker compose exec backend alembic upgrade head
```
Review the generated file in `backend/alembic/versions/` before committing.

## Security & privacy

| Risk | What we do |
|---|---|
| Listings reveal home addresses | Every item/request has a private exact point and a **public point shifted 150–400 m** (random, fixed at creation). All search, distances, matching and the map use only the public point, so the exact spot can't be found by searching around it. Owners see their own exact location. |
| Photo metadata (GPS) | Every upload is decoded and **re-encoded with Pillow**: EXIF/GPS stripped, fake/polyglot files rejected, >40 MP refused, resized to ≤2048 px. |
| Brute force / SMS pumping | Per-IP rate limits on login, register, OTP request/verify/sign-up, uploads and search (`app/services/ratelimit.py`, in-memory: use Redis or the gateway with >1 replica), on top of per-number OTP limits. |
| Session theft | Browser sessions use an **httpOnly, SameSite=Lax cookie** (JavaScript never sees the token). Cookie-authenticated writes also need an `X-Rentify-CSRF` header. **Logout revokes every existing token** (per-user `token_version`). Bearer tokens still work for API/mobile clients. |
| Money rounding | Prices and deposits are stored as **integer paise**; the API accepts and returns whole rupees (decimals are rejected). |
| Running prod with dev settings | `ENVIRONMENT=production` **refuses to start** with a default/short `JWT_SECRET`, `OTP_DEV_MODE`, `KYC_AUTO_APPROVE`, disabled rate limits or localhost CORS. API docs are hidden in production. |
| KYC data | Only last 4 digits of ID numbers; images private (admin-only); admins can't approve their own KYC; orphaned files cleaned up on failure. |
| Dependencies | `pip-audit` and `npm audit` run in CI. |

## Production deployment

```bash
cp .env.example .env     # set POSTGRES_PASSWORD, JWT_SECRET, CORS_ORIGINS, VITE_TILE_URL
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

- nginx serves the built frontend with security headers (CSP, frame/referrer/permissions policies) and proxies `/api` + `/uploads`
- migrations run once in a `migrate` service before the backend starts; the backend runs as a non-root user
- Postgres has no published port; put a TLS proxy/load balancer in front of `HTTP_PORT` and enable HSTS in `frontend/nginx.conf`
- **Still to do before real users:** SMS provider for OTP, S3/R2 for photos, a map tile provider, Postgres + volume backups (the `kyc` volume holds ID documents: encrypt and restrict it), monitoring

## Run backend tests

```bash
docker compose exec backend pytest -q
```

Tests use a separate `rentify_test` database and a temp upload folder, so they never touch your dev data.
Lint: `docker compose exec backend ruff check .`

## Browser (end-to-end) tests

```bash
docker compose exec backend python scripts/seed.py
docker run --rm --network host -v "$PWD/e2e:/e2e" mcr.microsoft.com/playwright/python:v1.49.1-noble \
  sh -c "pip install -q pytest==8.3.4 playwright==1.49.1 && cd /e2e && pytest -q"
```

CI runs backend (ruff, pytest, pip-audit), frontend (lint, build, npm audit), these browser tests, and a production image build on every push.

## API (so far)

| Method | Path | What |
|---|---|---|
| POST | `/api/auth/otp/request` | Send an OTP to `{phone}` |
| POST | `/api/auth/otp/verify` | `{phone, code}` → login token, or `is_new` + `signup_token` |
| POST | `/api/auth/otp/signup` | `{signup_token, name, email}` → creates the account |
| POST | `/api/auth/register` | Sign up with email + password → returns a JWT |
| POST | `/api/auth/logout` | End the session and revoke all tokens 🔒 |
| POST | `/api/auth/login` | Log in → returns a JWT |
| GET | `/api/auth/me` | Current user + `onboarding_step` (mode → done) and `verification_step` (profile → kyc → kyc_pending → verified) 🔒 |
| PUT | `/api/me/profile` | Save profile 🔒 |
| POST | `/api/me/avatar` | Upload profile photo 🔒 |
| POST | `/api/me/kyc` | Submit KYC (multipart: doc_type, doc_number, name_on_doc, dob, doc_front, selfie) 🔒 |
| GET | `/api/me/kyc` | My latest KYC status 🔒 |
| PUT | `/api/me/location` | Save city/area (+ optional coordinates) 🔒 |
| PUT | `/api/me/mode` | Choose / switch role 🔒 |
| GET | `/api/admin/kyc?status=pending` | KYC queue 🛡️ |
| GET | `/api/admin/kyc/{id}/file/{doc_front\|selfie}` | Private KYC image 🛡️ |
| POST | `/api/admin/kyc/{id}/approve` · `/reject` | Review 🛡️ |
| GET | `/api/me/items` | My listings (owner mode) 🔒 |
| GET | `/api/me/requests` | My wanted posts (renter mode) 🔒 |
| POST | `/api/items` | List an item for rent 🔒 |
| GET | `/api/items/{id}` | One item (with owner name, avatar, area, member since) |
| GET | `/api/items/{id}/blocks` | Unavailable date ranges |
| POST | `/api/items/{id}/blocks` | Block dates `{start_date, end_date}` (owner) 🔒 |
| DELETE | `/api/items/{id}/blocks/{block_id}` | Unblock (owner) 🔒 |
| GET | `/api/requests/{id}` | One wanted post |
| DELETE | `/api/items/{id}` | Delete your item 🔒 |
| POST | `/api/items/{id}/photos` | Upload a photo to your item (JPEG/PNG/WebP, ≤ 5 MB, ≤ 8 per item) 🔒 |
| GET | `/api/items?lat=&lng=&radius_km=&category=&q=&available_from=&available_to=` | Items near a point (optionally free on those dates) |
| GET | `/api/items/{id}/matching-requests` | Wanted posts this item could fill |
| POST | `/api/requests` | Post a "wanted" request 🔒 |
| GET | `/api/requests?lat=&lng=&radius_km=&category=` | Wanted posts near a point |
| DELETE | `/api/requests/{id}` | Remove your wanted post 🔒 |
| GET | `/api/requests/{id}/matching-items` | Items that match a wanted post |

🔒 = needs `Authorization: Bearer <token>`. 🛡️ = admins only.

## Configuration (env vars)

| Var | Default | Notes |
|---|---|---|
| `DATABASE_URL` | local postgres | |
| `JWT_SECRET` | dev-only placeholder | **Must** be set to a long random value outside dev |
| `UPLOAD_DIR` | `uploads` | Public photos (items, avatars); move to S3/R2 for production |
| `KYC_DIR` | `kyc_private` | Private KYC files. Must never be publicly served |
| `KYC_AUTO_APPROVE` | `false` | `true` approves KYC instantly (local testing only) |
| `OTP_DEV_MODE` | `false` | `true` returns the OTP to the client. **Never in production** |
| `RATE_LIMIT_SCALE` | `1` | Multiplies per-IP limits (dev compose: 20). Production refuses > 1 |
| `OTP_MAX_PER_HOUR` | `5` | OTP codes per number per hour (dev compose: 50). Production refuses > 10 |

## Roadmap

- [x] Listings + wanted requests with location search and matching
- [x] Email + password login (JWT)
- [x] Photo uploads (local disk)
- [x] Alembic migrations
- [x] Renter / Owner mode switch for every account
- [x] Real URLs (react-router): item and request pages, deep links, back button
- [x] Availability calendar: owners block dates; dated search and matching skip unavailable items
- [x] httpOnly cookie sessions with CSRF protection and logout revocation; money as integer paise
- [x] App-style redesign: onboarding (profile → KYC → role), bottom nav, map hover cards
- [x] KYC with admin review queue
- [ ] Real KYC provider (DigiLocker / Aadhaar OTP)
- [x] Phone OTP login (dev mode until an SMS provider is added)
- [ ] SMS provider for OTP
- [ ] Move photos to S3 / R2 + CDN, resize/thumbnail on upload
- [ ] Chat between renter and owner
- [ ] Booking flow: request → accept → pickup → return
- [ ] Notifications when a new item matches your wanted post (background worker + Redis)
- [ ] Payments + deposit hold, reviews, KYC
