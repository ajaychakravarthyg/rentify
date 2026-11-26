from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.db import get_db
from app.models import Item, ItemPhoto, RentalRequest, User
from app.schemas import (
    ItemCreate, ItemOut, LoginIn, RegisterIn, RequestCreate, RequestOut, TokenOut, UserOut,
)
from app.services import matching, photos
from app.services.auth import create_token, current_user, hash_password, verify_password
from app.services.geo import distance_km, make_point, point_to_dict, within_km

router = APIRouter(prefix="/api")


def _user_out(u: User) -> UserOut:
    return UserOut(id=u.id, name=u.name, email=u.email)


def _item_out(item: Item, dist: float | None = None) -> ItemOut:
    return ItemOut(
        id=item.id, owner_id=item.owner_id, owner_name=item.owner.name, title=item.title,
        description=item.description, category=item.category,
        price_per_day=float(item.price_per_day), deposit=float(item.deposit),
        location=point_to_dict(item.location), area_name=item.area_name,
        photos=[photos.photo_url(p.filename) for p in item.photos],
        distance_km=round(dist, 2) if dist is not None else None,
    )


def _request_out(r: RentalRequest, dist: float | None = None) -> RequestOut:
    return RequestOut(
        id=r.id, requester_id=r.requester_id, requester_name=r.requester.name, title=r.title,
        description=r.description, category=r.category,
        max_price_per_day=float(r.max_price_per_day) if r.max_price_per_day is not None else None,
        location=point_to_dict(r.location), radius_km=float(r.radius_km),
        area_name=r.area_name, needed_from=r.needed_from, needed_to=r.needed_to,
        distance_km=round(dist, 2) if dist is not None else None,
    )


def _get_or_404(db: Session, model, id_: int, what: str):
    obj = db.get(model, id_)
    if obj is None:
        raise HTTPException(404, f"{what} not found")
    return obj


# ---- auth ----
@router.post("/auth/register", response_model=TokenOut, status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    user = User(name=body.name, email=body.email.lower(), password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "an account with this email already exists")
    db.refresh(user)
    return TokenOut(access_token=create_token(user.id), user=_user_out(user))


@router.post("/auth/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "wrong email or password")
    return TokenOut(access_token=create_token(user.id), user=_user_out(user))


@router.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return _user_out(user)


# ---- the logged-in user's own posts (owner mode / renter mode dashboards) ----
@router.get("/me/items", response_model=list[ItemOut])
def my_items(db: Session = Depends(get_db), user: User = Depends(current_user)):
    stmt = (
        select(Item).options(selectinload(Item.photos), selectinload(Item.owner))
        .where(Item.owner_id == user.id).order_by(Item.created_at.desc(), Item.id.desc())
    )
    return [_item_out(i) for i in db.scalars(stmt)]


@router.get("/me/requests", response_model=list[RequestOut])
def my_requests(db: Session = Depends(get_db), user: User = Depends(current_user)):
    stmt = (
        select(RentalRequest).options(selectinload(RentalRequest.requester))
        .where(RentalRequest.requester_id == user.id)
        .order_by(RentalRequest.created_at.desc(), RentalRequest.id.desc())
    )
    return [_request_out(r) for r in db.scalars(stmt)]


# ---- items ----
@router.post("/items", response_model=ItemOut, status_code=201)
def create_item(body: ItemCreate, db: Session = Depends(get_db), user: User = Depends(current_user)):
    data = body.model_dump(exclude={"location"})
    item = Item(**data, owner_id=user.id, location=make_point(body.location.lat, body.location.lng))
    db.add(item)
    db.commit()
    db.refresh(item)
    return _item_out(item)


@router.get("/items", response_model=list[ItemOut])
def search_items(
    lat: float, lng: float,
    radius_km: float = Query(5, gt=0, le=100),
    category: str | None = None,
    q: str | None = None,
    db: Session = Depends(get_db),
):
    stmt = (
        select(Item, distance_km(Item.location, lat, lng))
        .options(selectinload(Item.photos), selectinload(Item.owner))
        .where(within_km(Item.location, lat, lng, radius_km))
        .order_by("distance_km")
        .limit(100)
    )
    if category:
        stmt = stmt.where(Item.category == category)
    if q:
        stmt = stmt.where(Item.title.ilike(f"%{q}%"))
    return [_item_out(i, d) for i, d in db.execute(stmt).all()]


@router.get("/items/{item_id}", response_model=ItemOut)
def get_item(item_id: int, db: Session = Depends(get_db)):
    return _item_out(_get_or_404(db, Item, item_id, "item"))


@router.delete("/items/{item_id}", status_code=204)
def delete_item(item_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _get_or_404(db, Item, item_id, "item")
    if item.owner_id != user.id:
        raise HTTPException(403, "not your item")
    files = [p.filename for p in item.photos]
    db.delete(item)
    db.commit()
    for f in files:
        photos.delete_photo_file(f)


@router.post("/items/{item_id}/photos", response_model=ItemOut, status_code=201)
async def upload_item_photo(
    item_id: int, file: UploadFile,
    db: Session = Depends(get_db), user: User = Depends(current_user),
):
    item = _get_or_404(db, Item, item_id, "item")
    if item.owner_id != user.id:
        raise HTTPException(403, "not your item")
    if len(item.photos) >= settings.max_photos_per_item:
        raise HTTPException(400, f"at most {settings.max_photos_per_item} photos per item")
    name = await photos.save_photo(file)
    item.photos.append(ItemPhoto(filename=name))
    db.commit()
    db.refresh(item)
    return _item_out(item)


@router.get("/items/{item_id}/matching-requests", response_model=list[RequestOut])
def item_matching_requests(item_id: int, db: Session = Depends(get_db)):
    item = _get_or_404(db, Item, item_id, "item")
    loc = point_to_dict(item.location)
    return [_request_out(r, d) for r, d in matching.requests_for_item(db, item, loc["lat"], loc["lng"])]


# ---- wanted requests ----
@router.post("/requests", response_model=RequestOut, status_code=201)
def create_request(body: RequestCreate, db: Session = Depends(get_db), user: User = Depends(current_user)):
    data = body.model_dump(exclude={"location"})
    req = RentalRequest(**data, requester_id=user.id, location=make_point(body.location.lat, body.location.lng))
    db.add(req)
    db.commit()
    db.refresh(req)
    return _request_out(req)


@router.get("/requests", response_model=list[RequestOut])
def search_requests(
    lat: float, lng: float,
    radius_km: float = Query(10, gt=0, le=100),
    category: str | None = None,
    db: Session = Depends(get_db),
):
    stmt = (
        select(RentalRequest, distance_km(RentalRequest.location, lat, lng))
        .options(selectinload(RentalRequest.requester))
        .where(within_km(RentalRequest.location, lat, lng, radius_km))
        .order_by("distance_km")
        .limit(100)
    )
    if category:
        stmt = stmt.where(RentalRequest.category == category)
    return [_request_out(r, d) for r, d in db.execute(stmt).all()]


@router.delete("/requests/{request_id}", status_code=204)
def delete_request(request_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    req = _get_or_404(db, RentalRequest, request_id, "request")
    if req.requester_id != user.id:
        raise HTTPException(403, "not your request")
    db.delete(req)
    db.commit()


@router.get("/requests/{request_id}/matching-items", response_model=list[ItemOut])
def request_matching_items(request_id: int, db: Session = Depends(get_db)):
    req = _get_or_404(db, RentalRequest, request_id, "request")
    loc = point_to_dict(req.location)
    return [_item_out(i, d) for i, d in matching.items_for_request(db, req, loc["lat"], loc["lng"])]
