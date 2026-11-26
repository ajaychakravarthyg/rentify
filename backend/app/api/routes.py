from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Item, RentalRequest, User
from app.schemas import (
    ItemCreate, ItemOut, RequestCreate, RequestOut, UserCreate, UserOut,
)
from app.services import matching
from app.services.geo import distance_km, make_point, point_to_dict, within_km

router = APIRouter(prefix="/api")


def _item_out(item: Item, dist: float | None = None) -> ItemOut:
    return ItemOut(
        id=item.id, owner_id=item.owner_id, title=item.title,
        description=item.description, category=item.category,
        price_per_day=float(item.price_per_day), deposit=float(item.deposit),
        location=point_to_dict(item.location), area_name=item.area_name,
        distance_km=round(dist, 2) if dist is not None else None,
    )


def _request_out(r: RentalRequest, dist: float | None = None) -> RequestOut:
    return RequestOut(
        id=r.id, requester_id=r.requester_id, title=r.title,
        description=r.description, category=r.category,
        max_price_per_day=float(r.max_price_per_day) if r.max_price_per_day is not None else None,
        location=point_to_dict(r.location), radius_km=float(r.radius_km),
        area_name=r.area_name, needed_from=r.needed_from, needed_to=r.needed_to,
        distance_km=round(dist, 2) if dist is not None else None,
    )


# ---- users (temporary: replace with real auth) ----
@router.post("/users", response_model=UserOut, status_code=201)
def create_user(body: UserCreate, db: Session = Depends(get_db)):
    user = User(name=body.name, email=body.email)
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserOut(id=user.id, name=user.name, email=user.email)


# ---- items ----
@router.post("/items", response_model=ItemOut, status_code=201)
def create_item(body: ItemCreate, db: Session = Depends(get_db)):
    if not db.get(User, body.owner_id):
        raise HTTPException(404, "owner not found")
    data = body.model_dump(exclude={"location"})
    item = Item(**data, location=make_point(body.location.lat, body.location.lng))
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
        .where(within_km(Item.location, lat, lng, radius_km))
        .order_by("distance_km")
        .limit(100)
    )
    if category:
        stmt = stmt.where(Item.category == category)
    if q:
        stmt = stmt.where(Item.title.ilike(f"%{q}%"))
    return [_item_out(i, d) for i, d in db.execute(stmt).all()]


@router.get("/items/{item_id}/matching-requests", response_model=list[RequestOut])
def item_matching_requests(item_id: int, db: Session = Depends(get_db)):
    item = db.get(Item, item_id) or _404("item")
    loc = point_to_dict(item.location)
    return [_request_out(r, d) for r, d in matching.requests_for_item(db, item, loc["lat"], loc["lng"])]


# ---- wanted requests ----
@router.post("/requests", response_model=RequestOut, status_code=201)
def create_request(body: RequestCreate, db: Session = Depends(get_db)):
    if not db.get(User, body.requester_id):
        raise HTTPException(404, "requester not found")
    data = body.model_dump(exclude={"location"})
    req = RentalRequest(**data, location=make_point(body.location.lat, body.location.lng))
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
        .where(within_km(RentalRequest.location, lat, lng, radius_km))
        .order_by("distance_km")
        .limit(100)
    )
    if category:
        stmt = stmt.where(RentalRequest.category == category)
    return [_request_out(r, d) for r, d in db.execute(stmt).all()]


@router.get("/requests/{request_id}/matching-items", response_model=list[ItemOut])
def request_matching_items(request_id: int, db: Session = Depends(get_db)):
    req = db.get(RentalRequest, request_id) or _404("request")
    loc = point_to_dict(req.location)
    return [_item_out(i, d) for i, d in matching.items_for_request(db, req, loc["lat"], loc["lng"])]


def _404(what: str):
    raise HTTPException(404, f"{what} not found")
