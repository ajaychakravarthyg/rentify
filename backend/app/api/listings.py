"""Listings (items for rent) and wanted requests."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.common import get_or_404 as _get_or_404
from app.api.common import item_out as _item_out
from app.api.common import request_out as _request_out
from app.config import settings
from app.db import get_db
from app.models import Item, ItemBlock, ItemPhoto, RentalRequest, User
from app.schemas import BlockIn, BlockOut, ItemCreate, ItemOut, RequestCreate, RequestOut
from app.services import matching, photos
from app.services.auth import current_user, verified_user
from app.services.geo import distance_km, make_point, point_to_dict, public_point, within_km
from app.services.ratelimit import rate_limit

router = APIRouter(prefix="/api", tags=["listings"])


# ---- items ----
@router.post("/items", response_model=ItemOut, status_code=201)
def create_item(body: ItemCreate, db: Session = Depends(get_db), user: User = Depends(verified_user)):
    data = body.model_dump(exclude={"location", "price_per_day", "deposit"})
    lat, lng = body.location.lat, body.location.lng
    item = Item(
        **data, owner_id=user.id, price_per_day_paise=body.price_per_day * 100, deposit_paise=body.deposit * 100,
        location=make_point(lat, lng), public_location=public_point(lat, lng),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _item_out(item, viewer_id=user.id)


# Public search: generous limit, mainly to slow down bulk scraping.
@router.get("/items", response_model=list[ItemOut], dependencies=[Depends(rate_limit("search", 120, 60))])
def search_items(
    lat: float, lng: float,
    radius_km: float = Query(5, gt=0, le=100),
    category: str | None = None,
    q: str | None = None,
    available_from: date | None = None,
    available_to: date | None = None,
    db: Session = Depends(get_db),
):
    stmt = (
        select(Item, distance_km(Item.public_location, lat, lng))
        .options(selectinload(Item.photos), selectinload(Item.owner))
        .where(within_km(Item.public_location, lat, lng, radius_km))
        .order_by("distance_km")
        .limit(100)
    )
    if category:
        stmt = stmt.where(Item.category == category)
    if q:
        stmt = stmt.where(Item.title.ilike(f"%{q}%"))
    if available_from:
        stmt = stmt.where(~matching.overlapping_block(available_from, available_to or available_from))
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


@router.post("/items/{item_id}/photos", response_model=ItemOut, status_code=201,
             dependencies=[Depends(rate_limit("upload", 30, 60))])
def upload_item_photo(
    item_id: int, file: UploadFile,
    db: Session = Depends(get_db), user: User = Depends(verified_user),
):
    item = _get_or_404(db, Item, item_id, "item")
    if item.owner_id != user.id:
        raise HTTPException(403, "not your item")
    if len(item.photos) >= settings.max_photos_per_item:
        raise HTTPException(400, f"at most {settings.max_photos_per_item} photos per item")
    name = photos.save_photo(file)
    item.photos.append(ItemPhoto(filename=name))
    db.commit()
    db.refresh(item)
    return _item_out(item, viewer_id=user.id)


@router.get("/items/{item_id}/matching-requests", response_model=list[RequestOut])
def item_matching_requests(item_id: int, db: Session = Depends(get_db)):
    item = _get_or_404(db, Item, item_id, "item")
    loc = point_to_dict(item.public_location)
    return [_request_out(r, d) for r, d in matching.requests_for_item(db, item, loc["lat"], loc["lng"])]


# ---- wanted requests ----
@router.post("/requests", response_model=RequestOut, status_code=201)
def create_request(body: RequestCreate, db: Session = Depends(get_db), user: User = Depends(verified_user)):
    data = body.model_dump(exclude={"location", "max_price_per_day"})
    lat, lng = body.location.lat, body.location.lng
    req = RentalRequest(
        max_price_per_day_paise=body.max_price_per_day * 100 if body.max_price_per_day is not None else None,
        **data, requester_id=user.id, location=make_point(lat, lng), public_location=public_point(lat, lng)
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return _request_out(req, viewer_id=user.id)


@router.get("/requests", response_model=list[RequestOut], dependencies=[Depends(rate_limit("search", 120, 60))])
def search_requests(
    lat: float, lng: float,
    radius_km: float = Query(10, gt=0, le=100),
    category: str | None = None,
    db: Session = Depends(get_db),
):
    stmt = (
        select(RentalRequest, distance_km(RentalRequest.public_location, lat, lng))
        .options(selectinload(RentalRequest.requester))
        .where(within_km(RentalRequest.public_location, lat, lng, radius_km))
        .order_by("distance_km")
        .limit(100)
    )
    if category:
        stmt = stmt.where(RentalRequest.category == category)
    return [_request_out(r, d) for r, d in db.execute(stmt).all()]


@router.get("/requests/{request_id}", response_model=RequestOut)
def get_request(request_id: int, db: Session = Depends(get_db)):
    return _request_out(_get_or_404(db, RentalRequest, request_id, "request"))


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
    loc = point_to_dict(req.public_location)
    return [_item_out(i, d) for i, d in matching.items_for_request(db, req, loc["lat"], loc["lng"])]


# ---- availability (blocked dates) ----
@router.get("/items/{item_id}/blocks", response_model=list[BlockOut])
def item_blocks(item_id: int, db: Session = Depends(get_db)):
    """Dates the item is unavailable (public: renters need it to pick dates)."""
    item = _get_or_404(db, Item, item_id, "item")
    today = date.today()
    return [BlockOut(id=b.id, start_date=b.start_date, end_date=b.end_date, reason=b.reason)
            for b in item.blocks if b.end_date >= today]


@router.post("/items/{item_id}/blocks", response_model=BlockOut, status_code=201)
def add_block(item_id: int, body: BlockIn, db: Session = Depends(get_db), user: User = Depends(verified_user)):
    item = _get_or_404(db, Item, item_id, "item")
    if item.owner_id != user.id:
        raise HTTPException(403, "not your item")
    if body.end_date < date.today():
        raise HTTPException(422, "those dates are in the past")
    block = ItemBlock(item_id=item.id, start_date=body.start_date, end_date=body.end_date, reason="owner")
    db.add(block)
    db.commit()
    db.refresh(block)
    return BlockOut(id=block.id, start_date=block.start_date, end_date=block.end_date, reason=block.reason)


@router.delete("/items/{item_id}/blocks/{block_id}", status_code=204)
def remove_block(item_id: int, block_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    block = db.get(ItemBlock, block_id)
    if block is None or block.item_id != item_id:
        raise HTTPException(404, "block not found")
    if block.item.owner_id != user.id:
        raise HTTPException(403, "not your item")
    if block.reason != "owner":
        raise HTTPException(409, "booked dates can't be removed here")
    db.delete(block)
    db.commit()
