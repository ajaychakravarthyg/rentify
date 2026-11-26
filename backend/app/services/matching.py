"""Matching between 'wanted' requests and available items.

The core idea of Rentify: when someone posts a request, show them items
already listed nearby; when an owner lists an item, show them open requests
it could satisfy. Later this runs in a background worker and sends notifications.
"""
from geoalchemy2.functions import ST_DWithin
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Item, RentalRequest
from app.services.geo import distance_km, within_km

# Everything here is shown to other users, so only public (shifted) locations are used.


def items_for_request(db: Session, req: RentalRequest, lat: float, lng: float):
    stmt = (
        select(Item, distance_km(Item.public_location, lat, lng))
        .options(selectinload(Item.photos), selectinload(Item.owner))
        .where(Item.category == req.category)
        .where(within_km(Item.public_location, lat, lng, float(req.radius_km)))
        .order_by("distance_km")
        .limit(50)
    )
    if req.max_price_per_day is not None:
        stmt = stmt.where(Item.price_per_day <= req.max_price_per_day)
    return db.execute(stmt).all()


def requests_for_item(db: Session, item: Item, lat: float, lng: float):
    # Each request has its own radius, so compare against the request's radius.
    stmt = (
        select(RentalRequest, distance_km(RentalRequest.public_location, lat, lng))
        .options(selectinload(RentalRequest.requester))
        .where(RentalRequest.category == item.category)
        .where(ST_DWithin(RentalRequest.public_location, item.public_location, RentalRequest.radius_km * 1000))
        .order_by("distance_km")
        .limit(50)
    )
    return db.execute(stmt).all()
