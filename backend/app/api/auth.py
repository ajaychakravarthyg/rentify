from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.common import user_out
from app.config import settings
from app.db import get_db
from app.models import User
from app.schemas import (
    LoginIn,
    OtpRequestIn,
    OtpRequestOut,
    OtpSignupIn,
    OtpVerifyIn,
    OtpVerifyOut,
    RegisterIn,
    TokenOut,
    UserOut,
)
from app.services import otp
from app.services.auth import (
    create_signup_token,
    current_user,
    end_session,
    hash_password,
    read_signup_token,
    start_session,
    verify_password,
)
from app.services.ratelimit import rate_limit

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=TokenOut, status_code=201,
             dependencies=[Depends(rate_limit("register", 5, 60))])
def register(body: RegisterIn, response: Response, db: Session = Depends(get_db)):
    user = User(name=body.name.strip(), email=body.email.lower(), password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "an account with this email already exists") from None
    db.refresh(user)
    return TokenOut(access_token=start_session(response, user), user=user_out(user, db))


@router.post("/login", response_model=TokenOut,
             dependencies=[Depends(rate_limit("login", 10, 60)), Depends(rate_limit("login-hour", 50, 3600))])
def login(body: LoginIn, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "wrong email or password")
    return TokenOut(access_token=start_session(response, user), user=user_out(user, db))


@router.post("/logout", status_code=204)
def logout(response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Ends the session everywhere: bumping token_version invalidates every token issued so far."""
    user.token_version += 1
    db.commit()
    end_session(response)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return user_out(user, db)


# ---- phone OTP: request -> verify -> (new number) name + email ----
# Per-IP limits on top of the per-number ones: stops one client spraying SMS to many numbers.
OTP_REQUEST_LIMITS = [Depends(rate_limit("otp-request", 5, 60)), Depends(rate_limit("otp-request-hour", 20, 3600))]


@router.post("/otp/request", response_model=OtpRequestOut, dependencies=OTP_REQUEST_LIMITS)
def otp_request(body: OtpRequestIn, db: Session = Depends(get_db)):
    code = otp.issue(db, body.phone)
    return OtpRequestOut(resend_in=settings.otp_resend_seconds, dev_code=code if settings.otp_dev_mode else None)


@router.post("/otp/verify", response_model=OtpVerifyOut, dependencies=[Depends(rate_limit("otp-verify", 20, 60))])
def otp_verify(body: OtpVerifyIn, response: Response, db: Session = Depends(get_db)):
    otp.verify(db, body.phone, body.code)
    user = db.scalar(select(User).where(User.phone == body.phone))
    if user is None:
        return OtpVerifyOut(is_new=True, signup_token=create_signup_token(body.phone))
    if not user.phone_verified:
        user.phone_verified = True
        db.commit()
        db.refresh(user)
    return OtpVerifyOut(is_new=False, access_token=start_session(response, user), user=user_out(user, db))


@router.post("/otp/signup", response_model=TokenOut, status_code=201,
             dependencies=[Depends(rate_limit("otp-signup", 5, 60))])
def otp_signup(body: OtpSignupIn, response: Response, db: Session = Depends(get_db)):
    phone = read_signup_token(body.signup_token)
    user = User(name=body.name.strip(), email=body.email.lower(), phone=phone, phone_verified=True)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        taken = db.scalar(select(User).where(User.phone == phone))
        raise HTTPException(409, "this number already has an account, please log in" if taken
                            else "an account with this email already exists") from None
    db.refresh(user)
    return TokenOut(access_token=start_session(response, user), user=user_out(user, db))
