from datetime import date

from pydantic import BaseModel, Field


class UserCreate(BaseModel):
    name: str
    email: str


class UserOut(UserCreate):
    id: int


class GeoPoint(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class ItemCreate(BaseModel):
    owner_id: int
    title: str
    description: str = ""
    category: str
    price_per_day: float = Field(gt=0)
    deposit: float = Field(ge=0, default=0)
    location: GeoPoint
    area_name: str = ""


class ItemOut(BaseModel):
    id: int
    owner_id: int
    title: str
    description: str
    category: str
    price_per_day: float
    deposit: float
    location: GeoPoint
    area_name: str
    distance_km: float | None = None


class RequestCreate(BaseModel):
    requester_id: int
    title: str
    description: str = ""
    category: str
    max_price_per_day: float | None = None
    location: GeoPoint
    radius_km: float = Field(gt=0, le=100, default=5)
    area_name: str = ""
    needed_from: date | None = None
    needed_to: date | None = None


class RequestOut(BaseModel):
    id: int
    requester_id: int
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
