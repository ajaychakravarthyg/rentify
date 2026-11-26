import uuid


def test_register_login_me(client):
    email = f"{uuid.uuid4().hex}@Example.com"
    r = client.post("/api/auth/register", json={"name": "Asha", "email": email, "password": "long-enough"})
    assert r.status_code == 201

    dup = client.post("/api/auth/register", json={"name": "X", "email": email.lower(), "password": "long-enough"})
    assert dup.status_code == 409

    assert client.post("/api/auth/login", json={"email": email, "password": "wrong-pass"}).status_code == 401
    token = client.post("/api/auth/login", json={"email": email, "password": "long-enough"}).json()["access_token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.json()["name"] == "Asha"


def test_short_password_rejected(client):
    r = client.post("/api/auth/register", json={"name": "A", "email": "a@b.co", "password": "short"})
    assert r.status_code == 422


def test_posting_requires_login(client):
    body = {"title": "x", "category": "tools", "price_per_day": 10, "location": {"lat": 1, "lng": 1}}
    assert client.post("/api/items", json=body).status_code == 401
    bad = {"Authorization": "Bearer not-a-real-token"}
    assert client.post("/api/items", json=body, headers=bad).status_code == 401
