import io


def _png() -> bytes:
    import io as _io

    from PIL import Image as _Image
    buf = _io.BytesIO()
    _Image.new("RGBA", (8, 8), (20, 120, 90, 255)).save(buf, "PNG")
    return buf.getvalue()


PNG_1PX = _png()  # a real, decodable image
ITEM = {"title": "Drill", "category": "tools", "price_per_day": 150, "location": {"lat": 12.9, "lng": 77.6}}


def test_owner_uploads_photo_and_it_is_served(client, make_user):
    owner = make_user("Owner")
    item = client.post("/api/items", headers=owner["headers"], json=ITEM).json()

    r = client.post(f"/api/items/{item['id']}/photos", headers=owner["headers"],
                    files={"file": ("drill.png", io.BytesIO(PNG_1PX), "image/png")})
    assert r.status_code == 201, r.text
    [url] = r.json()["photos"]
    assert url.endswith(".jpg")  # every upload is re-encoded to a clean JPEG
    assert client.get(url).content[:3] == b"\xff\xd8\xff"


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
