from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Item, KycSubmission, RentalRequest, User
from app.schemas import ItemOut, KycOut, RequestOut, UserOut
from app.services import photos
from app.services.auth import onboarding_step, verification_step
from app.services.geo import point_to_dict


def get_or_404(db: Session, model, id_: int, what: str):
    obj = db.get(model, id_)
    if obj is None:
        raise HTTPException(404, f"{what} not found")
    return obj


def latest_kyc(db: Session, user: User) -> KycSubmission | None:
    return db.scalar(
        select(KycSubmission).where(KycSubmission.user_id == user.id)
        .order_by(KycSubmission.id.desc()).limit(1)
    )


def user_out(u: User, db: Session | None = None) -> UserOut:
    reason = None
    if db is not None and u.kyc_status == "rejected":
        k = latest_kyc(db, u)
        reason = k.rejection_reason if k else None
    return UserOut(
        id=u.id, name=u.name, email=u.email, phone=u.phone, phone_verified=u.phone_verified,
        city=u.city, area=u.area, bio=u.bio,
        avatar=photos.photo_url(u.avatar_filename) if u.avatar_filename else None,
        profile_completed=u.profile_completed, kyc_status=u.kyc_status, kyc_rejection_reason=reason,
        mode=u.mode, is_admin=u.is_admin, onboarding_step=onboarding_step(u),
        verification_step=verification_step(u), home_lat=u.home_lat, home_lng=u.home_lng,
    )


def kyc_out(k: KycSubmission) -> KycOut:
    return KycOut(
        id=k.id, doc_type=k.doc_type, doc_last4=k.doc_last4, name_on_doc=k.name_on_doc,
        status=k.status, rejection_reason=k.rejection_reason,
        submitted_at=k.submitted_at, reviewed_at=k.reviewed_at,
    )


def item_out(item: Item, dist: float | None = None, viewer_id: int | None = None) -> ItemOut:
    exact = viewer_id is not None and viewer_id == item.owner_id
    return ItemOut(
        id=item.id, owner_id=item.owner_id, owner_name=item.owner.name, title=item.title,
        description=item.description, category=item.category,
        price_per_day=item.price_per_day_paise // 100, deposit=item.deposit_paise // 100,
        owner_avatar=photos.photo_url(item.owner.avatar_filename) if item.owner.avatar_filename else None,
        owner_area=item.owner.area, owner_since=item.owner.created_at.date() if item.owner.created_at else None,
        location=point_to_dict(item.location if exact else item.public_location), area_name=item.area_name,
        photos=[photos.photo_url(p.filename) for p in item.photos], location_approximate=not exact,
        distance_km=round(dist, 2) if dist is not None else None,
    )


def request_out(r: RentalRequest, dist: float | None = None, viewer_id: int | None = None) -> RequestOut:
    exact = viewer_id is not None and viewer_id == r.requester_id
    return RequestOut(
        id=r.id, requester_id=r.requester_id, requester_name=r.requester.name, title=r.title,
        description=r.description, category=r.category,
        max_price_per_day=r.max_price_per_day_paise // 100 if r.max_price_per_day_paise is not None else None,
        location=point_to_dict(r.location if exact else r.public_location), location_approximate=not exact,
        radius_km=float(r.radius_km),
        area_name=r.area_name, needed_from=r.needed_from, needed_to=r.needed_to,
        distance_km=round(dist, 2) if dist is not None else None,
    )
