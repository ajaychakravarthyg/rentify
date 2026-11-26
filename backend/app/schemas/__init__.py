from datetime import date

from pydantic import BaseModel, EmailStr, Field, model_validator


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)  # bcrypt limit is 72 bytes


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    email: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class GeoPoint(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class ItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str = Field(min_length=1, max_length=60)
    price_per_day: float = Field(gt=0)
    deposit: float = Field(ge=0, default=0)
    location: GeoPoint
    area_name: str = ""


class ItemOut(BaseModel):
    id: int
    owner_id: int
    owner_name: str
    title: str
    description: str
    category: str
    price_per_day: float
    deposit: float
    location: GeoPoint
    area_name: str
    photos: list[str]
    distance_km: float | None = None


class RequestCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    category: str = Field(min_length=1, max_length=60)
    max_price_per_day: float | None = Field(default=None, gt=0)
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
    max_price_per_day: float | None
    location: GeoPoint
    radius_km: float
    area_name: str
    needed_from: date | None
    needed_to: date | None
    distance_km: float | None = None
