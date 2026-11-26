import math
import secrets

from geoalchemy2 import Geography
from geoalchemy2.functions import ST_Distance, ST_DWithin
from geoalchemy2.shape import to_shape
from sqlalchemy import func

from app.config import settings

_rng = secrets.SystemRandom()


def public_point(lat: float, lng: float):
    """The real point moved a random 150-400 m in a random direction (geography-aware)."""
    dist = _rng.uniform(settings.location_fuzz_min_m, settings.location_fuzz_max_m)
    azimuth = _rng.uniform(0, 2 * math.pi)
    return func.ST_Project(make_point(lat, lng), dist, azimuth)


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
