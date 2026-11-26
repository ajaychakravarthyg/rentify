"""Login -> profile -> KYC -> admin review -> choose role -> use the app."""
import io
import uuid

from sqlalchemy import select

from app.config import settings
from app.db import SessionLocal
from app.models import KycSubmission


def _png() -> bytes:
    import io as _io

    from PIL import Image as _Image
    buf = _io.BytesIO()
    _Image.new("RGBA", (8, 8), (20, 120, 90, 255)).save(buf, "PNG")
    return buf.getvalue()


PNG = _png()  # a real, decodable image
AADHAAR = "2345 6789 0123"
ITEM = {"title": "Tent", "category": "sports", "price_per_day": 100, "location": {"lat": 12.9, "lng": 77.6}}


def phone():
    return f"9{uuid.uuid4().int % 10**9:09d}"


def profile(name="Asha"):
    return {"name": name, "phone": phone(), "city": "Bengaluru", "area": "Koramangala", "bio": "Hi!"}


def kyc_form(number=AADHAAR, dob="1995-04-12", doc_type="aadhaar"):
    data = {"doc_type": doc_type, "doc_number": number, "name_on_doc": "Asha K", "dob": dob}
    files = {
        "doc_front": ("front.png", io.BytesIO(PNG), "image/png"),
        "selfie": ("selfie.png", io.BytesIO(PNG), "image/png"),
    }
    return data, files


def me(client, u):
    return client.get("/api/auth/me", headers=u["headers"]).json()


def test_full_onboarding_with_admin_approval(client, make_user):
    u = make_user("Asha", onboarded=False)
    admin = make_user("Admin", admin=True)
    assert u["onboarding_step"] == "profile"
    assert client.post("/api/items", headers=u["headers"], json=ITEM).status_code == 403

    # 1. profile
    r = client.put("/api/me/profile", headers=u["headers"], json=profile())
    assert r.status_code == 200, r.text
    assert r.json()["onboarding_step"] == "kyc"

    # 2. KYC -> pending; still can't post or pick a role
    data, files = kyc_form()
    r = client.post("/api/me/kyc", headers=u["headers"], data=data, files=files)
    assert r.status_code == 201, r.text
    assert r.json()["onboarding_step"] == "kyc_pending"
    assert client.post("/api/items", headers=u["headers"], json=ITEM).status_code == 403
    assert client.put("/api/me/mode", headers=u["headers"], json={"mode": "owner"}).status_code == 403
    data, files = kyc_form()
    assert client.post("/api/me/kyc", headers=u["headers"], data=data, files=files).status_code == 409

    # admin review
    queue = client.get("/api/admin/kyc", headers=admin["headers"]).json()
    sub = next(k for k in queue if k["user_id"] == u["id"])
    assert sub["doc_last4"] == "0123"
    doc = client.get(f"/api/admin/kyc/{sub['id']}/file/doc_front", headers=admin["headers"])
    assert doc.status_code == 200 and doc.content[:3] == b"\xff\xd8\xff"
    assert client.post(f"/api/admin/kyc/{sub['id']}/approve", headers=admin["headers"]).status_code == 200

    # 3. role, then the app is unlocked
    assert me(client, u)["onboarding_step"] == "mode"
    r = client.put("/api/me/mode", headers=u["headers"], json={"mode": "owner"})
    assert r.json()["onboarding_step"] == "done" and r.json()["mode"] == "owner"
    assert client.post("/api/items", headers=u["headers"], json=ITEM).status_code == 201
    # switching role later is allowed
    assert client.put("/api/me/mode", headers=u["headers"], json={"mode": "renter"}).json()["mode"] == "renter"


def test_only_last4_of_id_is_stored_and_files_are_private(client, make_user):
    u = make_user(onboarded=False)
    client.put("/api/me/profile", headers=u["headers"], json=profile())
    data, files = kyc_form()
    client.post("/api/me/kyc", headers=u["headers"], data=data, files=files)

    with SessionLocal() as db:
        k = db.scalar(select(KycSubmission).where(KycSubmission.user_id == u["id"]))
        row = " ".join(str(getattr(k, c.name)) for c in KycSubmission.__table__.columns)
    assert "234567890123" not in row and k.doc_last4 == "0123"

    # not reachable through the public uploads mount, and not by other users
    assert client.get(f"/uploads/{k.doc_front_filename}").status_code == 404
    other = make_user()
    assert client.get(f"/api/admin/kyc/{k.id}/file/selfie", headers=other["headers"]).status_code == 403
    assert client.get("/api/admin/kyc", headers=other["headers"]).status_code == 403
    mine = client.get("/api/me/kyc", headers=u["headers"]).json()
    assert mine["doc_last4"] == "0123" and "doc_number" not in mine


def test_rejected_kyc_shows_reason_and_can_resubmit(client, make_user):
    u, admin = make_user(onboarded=False), make_user(admin=True)
    client.put("/api/me/profile", headers=u["headers"], json=profile())
    data, files = kyc_form()
    client.post("/api/me/kyc", headers=u["headers"], data=data, files=files)
    sub = next(k for k in client.get("/api/admin/kyc", headers=admin["headers"]).json() if k["user_id"] == u["id"])

    r = client.post(f"/api/admin/kyc/{sub['id']}/reject", headers=admin["headers"], json={"reason": "Photo is blurry"})
    assert r.status_code == 200
    state = me(client, u)
    assert state["onboarding_step"] == "kyc" and state["kyc_rejection_reason"] == "Photo is blurry"

    data, files = kyc_form()
    assert client.post("/api/me/kyc", headers=u["headers"], data=data, files=files).status_code == 201
    assert me(client, u)["onboarding_step"] == "kyc_pending"


def test_validation(client, make_user):
    u = make_user(onboarded=False)
    data, files = kyc_form()
    assert client.post("/api/me/kyc", headers=u["headers"], data=data, files=files).status_code == 400  # no profile yet

    bad = {**profile(), "phone": "12345"}
    assert client.put("/api/me/profile", headers=u["headers"], json=bad).status_code == 422
    p = profile()
    assert client.put("/api/me/profile", headers=u["headers"], json=p).status_code == 200

    other = make_user(onboarded=False)
    assert client.put("/api/me/profile", headers=other["headers"], json={**profile(), "phone": p["phone"]}).status_code == 409

    for number, dob, doc_type in [("1234", "1990-01-01", "aadhaar"), ("ABCDE1234F", "1990-01-01", "aadhaar"),
                                  ("ABCDE12345", "1990-01-01", "pan"), (AADHAAR, "2015-01-01", "aadhaar")]:
        data, files = kyc_form(number, dob, doc_type)
        assert client.post("/api/me/kyc", headers=u["headers"], data=data, files=files).status_code == 422, number

    data, files = kyc_form("abcde1234f", doc_type="pan")
    files["selfie"] = ("x.png", io.BytesIO(b"not an image"), "image/png")
    assert client.post("/api/me/kyc", headers=u["headers"], data=data, files=files).status_code == 415


def test_auto_approve_setting(client, make_user, monkeypatch):
    monkeypatch.setattr(settings, "kyc_auto_approve", True)
    u = make_user(onboarded=False)
    client.put("/api/me/profile", headers=u["headers"], json=profile())
    data, files = kyc_form("ABCDE1234F", doc_type="pan")
    r = client.post("/api/me/kyc", headers=u["headers"], data=data, files=files)
    assert r.json()["kyc_status"] == "verified" and r.json()["onboarding_step"] == "mode"


def test_avatar_is_public(client, make_user):
    u = make_user(onboarded=False)
    r = client.post("/api/me/avatar", headers=u["headers"], files={"file": ("a.png", io.BytesIO(PNG), "image/png")})
    assert r.status_code == 200
    assert client.get(r.json()["avatar"]).content[:3] == b"\xff\xd8\xff"
