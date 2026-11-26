import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.config import settings

# Check the file's real signature, not just the client-supplied content type.
_SIGNATURES = {
    b"\xff\xd8\xff": ".jpg",
    b"\x89PNG\r\n\x1a\n": ".png",
}


def _detect_ext(head: bytes) -> str | None:
    for sig, ext in _SIGNATURES.items():
        if head.startswith(sig):
            return ext
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return ".webp"
    return None


def upload_root() -> Path:
    """Public files (item photos, avatars), served at /uploads."""
    root = Path(settings.upload_dir)
    root.mkdir(parents=True, exist_ok=True)
    return root


def kyc_root() -> Path:
    """Private KYC files. Never mounted as static files; only streamed to admins."""
    root = Path(settings.kyc_dir)
    root.mkdir(parents=True, exist_ok=True)
    return root


async def save_photo(file: UploadFile, root: Path | None = None) -> str:
    limit = settings.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"photo larger than {settings.max_upload_mb} MB")
    ext = _detect_ext(data[:16])
    if ext is None:
        raise HTTPException(415, "only JPEG, PNG or WebP photos are allowed")
    name = f"{uuid.uuid4().hex}{ext}"
    ((root or upload_root()) / name).write_bytes(data)
    return name


def delete_photo_file(filename: str) -> None:
    (upload_root() / filename).unlink(missing_ok=True)


def photo_url(filename: str) -> str:
    return f"/uploads/{filename}"
