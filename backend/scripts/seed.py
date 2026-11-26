"""Fill a dev database with demo users, listings and wanted posts around Bengaluru.

Every demo user goes through the real onboarding API: profile -> KYC -> admin approval -> role.
Also creates an admin (admin@demo.rentify) and one user whose KYC is still pending.

Usage (stack running):
    docker compose exec backend python scripts/seed.py
    docker compose exec backend python scripts/seed.py --photos /path/to/dir

With --photos, a file named after a listing's slug (e.g. canon-dslr.png) is uploaded
to that listing. Talks to the API over HTTP, so it exercises the same code paths as the app.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import base64
import re
import time
from pathlib import Path

import httpx
from sqlalchemy import select

from app.db import SessionLocal
from app.models import User

USERS = [
    # name, email, phone, area, role, PAN (fake but well-formed)
    ("Priya", "priya@demo.rentify", "9876500001", "Indiranagar", "owner", "ABCPP1234A"),
    ("Arjun", "arjun@demo.rentify", "9876500002", "Ejipura", "owner", "ABCPA1234B"),
    ("Meera", "meera@demo.rentify", "9876500003", "Shivajinagar", "renter", "ABCPM1234C"),
    ("Rahul", "rahul@demo.rentify", "9876500004", "Koramangala", "renter", "ABCPR1234D"),
]
PENDING_USER = ("Kiran", "kiran@demo.rentify", "9876500005", "HSR Layout", None, "ABCPK1234E")
ADMIN = ("Admin", "admin@demo.rentify")
PASSWORD = "demo-password"
# 1x1 PNG stand-in for ID / selfie photos.
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=="
)

ITEMS = [
    # owner, title, category, price/day, deposit, lat, lng, area, description
    (0, "Canon DSLR", "camera", 600, 5000, 12.9719, 77.6412, "Indiranagar", "Canon 200D with 18-55mm and 50mm f/1.8 lens."),
    (1, "Bosch Drill Machine", "tools", 150, 1000, 12.9652, 77.6050, "Ejipura", "Impact drill with a full bit set."),
    (2, "Camping Tent (4 person)", "sports", 250, 1500, 12.9784, 77.5800, "Shivajinagar", "Waterproof, sets up in 10 minutes."),
    (3, "Party Speaker", "party", 400, 2000, 12.9580, 77.6480, "Domlur", "JBL PartyBox with mic. Great for house parties."),
    (0, "Projector", "electronics", 500, 4000, 12.9850, 77.6050, "Ulsoor", "Full HD projector with HDMI cable and screen."),
    (1, "Folding Ladder", "tools", 80, 500, 12.9300, 77.6200, "Koramangala", "6 ft aluminium ladder."),
]

REQUESTS = [
    # requester, title, category, max/day, lat, lng, area, radius, from, to
    (3, "Need a DSLR for a wedding this weekend", "camera", 800, 12.9352, 77.6245, "Koramangala", 10, "2026-12-05", "2026-12-07"),
    (2, "Looking for a pressure washer", "tools", 300, 12.9700, 77.6000, "MG Road", 5, None, None),
    (1, "Want a baby stroller for a 1-week visit", "other", 150, 12.9600, 77.6400, "HAL 2nd Stage", 5, "2026-12-20", "2026-12-27"),
]


class PoliteClient(httpx.Client):
    """Seeding creates several accounts from one IP, which the API's rate limits (rightly)
    slow down. Respect 429 + Retry-After instead of failing or loosening the limits."""

    def request(self, *args, **kwargs):
        for _ in range(10):
            r = super().request(*args, **kwargs)
            if r.status_code != 429:
                return r
            wait = int(r.headers.get("Retry-After", "5"))
            print(f"  rate limited, waiting {wait}s…", flush=True)
            time.sleep(wait)
        return r


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def login_or_register(c: httpx.Client, name: str, email: str) -> tuple[dict, dict]:
    r = c.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    if r.status_code == 401:
        r = c.post("/api/auth/register", json={"name": name, "email": email, "password": PASSWORD})
    r.raise_for_status()
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]


def make_admin(email: str) -> None:
    """The bootstrap admin can't be KYC-approved by anyone else, so set them up directly."""
    with SessionLocal() as db:
        u = db.scalar(select(User).where(User.email == email))
        u.is_admin = True
        u.phone, u.city, u.area = u.phone or "9876500000", "Bengaluru", "MG Road"
        u.profile_completed, u.kyc_status, u.mode = True, "verified", u.mode or "owner"
        db.commit()


def onboard(c: httpx.Client, h: dict, admin_h: dict, name, phone, area, role, pan) -> None:
    c.put("/api/me/profile", headers=h, json={
        "name": name, "phone": phone, "city": "Bengaluru", "area": area,
        "bio": f"{name} from {area}. Happy to share!",
    }).raise_for_status()
    r = c.post("/api/me/kyc", headers=h,
               data={"doc_type": "pan", "doc_number": pan, "name_on_doc": name, "dob": "1994-06-15"},
               files={"doc_front": ("pan.png", PNG, "image/png"), "selfie": ("selfie.png", PNG, "image/png")})
    r.raise_for_status()
    if role is None or r.json()["kyc_status"] == "verified":
        pass
    else:
        uid = r.json()["id"]
        sub = next(k for k in c.get("/api/admin/kyc", headers=admin_h).json() if k["user_id"] == uid)
        c.post(f"/api/admin/kyc/{sub['id']}/approve", headers=admin_h).raise_for_status()
    if role:
        c.put("/api/me/mode", headers=h, json={"mode": role}).raise_for_status()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://localhost:8000")
    ap.add_argument("--photos", type=Path)
    args = ap.parse_args()

    with PoliteClient(base_url=args.api, timeout=30) as c:
        login_or_register(c, *ADMIN)
        make_admin(ADMIN[1])

        existing = c.get("/api/items", params={"lat": 12.97, "lng": 77.6, "radius_km": 50}).json()
        if any(i["title"] == ITEMS[0][1] for i in existing):
            print("demo data already present, nothing to do")
            return

        admin_h, _ = login_or_register(c, *ADMIN)

        headers = []
        for name, email, phone, area, role, pan in USERS:
            h, user = login_or_register(c, name, email)
            if user["onboarding_step"] != "done":
                onboard(c, h, admin_h, name, phone, area, role, pan)
            headers.append(h)
            print("user:", email, "->", role)

        name, email, phone, area, role, pan = PENDING_USER
        h, user = login_or_register(c, name, email)
        if user["onboarding_step"] == "profile":
            onboard(c, h, admin_h, name, phone, area, role, pan)
        print("user:", email, "-> KYC pending (approve it as admin)")

        for owner, title, cat, price, dep, lat, lng, area, desc in ITEMS:
            item = c.post("/api/items", headers=headers[owner], json={
                "title": title, "category": cat, "price_per_day": price, "deposit": dep,
                "location": {"lat": lat, "lng": lng}, "area_name": area, "description": desc,
            })
            item.raise_for_status()
            if args.photos:
                for photo in sorted(args.photos.glob(f"{slug(title)}*")):
                    with photo.open("rb") as fh:
                        c.post(f"/api/items/{item.json()['id']}/photos", headers=headers[owner],
                               files={"file": (photo.name, fh)}).raise_for_status()
            print("item:", title)

        for who, title, cat, maxp, lat, lng, area, radius, d1, d2 in REQUESTS:
            c.post("/api/requests", headers=headers[who], json={
                "title": title, "category": cat, "max_price_per_day": maxp, "radius_km": radius,
                "location": {"lat": lat, "lng": lng}, "area_name": area, "needed_from": d1, "needed_to": d2,
            }).raise_for_status()
            print("wanted:", title)

        print(f"\nPassword for every demo account: '{PASSWORD}'")
        print(f"Admin (KYC review): {ADMIN[1]}")


if __name__ == "__main__":
    main()
