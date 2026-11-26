import io

PNG_1PX = bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
    "1f15c4890000000d4944415478da63f8cfc0f01f0005000201a5f6a8f40000000049454e44ae426082"
)
ITEM = {"title": "Drill", "category": "tools", "price_per_day": 150, "location": {"lat": 12.9, "lng": 77.6}}


def test_owner_uploads_photo_and_it_is_served(client, make_user):
    owner = make_user("Owner")
    item = client.post("/api/items", headers=owner["headers"], json=ITEM).json()

    r = client.post(f"/api/items/{item['id']}/photos", headers=owner["headers"],
                    files={"file": ("drill.png", io.BytesIO(PNG_1PX), "image/png")})
    assert r.status_code == 201, r.text
    [url] = r.json()["photos"]
    assert url.endswith(".png")
    assert client.get(url).content == PNG_1PX


def test_rejects_non_image_even_with_image_content_type(client, make_user):
    owner = make_user()
    item = client.post("/api/items", headers=owner["headers"], json=ITEM).json()
    r = client.post(f"/api/items/{item['id']}/photos", headers=owner["headers"],
                    files={"file": ("evil.png", io.BytesIO(b"<script>alert(1)</script>"), "image/png")})
    assert r.status_code == 415


def test_only_owner_can_add_photos_or_delete(client, make_user):
    owner, other = make_user(), make_user()
    item = client.post("/api/items", headers=owner["headers"], json=ITEM).json()
    r = client.post(f"/api/items/{item['id']}/photos", headers=other["headers"],
                    files={"file": ("a.png", io.BytesIO(PNG_1PX), "image/png")})
    assert r.status_code == 403
    assert client.delete(f"/api/items/{item['id']}", headers=other["headers"]).status_code == 403
    assert client.delete(f"/api/items/{item['id']}", headers=owner["headers"]).status_code == 204
    assert client.get(f"/api/items/{item['id']}").status_code == 404
