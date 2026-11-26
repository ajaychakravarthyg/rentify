"""Matching between 'wanted' requests and available items.

The core idea of Rentify: when someone posts a request, show them items
already listed nearby; when an owner lists an item, show them open requests
it could satisfy. Later this runs in a background worker and sends notifications.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Item, RentalRequest
from app.services.geo import distance_km, within_km
from geoalchemy2.functions import ST_DWithin


def items_for_request(db: Session, req: RentalRequest, lat: float, lng: float):
    stmt = (
        select(Item, distance_km(Item.location, lat, lng))
        .options(selectinload(Item.photos), selectinload(Item.owner))
        .where(Item.category == req.category)
        .where(within_km(Item.location, lat, lng, float(req.radius_km)))
        .order_by("distance_km")
        .limit(50)
    )
    if req.max_price_per_day is not None:
        stmt = stmt.where(Item.price_per_day <= req.max_price_per_day)
    return db.execute(stmt).all()


def requests_for_item(db: Session, item: Item, lat: float, lng: float):
    # Each request has its own radius, so compare against the request's radius.
    stmt = (
        select(RentalRequest, distance_km(RentalRequest.location, lat, lng))
        .options(selectinload(RentalRequest.requester))
        .where(RentalRequest.category == item.category)
        .where(ST_DWithin(RentalRequest.location, item.location, RentalRequest.radius_km * 1000))
        .order_by("distance_km")
        .limit(50)
    )
    return db.execute(stmt).all()
