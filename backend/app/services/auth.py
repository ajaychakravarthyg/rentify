from datetime import UTC, datetime, timedelta

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import User

ALGORITHM = "HS256"
_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str | None) -> bool:
    if not hashed:  # phone-only account
        return False
    return bcrypt.checkpw(password.encode(), hashed.encode())


def create_token(user_id: int) -> str:
    exp = datetime.now(UTC) + timedelta(minutes=settings.jwt_expire_minutes)
    return jwt.encode({"sub": str(user_id), "exp": exp, "purpose": "access"}, settings.jwt_secret, algorithm=ALGORITHM)


def create_signup_token(phone: str) -> str:
    """Proves the phone was OTP-verified; only usable to finish sign-up, for 15 minutes."""
    exp = datetime.now(UTC) + timedelta(minutes=15)
    return jwt.encode({"phone": phone, "exp": exp, "purpose": "signup"}, settings.jwt_secret, algorithm=ALGORITHM)


def read_signup_token(token: str) -> str:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        raise HTTPException(400, "sign-up session expired, please verify your number again") from None
    if payload.get("purpose") != "signup" or "phone" not in payload:
        raise HTTPException(400, "invalid sign-up session")
    return payload["phone"]


def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(
        status.HTTP_401_UNAUTHORIZED, "not logged in", headers={"WWW-Authenticate": "Bearer"}
    )
    if creds is None:
        raise unauthorized
    try:
        payload = jwt.decode(creds.credentials, settings.jwt_secret, algorithms=[ALGORITHM])
        if payload.get("purpose") != "access":
            raise unauthorized
        user = db.get(User, int(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorized from None
    if user is None:
        raise unauthorized
    return user


def onboarding_step(user: User) -> str:
    if not user.profile_completed:
        return "profile"
    if user.kyc_status in ("none", "rejected"):
        return "kyc"
    if user.kyc_status == "pending":
        return "kyc_pending"
    if user.mode is None:
        return "mode"
    return "done"


def verified_user(user: User = Depends(current_user)) -> User:
    """Posting, listing and contacting others needs a finished profile and approved KYC."""
    if onboarding_step(user) not in ("mode", "done"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "complete your profile and KYC first")
    return user


def admin_user(user: User = Depends(current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "admins only")
    return user
