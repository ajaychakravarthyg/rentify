"""Phone OTP sign-in / sign-up (the main way in)."""
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import update

from app.config import settings
from app.db import SessionLocal
from app.models import OtpCode


def new_phone():
    return f"9{uuid.uuid4().int % 10**9:09d}"


def request(client, phone):
    r = client.post("/api/auth/otp/request", json={"phone": phone})
    assert r.status_code == 200, r.text
    return r.json()["dev_code"]


def test_new_number_signs_up_then_logs_in(client):
    phone = new_phone()
    code = request(client, f"+91 {phone[:5]} {phone[5:]}")  # formatting is normalised
    r = client.post("/api/auth/otp/verify", json={"phone": phone, "code": code}).json()
    assert r["is_new"] is True and r["access_token"] is None and r["signup_token"]

    email = f"{uuid.uuid4().hex}@example.com"
    r = client.post("/api/auth/otp/signup", json={"signup_token": r["signup_token"], "name": "Kavya", "email": email})
    assert r.status_code == 201, r.text
    u = r.json()["user"]
    assert u["phone"] == phone and u["phone_verified"]
    assert u["onboarding_step"] == "mode" and u["verification_step"] == "profile"  # straight to role, no ID yet

    # Profile no longer needs (or lets you change) the verified phone.
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    p = client.put("/api/me/profile", headers=h, json={"name": "Kavya R", "phone": "9000000000", "city": "Bengaluru", "area": "Jayanagar"})
    assert p.status_code == 200 and p.json()["phone"] == phone

    # Next time: same number logs straight in.
    with SessionLocal() as db:  # skip the resend cooldown
        db.execute(update(OtpCode).where(OtpCode.phone == phone).values(created_at=datetime.now(UTC) - timedelta(minutes=5)))
        db.commit()
    code = request(client, phone)
    r = client.post("/api/auth/otp/verify", json={"phone": phone, "code": code}).json()
    assert r["is_new"] is False and r["user"]["name"] == "Kavya R" and r["access_token"]


def test_wrong_codes_are_limited_and_codes_are_single_use(client):
    phone = new_phone()
    code = request(client, phone)
    wrong = f"{(int(code) + 1) % 10**6:06d}"
    for left in (4, 3, 2, 1, 0):
        r = client.post("/api/auth/otp/verify", json={"phone": phone, "code": wrong})
        assert r.status_code == 400 and f"{left} tr" in r.json()["detail"]
    # Locked even with the right code now
    assert client.post("/api/auth/otp/verify", json={"phone": phone, "code": code}).status_code == 429


def test_code_cannot_be_reused(client):
    phone = new_phone()
    code = request(client, phone)
    assert client.post("/api/auth/otp/verify", json={"phone": phone, "code": code}).status_code == 200
    assert client.post("/api/auth/otp/verify", json={"phone": phone, "code": code}).status_code == 400


def test_expired_code(client):
    phone = new_phone()
    code = request(client, phone)
    with SessionLocal() as db:
        db.execute(update(OtpCode).where(OtpCode.phone == phone).values(expires_at=datetime.now(UTC) - timedelta(seconds=1)))
        db.commit()
    r = client.post("/api/auth/otp/verify", json={"phone": phone, "code": code})
    assert r.status_code == 400 and "expired" in r.json()["detail"]


def test_resend_cooldown_and_hourly_cap(client, monkeypatch):
    phone = new_phone()
    request(client, phone)
    assert client.post("/api/auth/otp/request", json={"phone": phone}).status_code == 429
    monkeypatch.setattr(settings, "otp_resend_seconds", 0)
    for _ in range(settings.otp_max_per_hour - 1):
        request(client, phone)
    assert client.post("/api/auth/otp/request", json={"phone": phone}).status_code == 429


def test_tokens_cannot_be_swapped(client, make_user):
    phone = new_phone()
    code = request(client, phone)
    signup = client.post("/api/auth/otp/verify", json={"phone": phone, "code": code}).json()["signup_token"]
    # a signup token is not a login token
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {signup}"}).status_code == 401
    # and a login token cannot finish someone's sign-up
    access = make_user()["headers"]["Authorization"].split()[1]
    r = client.post("/api/auth/otp/signup", json={"signup_token": access, "name": "X Y", "email": "x@example.com"})
    assert r.status_code == 400


def test_invalid_numbers_and_no_dev_code_in_production(client, monkeypatch):
    for bad in ["12345", "5123456789", "98765432101"]:
        assert client.post("/api/auth/otp/request", json={"phone": bad}).status_code == 422
    monkeypatch.setattr(settings, "otp_dev_mode", False)
    r = client.post("/api/auth/otp/request", json={"phone": new_phone()})
    assert r.status_code == 200 and r.json()["dev_code"] is None


def test_phone_only_account_cannot_password_login(client):
    phone = new_phone()
    code = request(client, phone)
    tok = client.post("/api/auth/otp/verify", json={"phone": phone, "code": code}).json()["signup_token"]
    email = f"{uuid.uuid4().hex}@example.com"
    client.post("/api/auth/otp/signup", json={"signup_token": tok, "name": "No Pass", "email": email})
    assert client.post("/api/auth/login", json={"email": email, "password": "anything-1"}).status_code == 401
