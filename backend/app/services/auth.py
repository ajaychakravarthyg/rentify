from datetime import UTC, datetime, timedelta

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, Response, status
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


SESSION_COOKIE = "rentify_session"
CSRF_HEADER = "X-Rentify-CSRF"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def create_token(user: User) -> str:
    exp = datetime.now(UTC) + timedelta(minutes=settings.jwt_expire_minutes)
    claims = {"sub": str(user.id), "ver": user.token_version, "exp": exp, "purpose": "access"}
    return jwt.encode(claims, settings.jwt_secret, algorithm=ALGORITHM)


def start_session(response: Response, user: User) -> str:
    """Browser session in an httpOnly cookie (JavaScript can't read it, so XSS can't steal it).
    The token is also returned in the body for non-browser clients using Bearer auth."""
    token = create_token(user)
    response.set_cookie(
        SESSION_COOKIE, token, max_age=settings.jwt_expire_minutes * 60, path="/",
        httponly=True, samesite="lax", secure=settings.environment == "production",
    )
    return token


def end_session(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/")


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
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(
        status.HTTP_401_UNAUTHORIZED, "not logged in", headers={"WWW-Authenticate": "Bearer"}
    )
    if creds is not None:
        token = creds.credentials
    else:
        token = request.cookies.get(SESSION_COOKIE)
        if token is None:
            raise unauthorized
        # CSRF: browsers attach cookies automatically, so state-changing requests must also
        # carry a custom header, which other sites can't add (CORS preflight blocks them).
        if request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != "1":
            raise HTTPException(status.HTTP_403_FORBIDDEN, "missing CSRF header")
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[ALGORITHM])
        if payload.get("purpose") != "access":
            raise unauthorized
        user = db.get(User, int(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorized from None
    # Revoked by logout (or any token_version bump)?
    if user is None or payload.get("ver", 0) != user.token_version:
        raise unauthorized
    return user


def onboarding_step(user: User) -> str:
    """Getting into the app only needs a role (location is optional). No ID check up front."""
    return "mode" if user.mode is None else "done"


def verification_step(user: User) -> str:
    """Asked for only when the user posts or rents: profile details -> KYC -> admin review."""
    if not user.profile_completed:
        return "profile"
    if user.kyc_status in ("none", "rejected"):
        return "kyc"
    if user.kyc_status == "pending":
        return "kyc_pending"
    return "verified"


def verified_user(user: User = Depends(current_user)) -> User:
    """Posting items/requests (and later booking) needs a complete profile and approved KYC.
    Browsing never does. The structured error lets the app send the user to verification."""
    step = verification_step(user)
    if step != "verified":
        raise HTTPException(status.HTTP_403_FORBIDDEN, {
            "code": "verification_required",
            "verification_step": step,
            "message": "Verify your ID to post or rent on Rentify",
        })
    return user


def admin_user(user: User = Depends(current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "admins only")
    return user
