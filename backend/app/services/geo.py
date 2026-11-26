from geoalchemy2 import Geography
from geoalchemy2.functions import ST_Distance, ST_DWithin
from geoalchemy2.shape import to_shape
from sqlalchemy import func


def make_point(lat: float, lng: float):
    """Build a geography point. Note PostGIS order is (lng, lat)."""
    return func.ST_SetSRID(func.ST_MakePoint(lng, lat), 4326).cast(Geography)


def within_km(column, lat: float, lng: float, km: float):
    return ST_DWithin(column, make_point(lat, lng), km * 1000)


def distance_km(column, lat: float, lng: float):
    return (ST_Distance(column, make_point(lat, lng)) / 1000).label("distance_km")


def point_to_dict(value) -> dict:
    p = to_shape(value)
    return {"lat": p.y, "lng": p.x}
