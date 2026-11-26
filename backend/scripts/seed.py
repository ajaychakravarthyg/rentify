"""Fill a dev database with demo users, listings and wanted posts around Bengaluru.

Usage (stack running):
    docker compose exec backend python scripts/seed.py
    docker compose exec backend python scripts/seed.py --photos /path/to/dir

With --photos, a file named after a listing's slug (e.g. canon-dslr.png) is uploaded
to that listing. Talks to the API over HTTP, so it exercises the same code paths as the app.
"""
import argparse
import re
from pathlib import Path

import httpx

USERS = [
    ("Priya", "priya@demo.rentify"),
    ("Arjun", "arjun@demo.rentify"),
    ("Meera", "meera@demo.rentify"),
    ("Rahul", "rahul@demo.rentify"),
]
PASSWORD = "demo-password"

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


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def login_or_register(c: httpx.Client, name: str, email: str) -> dict:
    r = c.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    if r.status_code == 401:
        r = c.post("/api/auth/register", json={"name": name, "email": email, "password": PASSWORD})
    r.raise_for_status()
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://localhost:8000")
    ap.add_argument("--photos", type=Path)
    args = ap.parse_args()

    with httpx.Client(base_url=args.api, timeout=30) as c:
        existing = c.get("/api/items", params={"lat": 12.97, "lng": 77.6, "radius_km": 50}).json()
        if any(i["title"] == ITEMS[0][1] for i in existing):
            print("demo data already present, nothing to do")
            return

        headers = [login_or_register(c, n, e) for n, e in USERS]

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

        print(f"\nDemo logins: any of {[e for _, e in USERS]} / password '{PASSWORD}'")


if __name__ == "__main__":
    main()
