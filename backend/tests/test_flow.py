"""End-to-end test against a real PostGIS database (see docker-compose)."""
import uuid

from fastapi.testclient import TestClient

from app.main import app

# Koramangala and Indiranagar, Bengaluru (~4 km apart); Mysuru is ~130 km away.
KORAMANGALA = {"lat": 12.9352, "lng": 77.6245}
INDIRANAGAR = {"lat": 12.9719, "lng": 77.6412}
MYSURU = {"lat": 12.2958, "lng": 76.6394}


def test_request_finds_nearby_items_only():
    with TestClient(app) as c:
        cat = f"camera-{uuid.uuid4().hex[:6]}"
        owner = c.post("/api/users", json={"name": "Owner", "email": f"{uuid.uuid4()}@x.io"}).json()
        renter = c.post("/api/users", json={"name": "Renter", "email": f"{uuid.uuid4()}@x.io"}).json()

        near = c.post("/api/items", json={
            "owner_id": owner["id"], "title": "Canon DSLR", "category": cat,
            "price_per_day": 500, "location": INDIRANAGAR,
        })
        assert near.status_code == 201, near.text
        c.post("/api/items", json={
            "owner_id": owner["id"], "title": "Far DSLR", "category": cat,
            "price_per_day": 400, "location": MYSURU,
        })

        req = c.post("/api/requests", json={
            "requester_id": renter["id"], "title": "Need a DSLR for 2 days",
            "category": cat, "location": KORAMANGALA, "radius_km": 10,
        }).json()

        matches = c.get(f"/api/requests/{req['id']}/matching-items").json()
        assert [m["title"] for m in matches] == ["Canon DSLR"]
        assert 3 < matches[0]["distance_km"] < 6

        back = c.get(f"/api/items/{near.json()['id']}/matching-requests").json()
        assert [r["id"] for r in back] == [req["id"]]
