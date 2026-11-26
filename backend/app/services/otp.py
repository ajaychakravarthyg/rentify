import hashlib
import hmac
import logging
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import OtpCode

log = logging.getLogger("rentify.otp")


def _hash(phone: str, code: str) -> str:
    return hmac.new(settings.jwt_secret.encode(), f"{phone}:{code}".encode(), hashlib.sha256).hexdigest()


def send_sms(phone: str, code: str) -> None:
    """Swap this for an SMS provider (MSG91, Twilio, Gupshup…) before going live."""
    if settings.otp_dev_mode:
        log.warning("DEV OTP for +91%s: %s", phone, code)
    else:
        log.info("OTP issued for +91%s (no SMS provider configured)", phone[-4:].rjust(10, "*"))


def issue(db: Session, phone: str) -> str:
    now = datetime.now(UTC)
    last = db.scalar(select(OtpCode).where(OtpCode.phone == phone).order_by(OtpCode.id.desc()).limit(1))
    if last and (now - last.created_at).total_seconds() < settings.otp_resend_seconds:
        wait = settings.otp_resend_seconds - int((now - last.created_at).total_seconds())
        raise HTTPException(429, f"please wait {wait}s before requesting another code")
    recent = db.scalar(select(func.count()).select_from(OtpCode).where(
        OtpCode.phone == phone, OtpCode.created_at > now - timedelta(hours=1)))
    if recent >= settings.otp_max_per_hour:
        raise HTTPException(429, "too many codes requested for this number, try again later")

    code = f"{secrets.randbelow(10**6):06d}"
    # Any older unused code for this number stops working.
    for old in db.scalars(select(OtpCode).where(OtpCode.phone == phone, OtpCode.consumed.is_(False))):
        old.consumed = True
    db.add(OtpCode(phone=phone, code_hash=_hash(phone, code),
                   expires_at=now + timedelta(seconds=settings.otp_ttl_seconds)))
    db.commit()
    send_sms(phone, code)
    return code


def verify(db: Session, phone: str, code: str) -> None:
    otp = db.scalar(select(OtpCode).where(OtpCode.phone == phone, OtpCode.consumed.is_(False))
                    .order_by(OtpCode.id.desc()).limit(1))
    if otp is None or otp.expires_at < datetime.now(UTC):
        raise HTTPException(400, "code expired, please request a new one")
    if otp.attempts >= settings.otp_max_attempts:
        raise HTTPException(429, "too many wrong attempts, please request a new code")
    if not hmac.compare_digest(otp.code_hash, _hash(phone, code)):
        otp.attempts += 1
        db.commit()
        left = settings.otp_max_attempts - otp.attempts
        raise HTTPException(400, f"incorrect code, {left} {'try' if left == 1 else 'tries'} left")
    otp.consumed = True
    db.commit()
