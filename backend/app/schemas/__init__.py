import re
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)  # bcrypt limit is 72 bytes


class LoginIn(BaseModel):
    email: EmailStr
    password: str


def normalise_indian_mobile(v: str) -> str:
    digits = re.sub(r"[\s-]", "", v).removeprefix("+91")
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise ValueError("enter a valid 10-digit Indian mobile number")
    return digits


class OtpRequestIn(BaseModel):
    phone: str

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        return normalise_indian_mobile(v)


class OtpRequestOut(BaseModel):
    sent: bool = True
    resend_in: int
    dev_code: str | None = None  # only when OTP_DEV_MODE is on


class OtpVerifyIn(OtpRequestIn):
    code: str = Field(pattern=r"^\d{6}$")


class OtpSignupIn(BaseModel):
    signup_token: str
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr


Mode = Literal["renter", "owner"]
KycStatus = Literal["none", "pending", "verified", "rejected"]
OnboardingStep = Literal["mode", "done"]
VerificationStep = Literal["profile", "kyc", "kyc_pending", "verified"]


class UserOut(BaseModel):
    """The logged-in user, including where they are in onboarding."""
    id: int
    name: str
    email: str
    phone: str | None
    phone_verified: bool
    city: str
    area: str
    bio: str
    avatar: str | None
    profile_completed: bool
    kyc_status: KycStatus
    kyc_rejection_reason: str | None = None
    mode: Mode | None
    is_admin: bool
    onboarding_step: OnboardingStep
    verification_step: VerificationStep
    home_lat: float | None = None
    home_lng: float | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class OtpVerifyOut(BaseModel):
    """Existing user: access_token + user. New number: is_new + signup_token for the name/email step."""
    is_new: bool
    access_token: str | None = None
    user: UserOut | None = None
    signup_token: str | None = None


class ProfileIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str | None = None  # ignored once the phone is OTP-verified
    city: str = Field(min_length=2, max_length=100)
    area: str = Field(min_length=2, max_length=100)
    bio: str = Field(default="", max_length=500)

    @field_validator("phone")
    @classmethod
    def _indian_mobile(cls, v: str | None) -> str | None:
        return None if v is None else normalise_indian_mobile(v)

    @field_validator("name", "city", "area", "bio")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()


class ModeIn(BaseModel):
    mode: Mode


class LocationIn(BaseModel):
    """Auto-detected or typed. Coordinates are optional (manual entry has none)."""
    city: str = Field(min_length=2, max_length=100)
    area: str = Field(default="", max_length=100)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("city", "area")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()


DocType = Literal["aadhaar", "pan", "driving_licence", "passport"]

# Format checks only; real verification needs a KYC provider (DigiLocker, etc.).
DOC_PATTERNS: dict[str, str] = {
    "aadhaar": r"[2-9]\d{11}",
    "pan": r"[A-Z]{5}\d{4}[A-Z]",
    "driving_licence": r"[A-Z]{2}\d{2}[0-9A-Z]{9,13}",
    "passport": r"[A-Z]\d{7}",
}


def normalise_doc_number(doc_type: str, raw: str) -> str:
    value = re.sub(r"[\s-]", "", raw).upper()
    if not re.fullmatch(DOC_PATTERNS[doc_type], value):
        raise ValueError(f"that doesn't look like a valid {doc_type.replace('_', ' ')} number")
    return value


class KycOut(BaseModel):
    id: int
    doc_type: DocType
    doc_last4: str
    name_on_doc: str
    status: KycStatus
    rejection_reason: str | None
    submitted_at: datetime
    reviewed_at: datetime | None


class AdminKycOut(KycOut):
    user_id: int
    user_name: str
    user_email: str
    dob: date


class KycRejectIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class GeoPoint(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class ItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str = Field(min_length=1, max_length=60)
    price_per_day: int = Field(gt=0, le=1_000_000, description="whole rupees")
    deposit: int = Field(ge=0, le=10_000_000, default=0, description="whole rupees")
    location: GeoPoint
    area_name: str = ""


class ItemOut(BaseModel):
    id: int
    owner_id: int
    owner_name: str
    title: str
    description: str
    category: str
    price_per_day: int
    deposit: int
    owner_avatar: str | None = None
    owner_area: str = ""
    owner_since: date | None = None
    location: GeoPoint
    area_name: str
    photos: list[str]
    location_approximate: bool = True  # false only for the owner's own items
    distance_km: float | None = None


class RequestCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str = Field(min_length=1, max_length=60)
    max_price_per_day: int | None = Field(default=None, gt=0, le=1_000_000)
    location: GeoPoint
    radius_km: float = Field(gt=0, le=100, default=5)
    area_name: str = ""
    needed_from: date | None = None
    needed_to: date | None = None

    @model_validator(mode="after")
    def _dates_in_order(self):
        if self.needed_from and self.needed_to and self.needed_to < self.needed_from:
            raise ValueError("needed_to must be on or after needed_from")
        return self


class RequestOut(BaseModel):
    id: int
    requester_id: int
    requester_name: str
    title: str
    description: str
    category: str
    max_price_per_day: int | None
    location: GeoPoint
    radius_km: float
    area_name: str
    needed_from: date | None
    needed_to: date | None
    location_approximate: bool = True
    distance_km: float | None = None


class BlockIn(BaseModel):
    start_date: date
    end_date: date

    @model_validator(mode="after")
    def _order(self):
        if self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        if (self.end_date - self.start_date).days > 366:
            raise ValueError("block at most one year at a time")
        return self


class BlockOut(BlockIn):
    id: int
    reason: str
