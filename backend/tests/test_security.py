"""Fixes from the architecture review: photo metadata, location privacy, config, limits."""
import io
import math

import pytest
from PIL import Image
from PIL.TiffImagePlugin import IFDRational as R

from app.config import Settings, settings
from app.services import ratelimit

LOC = {"lat": 12.9719, "lng": 77.6412}
ITEM = {"title": "Tripod", "category": "camera", "price_per_day": 90, "location": LOC}


def jpeg_with_gps() -> bytes:
    img = Image.new("RGB", (64, 48), (200, 30, 30))
    exif = Image.Exif()
    exif[0x010F] = "PhoneMaker"                     # Make
    exif[0x8825] = {                               # GPS IFD: 12°58'18.84"N 77°38'28.32"E
        1: "N", 2: (R(12), R(58), R(1884, 100)),
        3: "E", 4: (R(77), R(38), R(2832, 100)),
    }
    buf = io.BytesIO()
    img.save(buf, "JPEG", exif=exif)
    raw = buf.getvalue()
    assert Image.open(io.BytesIO(raw)).getexif().get_ifd(0x8825), "fixture must contain GPS"
    return raw


def meters(a, b):
    dlat = math.radians(b["lat"] - a["lat"])
    dlng = math.radians(b["lng"] - a["lng"]) * math.cos(math.radians(a["lat"]))
    return 6371000 * math.hypot(dlat, dlng)


# ---- photos ----
def test_gps_and_all_metadata_are_stripped(client, make_user):
    owner = make_user()
    item = client.post("/api/items", headers=owner["headers"], json=ITEM).json()
    r = client.post(f"/api/items/{item['id']}/photos", headers=owner["headers"],
                    files={"file": ("p.jpg", io.BytesIO(jpeg_with_gps()), "image/jpeg")})
    assert r.status_code == 201, r.text
    served = Image.open(io.BytesIO(client.get(r.json()["photos"][0]).content))
    assert served.format == "JPEG"
    assert len(served.getexif()) == 0 and not served.getexif().get_ifd(0x8825)


@pytest.mark.filterwarnings("ignore::PIL.Image.DecompressionBombWarning")  # the bomb is the point
def test_fake_and_oversized_images_rejected(client, make_user):
    owner = make_user()
    item = client.post("/api/items", headers=owner["headers"], json=ITEM).json()
    url = f"/api/items/{item['id']}/photos"
    fake = b"\x89PNG\r\n\x1a\n" + b"<script>alert(1)</script>" * 20  # right magic bytes, not an image
    assert client.post(url, headers=owner["headers"], files={"file": ("x.png", fake, "image/png")}).status_code == 415

    bomb = io.BytesIO()
    Image.new("1", (10_000, 5_000)).save(bomb, "PNG")  # 50 MP but only a few KB on disk
    r = client.post(url, headers=owner["headers"], files={"file": ("b.png", bomb.getvalue(), "image/png")})
    assert r.status_code == 413


# ---- location privacy ----
def test_public_location_is_shifted_and_stable_owner_sees_exact(client, make_user):
    owner, other = make_user(), make_user()
    created = client.post("/api/items", headers=owner["headers"], json=ITEM).json()
    assert created["location_approximate"] is False and created["location"] == pytest.approx(LOC)

    public = client.get(f"/api/items/{created['id']}").json()
    assert public["location_approximate"] is True
    shift = meters(LOC, public["location"])
    assert 140 <= shift <= 410, shift
    assert client.get(f"/api/items/{created['id']}").json()["location"] == public["location"]  # stable

    mine = client.get("/api/me/items", headers=owner["headers"]).json()
    assert next(i for i in mine if i["id"] == created["id"])["location"] == pytest.approx(LOC)
    hits = client.get("/api/items", headers=other["headers"], params={**LOC, "radius_km": 1}).json()
    hit = next(i for i in hits if i["id"] == created["id"])
    assert hit["location"] == public["location"]


def test_exact_spot_cannot_be_found_by_searching_around_it(client, make_user):
    owner = make_user()
    created = client.post("/api/items", headers=owner["headers"], json={**ITEM, "category": "probe-cat"}).json()
    # Radius 100 m around the true spot: the item lives 150-400 m away publicly, so it is not found,
    # and distances are measured to the shifted point.
    hits = client.get("/api/items", params={**LOC, "radius_km": 0.1, "category": "probe-cat"}).json()
    assert created["id"] not in [i["id"] for i in hits]
    far = client.get("/api/items", params={**LOC, "radius_km": 1, "category": "probe-cat"}).json()
    assert next(i for i in far if i["id"] == created["id"])["distance_km"] >= 0.14


# ---- config ----
def test_production_refuses_dev_settings():
    with pytest.raises(ValueError) as e:
        Settings(environment="production", otp_dev_mode=True, kyc_auto_approve=True,
                 rate_limit_scale=20, otp_max_per_hour=50)
    msg = str(e.value)
    for needle in ("JWT_SECRET", "OTP_DEV_MODE", "KYC_AUTO_APPROVE", "CORS_ORIGINS", "RATE_LIMIT_SCALE", "OTP_MAX_PER_HOUR"):
        assert needle in msg
    ok = Settings(environment="production", jwt_secret="x" * 40, otp_dev_mode=False, kyc_auto_approve=False,
                  rate_limit_enabled=True, rate_limit_scale=1, otp_max_per_hour=5, cors_origins=["https://rentify.example"])
    assert ok.environment == "production"


# ---- rate limits ----
def test_login_is_rate_limited_per_ip(client, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    ratelimit.reset()
    try:
        body = {"email": "nobody@example.com", "password": "wrong-password"}
        codes = [client.post("/api/auth/login", json=body).status_code for _ in range(11)]
        assert codes[:10] == [401] * 10
        assert codes[10] == 429
        r = client.post("/api/auth/login", json=body)
        assert r.status_code == 429 and int(r.headers["Retry-After"]) > 0
    finally:
        ratelimit.reset()


# ---- admin + health ----
def test_admin_cannot_approve_own_kyc(client, make_user):
    from tests.test_onboarding import kyc_form, profile

    admin = make_user("Admin", onboarded=False, admin=True)
    client.put("/api/me/profile", headers=admin["headers"], json=profile("Admin"))
    data, files = kyc_form()
    client.post("/api/me/kyc", headers=admin["headers"], data=data, files=files)
    mine = next(k for k in client.get("/api/admin/kyc", headers=admin["headers"]).json() if k["user_id"] == admin["id"])
    assert client.post(f"/api/admin/kyc/{mine['id']}/approve", headers=admin["headers"]).status_code == 403


def test_health_checks_database(client):
    assert client.get("/health").json() == {"status": "ok", "database": "ok"}
