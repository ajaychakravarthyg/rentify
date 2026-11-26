from datetime import date, datetime

from geoalchemy2 import Geography
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

Point = Geography(geometry_type="POINT", srid=4326)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    # Null for accounts created with phone OTP (no password).
    password_hash: Mapped[str | None] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    # Profile (onboarding step 1)
    phone: Mapped[str | None] = mapped_column(String(15), unique=True)
    phone_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    city: Mapped[str] = mapped_column(String(100), default="", server_default=text("''"))
    area: Mapped[str] = mapped_column(String(100), default="", server_default=text("''"))
    bio: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    avatar_filename: Mapped[str | None] = mapped_column(String(100))
    # Where the user usually is (detected or picked). Private: only used to centre their own map.
    home_lat: Mapped[float | None] = mapped_column(Float)
    home_lng: Mapped[float | None] = mapped_column(Float)
    profile_completed: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))

    # KYC (step 2): none -> pending -> verified | rejected
    kyc_status: Mapped[str] = mapped_column(String(20), default="none", server_default=text("'none'"))

    # Role (step 3): renter | owner. Users can switch any time after onboarding.
    mode: Mapped[str | None] = mapped_column(String(10))

    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))

    # Bumped on logout-everywhere / password or phone change: every older session stops working.
    token_version: Mapped[int] = mapped_column(default=0, server_default=text("0"))


class OtpCode(Base):
    """A one-time login code. Only an HMAC of the code is stored."""

    __tablename__ = "otp_codes"

    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str] = mapped_column(String(15), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(default=0)
    consumed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)


class KycSubmission(Base):
    """One KYC attempt. Only the last 4 digits of the ID number are ever stored."""

    __tablename__ = "kyc_submissions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    doc_type: Mapped[str] = mapped_column(String(20))
    doc_last4: Mapped[str] = mapped_column(String(4))
    name_on_doc: Mapped[str] = mapped_column(String(120))
    dob: Mapped[date] = mapped_column(Date)
    doc_front_filename: Mapped[str] = mapped_column(String(100))
    selfie_filename: Mapped[str] = mapped_column(String(100))
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))

    user: Mapped[User] = relationship(foreign_keys=[user_id])


class Item(Base):
    """Something an owner offers for rent."""

    __tablename__ = "items"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(60), index=True)
    # Money is stored as integer paise (never floats). The API speaks whole rupees.
    price_per_day_paise: Mapped[int] = mapped_column(BigInteger)
    deposit_paise: Mapped[int] = mapped_column(BigInteger, default=0, server_default=text("0"))
    # Exact spot: private to the owner (shared after a booking). Never used in public queries.
    location = mapped_column(Point, nullable=False)
    # Randomly shifted 150-400 m, fixed at creation. All public search/map/distance uses this.
    public_location = mapped_column(Point, nullable=False)
    area_name: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    owner: Mapped[User] = relationship()
    photos: Mapped[list["ItemPhoto"]] = relationship(
        back_populates="item", cascade="all, delete-orphan", order_by="ItemPhoto.id"
    )
    blocks: Mapped[list["ItemBlock"]] = relationship(
        back_populates="item", cascade="all, delete-orphan", order_by="ItemBlock.start_date"
    )


class ItemBlock(Base):
    """Dates an item can't be rented (owner blocked them; later also confirmed bookings).
    Inclusive range: start_date..end_date."""

    __tablename__ = "item_blocks"
    __table_args__ = (CheckConstraint("end_date >= start_date", name="ck_item_blocks_order"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id", ondelete="CASCADE"), index=True)
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    reason: Mapped[str] = mapped_column(String(20), default="owner", server_default=text("'owner'"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    item: Mapped["Item"] = relationship(back_populates="blocks")


class ItemPhoto(Base):
    __tablename__ = "item_photos"

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id", ondelete="CASCADE"), index=True)
    filename: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    item: Mapped[Item] = relationship(back_populates="photos")


class RentalRequest(Base):
    """A 'wanted' post: someone needs an item in a given area and date range."""

    __tablename__ = "rental_requests"

    id: Mapped[int] = mapped_column(primary_key=True)
    requester_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(60), index=True)
    max_price_per_day_paise: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    location = mapped_column(Point, nullable=False)          # private
    public_location = mapped_column(Point, nullable=False)   # shifted, used publicly
    radius_km: Mapped[float] = mapped_column(Numeric(6, 2), default=5)
    area_name: Mapped[str] = mapped_column(String(200), default="")
    needed_from: Mapped[date | None] = mapped_column(Date, nullable=True)
    needed_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    requester: Mapped[User] = relationship()
