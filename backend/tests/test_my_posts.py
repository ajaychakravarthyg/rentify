LOC = {"lat": 12.95, "lng": 77.62}


def test_same_user_can_own_and_rent(client, make_user):
    """One account works in both modes: it lists items and posts wanted requests."""
    me, other = make_user("Me"), make_user("Other")

    mine = client.post("/api/items", headers=me["headers"], json={
        "title": "My ladder", "category": "tools", "price_per_day": 50, "location": LOC}).json()
    client.post("/api/items", headers=other["headers"], json={
        "title": "Their ladder", "category": "tools", "price_per_day": 60, "location": LOC})
    want = client.post("/api/requests", headers=me["headers"], json={
        "title": "Need a tent", "category": "sports", "location": LOC}).json()

    assert [i["id"] for i in client.get("/api/me/items", headers=me["headers"]).json()] == [mine["id"]]
    assert [r["id"] for r in client.get("/api/me/requests", headers=me["headers"]).json()] == [want["id"]]
    assert client.get("/api/me/items", headers=other["headers"]).json()[0]["title"] == "Their ladder"
    assert client.get("/api/me/items").status_code == 401


def test_only_requester_can_delete_request(client, make_user):
    me, other = make_user(), make_user()
    want = client.post("/api/requests", headers=me["headers"], json={
        "title": "Need a drill", "category": "tools", "location": LOC}).json()
    assert client.delete(f"/api/requests/{want['id']}", headers=other["headers"]).status_code == 403
    assert client.delete(f"/api/requests/{want['id']}", headers=me["headers"]).status_code == 204
    assert client.get("/api/me/requests", headers=me["headers"]).json() == []
