"""KYC review for admins."""
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.common import get_or_404
from app.db import get_db
from app.models import KycSubmission, User
from app.schemas import AdminKycOut, KycRejectIn
from app.services import photos
from app.services.auth import admin_user

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _out(k: KycSubmission) -> AdminKycOut:
    return AdminKycOut(
        id=k.id, doc_type=k.doc_type, doc_last4=k.doc_last4, name_on_doc=k.name_on_doc,
        status=k.status, rejection_reason=k.rejection_reason, submitted_at=k.submitted_at,
        reviewed_at=k.reviewed_at, user_id=k.user_id, user_name=k.user.name,
        user_email=k.user.email, dob=k.dob,
    )


@router.get("/kyc", response_model=list[AdminKycOut])
def list_kyc(
    status: Literal["pending", "verified", "rejected"] = "pending",
    db: Session = Depends(get_db), _: User = Depends(admin_user),
):
    stmt = (
        select(KycSubmission).options(selectinload(KycSubmission.user))
        .where(KycSubmission.status == status).order_by(KycSubmission.submitted_at)
    )
    return [_out(k) for k in db.scalars(stmt)]


@router.get("/kyc/{kyc_id}/file/{which}")
def kyc_file(
    kyc_id: int, which: Literal["doc_front", "selfie"],
    db: Session = Depends(get_db), _: User = Depends(admin_user),
):
    k = get_or_404(db, KycSubmission, kyc_id, "KYC submission")
    name = k.doc_front_filename if which == "doc_front" else k.selfie_filename
    # Private: never cache in shared caches.
    return FileResponse(photos.kyc_root() / name, headers={"Cache-Control": "private, no-store"})


def _review(db: Session, kyc_id: int, admin: User, status: str, reason: str | None) -> AdminKycOut:
    k = get_or_404(db, KycSubmission, kyc_id, "KYC submission")
    if k.user_id == admin.id:
        raise HTTPException(403, "you can't review your own KYC")
    if k.status != "pending":
        raise HTTPException(409, f"already {k.status}")
    k.status, k.rejection_reason = status, reason
    k.reviewed_at, k.reviewed_by = datetime.now(UTC), admin.id
    k.user.kyc_status = status
    db.commit()
    db.refresh(k)
    return _out(k)


@router.post("/kyc/{kyc_id}/approve", response_model=AdminKycOut)
def approve(kyc_id: int, db: Session = Depends(get_db), admin: User = Depends(admin_user)):
    return _review(db, kyc_id, admin, "verified", None)


@router.post("/kyc/{kyc_id}/reject", response_model=AdminKycOut)
def reject(kyc_id: int, body: KycRejectIn, db: Session = Depends(get_db), admin: User = Depends(admin_user)):
    return _review(db, kyc_id, admin, "rejected", body.reason)
