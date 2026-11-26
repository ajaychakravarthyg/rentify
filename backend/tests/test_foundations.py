"""Money as integers, availability blocks, cookie sessions with CSRF + revocation."""
import uuid
from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.main import app
from app.models import Item

LOC = {"lat": 12.93, "lng": 77.62}


def d(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


# ---- money ----
def test_prices_are_whole_rupees_stored_as_paise(client, make_user):
    owner = make_user()
    body = {"title": "Lens", "category": "camera", "price_per_day": 499, "deposit": 2500, "location": LOC}
    r = client.post("/api/items", headers=owner["headers"], json=body)
    assert r.status_code == 201 and r.json()["price_per_day"] == 499 and r.json()["deposit"] == 2500
    with SessionLocal() as db:
        item = db.get(Item, r.json()["id"])
        assert (item.price_per_day_paise, item.deposit_paise) == (49900, 250000)
    assert client.post("/api/items", headers=owner["headers"], json={**body, "price_per_day": 99.5}).status_code == 422
    assert client.post("/api/items", headers=owner["headers"], json={**body, "price_per_day": 0}).status_code == 422


# ---- availability ----
def test_blocked_dates_hide_item_from_dated_search_and_matching(client, make_user):
    owner, renter = make_user("Owner"), make_user("Renter")
    cat = f"avail-{uuid.uuid4().hex[:6]}"
    item = client.post("/api/items", headers=owner["headers"], json={
        "title": "Tent", "category": cat, "price_per_day": 200, "location": LOC}).json()

    b = client.post(f"/api/items/{item['id']}/blocks", headers=owner["headers"],
                    json={"start_date": d(10), "end_date": d(12)})
    assert b.status_code == 201
    assert [x["id"] for x in client.get(f"/api/items/{item['id']}/blocks").json()] == [b.json()["id"]]

    def found(start, end):
        hits = client.get("/api/items", params={**LOC, "radius_km": 5, "category": cat,
                                                "available_from": start, "available_to": end}).json()
        return item["id"] in [h["id"] for h in hits]
    assert not found(d(11), d(11))       # inside the block
    assert not found(d(8), d(10))        # touches its first day
    assert found(d(13), d(14))           # after it
    assert item["id"] in [h["id"] for h in client.get("/api/items", params={**LOC, "radius_km": 5, "category": cat}).json()]

    clash = client.post("/api/requests", headers=renter["headers"], json={
        "title": "Need a tent", "category": cat, "location": LOC, "needed_from": d(12), "needed_to": d(15)}).json()
    ok = client.post("/api/requests", headers=renter["headers"], json={
        "title": "Need a tent later", "category": cat, "location": LOC, "needed_from": d(20), "needed_to": d(21)}).json()
    assert client.get(f"/api/requests/{clash['id']}/matching-items").json() == []
    assert [i["id"] for i in client.get(f"/api/requests/{ok['id']}/matching-items").json()] == [item["id"]]
    from_item = [r["id"] for r in client.get(f"/api/items/{item['id']}/matching-requests").json()]
    assert ok["id"] in from_item and clash["id"] not in from_item


def test_only_owner_manages_blocks_and_no_past_dates(client, make_user):
    owner, other = make_user(), make_user()
    item = client.post("/api/items", headers=owner["headers"], json={
        "title": "Drill", "category": "tools", "price_per_day": 100, "location": LOC}).json()
    url = f"/api/items/{item['id']}/blocks"
    assert client.post(url, headers=other["headers"], json={"start_date": d(1), "end_date": d(2)}).status_code == 403
    assert client.post(url, headers=owner["headers"], json={"start_date": d(-5), "end_date": d(-1)}).status_code == 422
    assert client.post(url, headers=owner["headers"], json={"start_date": d(5), "end_date": d(1)}).status_code == 422
    block = client.post(url, headers=owner["headers"], json={"start_date": d(1), "end_date": d(2)}).json()
    assert client.delete(f"{url}/{block['id']}", headers=other["headers"]).status_code == 403
    assert client.delete(f"{url}/{block['id']}", headers=owner["headers"]).status_code == 204
    assert client.get(url).json() == []


# ---- cookie sessions ----
def browser():
    return TestClient(app)


def register(c):
    r = c.post("/api/auth/register", json={
        "name": "Cookie User", "email": f"{uuid.uuid4().hex}@example.com", "password": "secret-pass-1"})
    assert r.status_code == 201
    return r


def test_login_sets_httponly_cookie_and_it_authenticates():
    with browser() as c:
        r = register(c)
        cookie = r.headers["set-cookie"].lower()
        assert "rentify_session=" in cookie and "httponly" in cookie and "samesite=lax" in cookie
        assert c.get("/api/auth/me").status_code == 200  # no Authorization header: cookie only


def test_cookie_requests_that_change_data_need_csrf_header():
    with browser() as c:
        register(c)
        phone = f"9{uuid.uuid4().int % 10**9:09d}"  # fresh each run: the test DB persists
        body = {"name": "New Name", "phone": phone, "city": "Bengaluru", "area": "Jayanagar"}
        assert c.put("/api/me/profile", json=body).status_code == 403          # forged cross-site style request
        r = c.put("/api/me/profile", json=body, headers={"X-Rentify-CSRF": "1"})
        assert r.status_code == 200 and r.json()["name"] == "New Name"


def test_logout_revokes_every_existing_token():
    with browser() as c:
        token = register(c).json()["access_token"]
        bearer = {"Authorization": f"Bearer {token}"}
        assert c.get("/api/auth/me", headers=bearer).status_code == 200
        r = c.post("/api/auth/logout", headers={"X-Rentify-CSRF": "1"})
        assert r.status_code == 204 and "rentify_session=" in r.headers["set-cookie"]
        assert c.get("/api/auth/me").status_code == 401               # cookie cleared
        assert c.get("/api/auth/me", headers=bearer).status_code == 401  # and the old token is dead


def test_item_shows_owner_details(client, make_user):
    owner = make_user("Shreya")
    item = client.post("/api/items", headers=owner["headers"], json={
        "title": "Kayak", "category": "sports", "price_per_day": 900, "location": LOC}).json()
    pub = client.get(f"/api/items/{item['id']}").json()
    assert pub["owner_name"] == "Shreya" and pub["owner_area"] == "Indiranagar" and pub["owner_since"] == date.today().isoformat()

