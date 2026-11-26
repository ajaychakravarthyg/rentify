"""End-to-end tests against a real PostGIS database (see docker-compose)."""
import uuid

# Koramangala and Indiranagar, Bengaluru (~4 km apart); Mysuru is ~130 km away.
KORAMANGALA = {"lat": 12.9352, "lng": 77.6245}
INDIRANAGAR = {"lat": 12.9719, "lng": 77.6412}
MYSURU = {"lat": 12.2958, "lng": 76.6394}


def test_request_finds_nearby_items_only(client, make_user):
    cat = f"camera-{uuid.uuid4().hex[:6]}"
    owner, renter = make_user("Owner"), make_user("Renter")

    near = client.post("/api/items", headers=owner["headers"], json={
        "title": "Canon DSLR", "category": cat, "price_per_day": 500, "location": INDIRANAGAR,
    })
    assert near.status_code == 201, near.text
    assert near.json()["owner_name"] == "Owner"
    client.post("/api/items", headers=owner["headers"], json={
        "title": "Far DSLR", "category": cat, "price_per_day": 400, "location": MYSURU,
    })

    req = client.post("/api/requests", headers=renter["headers"], json={
        "title": "Need a DSLR for 2 days", "category": cat, "location": KORAMANGALA, "radius_km": 10,
    }).json()

    matches = client.get(f"/api/requests/{req['id']}/matching-items").json()
    assert [m["title"] for m in matches] == ["Canon DSLR"]
    assert 3 < matches[0]["distance_km"] < 6

    back = client.get(f"/api/items/{near.json()['id']}/matching-requests").json()
    assert [r["id"] for r in back] == [req["id"]]
