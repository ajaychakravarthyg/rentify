from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.api import account, admin, auth, listings
from app.config import settings
from app.db import engine
from app.services.photos import upload_root

app = FastAPI(
    title="Rentify API",
    # Interactive docs are handy in dev; don't advertise the API surface in production.
    docs_url=None if settings.environment == "production" else "/docs",
    redoc_url=None, openapi_url=None if settings.environment == "production" else "/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
for r in (auth.router, account.router, admin.router, listings.router):
    app.include_router(r)

# Public files only (item photos, avatars). KYC files live in settings.kyc_dir and are
# deliberately NOT mounted; admins fetch them through /api/admin/kyc/{id}/file/...
app.mount("/uploads", StaticFiles(directory=upload_root()), name="uploads")


@app.get("/health")
def health():
    """Liveness + database reachability, for load balancers and uptime checks."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse({"status": "degraded", "database": "unreachable"}, status_code=503)
    return {"status": "ok", "database": "ok"}
