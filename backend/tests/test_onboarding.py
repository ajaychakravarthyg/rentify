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


def test_no_verification_needed_to_get_in_and_browse(client, make_user):
    u = make_user("Asha", onboarded=False)
    assert u["onboarding_step"] == "mode" and u["verification_step"] == "profile"
    # pick a role straight away (no profile, no KYC)
    r = client.put("/api/me/mode", headers=u["headers"], json={"mode": "renter"})
    assert r.status_code == 200 and r.json()["onboarding_step"] == "done"
    # browsing works
    assert client.get("/api/items", headers=u["headers"], params={"lat": 12.9, "lng": 77.6, "radius_km": 5}).status_code == 200
    # posting asks for verification, with a code the app can act on
    r = client.post("/api/items", headers=u["headers"], json=ITEM)
    assert r.status_code == 403
    assert r.json()["detail"]["code"] == "verification_required"
    assert r.json()["detail"]["verification_step"] == "profile"


def test_location_can_be_detected_typed_or_skipped(client, make_user):
    u = make_user(onboarded=False)
    r = client.put("/api/me/location", headers=u["headers"], json={"city": "Pune", "area": "Baner", "lat": 18.56, "lng": 73.78})
    assert r.status_code == 200 and (r.json()["city"], r.json()["area"]) == ("Pune", "Baner")
    assert (r.json()["home_lat"], r.json()["home_lng"]) == (18.56, 73.78)
    r = client.put("/api/me/location", headers=u["headers"], json={"city": "Mysuru"})  # typed, no coordinates
    assert r.status_code == 200 and r.json()["city"] == "Mysuru" and r.json()["home_lat"] == 18.56
    assert client.put("/api/me/location", headers=u["headers"], json={"city": "X"}).status_code == 422
    # skipping is simply not calling it: the user can still finish onboarding
    assert client.put("/api/me/mode", headers=u["headers"], json={"mode": "owner"}).json()["onboarding_step"] == "done"


def test_verification_when_posting_profile_kyc_admin_then_post(client, make_user):
    u = make_user("Asha", onboarded=False)
    admin = make_user("Admin", admin=True)
    client.put("/api/me/mode", headers=u["headers"], json={"mode": "owner"})

    r = client.put("/api/me/profile", headers=u["headers"], json=profile())
    assert r.status_code == 200, r.text
    assert r.json()["verification_step"] == "kyc"

    data, files = kyc_form()
    r = client.post("/api/me/kyc", headers=u["headers"], data=data, files=files)
    assert r.status_code == 201, r.text
    assert r.json()["verification_step"] == "kyc_pending"
    blocked = client.post("/api/items", headers=u["headers"], json=ITEM)
    assert blocked.status_code == 403 and blocked.json()["detail"]["verification_step"] == "kyc_pending"
    data, files = kyc_form()
    assert client.post("/api/me/kyc", headers=u["headers"], data=data, files=files).status_code == 409

    queue = client.get("/api/admin/kyc", headers=admin["headers"]).json()
    sub = next(k for k in queue if k["user_id"] == u["id"])
    assert sub["doc_last4"] == "0123"
    doc = client.get(f"/api/admin/kyc/{sub['id']}/file/doc_front", headers=admin["headers"])
    assert doc.status_code == 200 and doc.content[:3] == b"\xff\xd8\xff"
    assert client.post(f"/api/admin/kyc/{sub['id']}/approve", headers=admin["headers"]).status_code == 200

    assert me(client, u)["verification_step"] == "verified"
    assert client.post("/api/items", headers=u["headers"], json=ITEM).status_code == 201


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
    assert state["verification_step"] == "kyc" and state["kyc_rejection_reason"] == "Photo is blurry"

    data, files = kyc_form()
    assert client.post("/api/me/kyc", headers=u["headers"], data=data, files=files).status_code == 201
    assert me(client, u)["verification_step"] == "kyc_pending"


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
    assert r.json()["kyc_status"] == "verified" and r.json()["verification_step"] == "verified"


def test_avatar_is_public(client, make_user):
    u = make_user(onboarded=False)
    r = client.post("/api/me/avatar", headers=u["headers"], files={"file": ("a.png", io.BytesIO(PNG), "image/png")})
    assert r.status_code == 200
    assert client.get(r.json()["avatar"]).content[:3] == b"\xff\xd8\xff"
