from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import account, admin, auth, listings
from app.config import settings
from app.services.photos import upload_root

app = FastAPI(title="Rentify API")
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
    return {"status": "ok"}
