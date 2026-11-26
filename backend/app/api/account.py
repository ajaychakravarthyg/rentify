"""The logged-in user's own account: profile, KYC, role, and their posts."""
from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.api.common import item_out, kyc_out, latest_kyc, request_out, user_out
from app.config import settings
from app.db import get_db
from app.models import Item, KycSubmission, RentalRequest, User
from app.schemas import (
    DocType,
    ItemOut,
    KycOut,
    LocationIn,
    ModeIn,
    ProfileIn,
    RequestOut,
    UserOut,
    normalise_doc_number,
)
from app.services import photos
from app.services.auth import current_user
from app.services.ratelimit import rate_limit

UPLOAD_LIMIT = Depends(rate_limit("upload", 30, 60))

router = APIRouter(prefix="/api/me", tags=["my account"])


# ---- step 1: profile ----
@router.put("/profile", response_model=UserOut)
def update_profile(body: ProfileIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if not user.phone_verified:
        if body.phone is None:
            raise HTTPException(422, "mobile number is required")
        user.phone = body.phone
    user.name, user.city, user.area, user.bio = body.name, body.city, body.area, body.bio
    user.profile_completed = True
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "this phone number is already linked to another account") from None
    db.refresh(user)
    return user_out(user, db)


@router.post("/avatar", response_model=UserOut, dependencies=[UPLOAD_LIMIT])
def upload_avatar(file: UploadFile, db: Session = Depends(get_db), user: User = Depends(current_user)):
    name = photos.save_photo(file)
    old, user.avatar_filename = user.avatar_filename, name
    db.commit()
    if old:
        photos.delete_photo_file(old)
    db.refresh(user)
    return user_out(user, db)


# ---- step 2: KYC ----
@router.get("/kyc", response_model=KycOut | None)
def my_kyc(db: Session = Depends(get_db), user: User = Depends(current_user)):
    k = latest_kyc(db, user)
    return kyc_out(k) if k else None


@router.post("/kyc", response_model=UserOut, status_code=201, dependencies=[UPLOAD_LIMIT])
def submit_kyc(
    doc_type: DocType = Form(...),
    doc_number: str = Form(...),
    name_on_doc: str = Form(..., min_length=2, max_length=120),
    dob: date = Form(...),
    doc_front: UploadFile = Form(...),
    selfie: UploadFile = Form(...),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    if not user.profile_completed:
        raise HTTPException(400, "set up your profile first")
    if user.kyc_status in ("pending", "verified"):
        raise HTTPException(409, f"KYC is already {user.kyc_status}")
    try:
        number = normalise_doc_number(doc_type, doc_number)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    today = date.today()
    age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
    if age < 18:
        raise HTTPException(422, "you must be 18 or older to use Rentify")

    root = photos.kyc_root()
    front = photos.save_photo(doc_front, root)
    try:
        face = photos.save_photo(selfie, root)
    except Exception:
        photos.delete_photo_file(front, root)
        raise

    sub = KycSubmission(
        user_id=user.id, doc_type=doc_type, doc_last4=number[-4:], name_on_doc=name_on_doc.strip(),
        dob=dob, doc_front_filename=front, selfie_filename=face, status="pending",
    )
    # The full ID number goes no further than this function.
    del number
    if settings.kyc_auto_approve:
        sub.status, sub.reviewed_at = "verified", datetime.now(UTC)
    user.kyc_status = sub.status
    db.add(sub)
    try:
        db.commit()
    except Exception:
        db.rollback()
        for f in (front, face):  # don't leave orphaned ID photos on disk
            photos.delete_photo_file(f, root)
        raise
    db.refresh(user)
    return user_out(user, db)


# ---- location (optional; auto-detected or typed) ----
@router.put("/location", response_model=UserOut)
def set_location(body: LocationIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    user.city, user.area = body.city, body.area
    if body.lat is not None and body.lng is not None:
        user.home_lat, user.home_lng = body.lat, body.lng
    db.commit()
    db.refresh(user)
    return user_out(user, db)


# ---- role (no verification needed) ----
@router.put("/mode", response_model=UserOut)
def set_mode(body: ModeIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    user.mode = body.mode
    db.commit()
    db.refresh(user)
    return user_out(user, db)


# ---- my posts ----
@router.get("/items", response_model=list[ItemOut])
def my_items(db: Session = Depends(get_db), user: User = Depends(current_user)):
    stmt = (
        select(Item).options(selectinload(Item.photos), selectinload(Item.owner))
        .where(Item.owner_id == user.id).order_by(Item.created_at.desc(), Item.id.desc())
    )
    return [item_out(i, viewer_id=user.id) for i in db.scalars(stmt)]


@router.get("/requests", response_model=list[RequestOut])
def my_requests(db: Session = Depends(get_db), user: User = Depends(current_user)):
    stmt = (
        select(RentalRequest).options(selectinload(RentalRequest.requester))
        .where(RentalRequest.requester_id == user.id)
        .order_by(RentalRequest.created_at.desc(), RentalRequest.id.desc())
    )
    return [request_out(r, viewer_id=user.id) for r in db.scalars(stmt)]
