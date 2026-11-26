import os
import tempfile
import uuid

import psycopg  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402

# Tests get their own database and upload dir so they never touch dev data.
# Must happen before app.config is imported.
_base = make_url(os.environ.get("DATABASE_URL", "postgresql+psycopg://rentify:rentify@localhost:5432/rentify"))
_test = _base.set(database=f"{_base.database}_test")
with psycopg.connect(_base.set(drivername="postgresql").render_as_string(hide_password=False),
                     autocommit=True) as _conn:
    if not _conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (_test.database,)).fetchone():
        _conn.execute(f'CREATE DATABASE "{_test.database}"')
os.environ["DATABASE_URL"] = _test.render_as_string(hide_password=False)
os.environ["UPLOAD_DIR"] = tempfile.mkdtemp(prefix="rentify-uploads-")
os.environ["KYC_DIR"] = tempfile.mkdtemp(prefix="rentify-kyc-")
os.environ["KYC_AUTO_APPROVE"] = "false"
os.environ["OTP_DEV_MODE"] = "true"
os.environ["RATE_LIMIT_ENABLED"] = "false"  # enabled explicitly in test_security.py
os.environ["ENVIRONMENT"] = "test"
# Pin limits so tests behave the same whatever the container (dev compose relaxes them).
os.environ["RATE_LIMIT_SCALE"] = "1"
os.environ["OTP_MAX_PER_HOUR"] = "5"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def migrated_db():
    command.upgrade(Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini")), "head")


@pytest.fixture(scope="session")
def client():
    from app.main import app

    with TestClient(app) as c:
        yield c


def _set_user(user_id: int, **fields):
    from app.db import SessionLocal
    from app.models import User

    with SessionLocal() as db:
        u = db.get(User, user_id)
        for k, v in fields.items():
            setattr(u, k, v)
        db.commit()


@pytest.fixture(autouse=True)
def _no_shared_cookies(client):
    """Most tests act like API clients (Bearer). Logins now also set a session cookie, which the
    shared TestClient would carry into later requests; drop it so 'not logged in' checks stay honest."""
    client.cookies.clear()
    yield
    client.cookies.clear()


@pytest.fixture
def make_user(client):
    """Register a user. By default they are fully onboarded (profile + verified KYC + role)
    so tests about listings don't have to repeat onboarding; pass onboarded=False for a fresh one."""
    def _make(name="User", onboarded=True, admin=False):
        r = client.post("/api/auth/register", json={
            "name": name, "email": f"{uuid.uuid4().hex}@example.com", "password": "secret-pass-1",
        })
        assert r.status_code == 201, r.text
        client.cookies.clear()  # this helper models an API client using the Bearer token
        body = r.json()
        uid = body["user"]["id"]
        if onboarded:
            _set_user(uid, profile_completed=True, kyc_status="verified", mode="renter",
                      phone=f"9{uuid.uuid4().int % 10**9:09d}", city="Bengaluru", area="Indiranagar")
        if admin:
            _set_user(uid, is_admin=True)
        return {**body["user"], "headers": {"Authorization": f"Bearer {body['access_token']}"}}
    return _make
