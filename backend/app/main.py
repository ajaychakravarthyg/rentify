from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.routes import router
from app.config import settings
from app.services.photos import upload_root

app = FastAPI(title="Rentify API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
# Dev/simple deploys serve photos from disk. In production put them on S3/R2 + CDN.
app.mount("/uploads", StaticFiles(directory=upload_root()), name="uploads")


@app.get("/health")
def health():
    return {"status": "ok"}
