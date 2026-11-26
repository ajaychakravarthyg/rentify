"""Image uploads.

Every upload is decoded and re-encoded with Pillow, never stored as sent:
- strips EXIF/XMP metadata, including GPS coordinates (phone photos of an item
  usually reveal the owner's home)
- rejects anything that isn't a real JPEG/PNG/WebP, including polyglot files
- caps pixel count (decompression bombs) and downsizes very large photos
These are plain (sync) functions: callers are sync endpoints, so FastAPI runs them
in its threadpool instead of blocking the event loop.
"""
import io
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import settings

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_PIXELS = 40_000_000  # ~40 MP; anything larger is refused before decoding
MAX_EDGE = 2048          # stored photos are at most 2048 px on the long edge
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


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


def _read_limited(file: UploadFile) -> bytes:
    limit = settings.max_upload_mb * 1024 * 1024
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"photo larger than {settings.max_upload_mb} MB")
    return data


def sanitise_image(data: bytes) -> bytes:
    """Decode, normalise orientation, drop all metadata, re-encode as JPEG."""
    try:
        with Image.open(io.BytesIO(data)) as probe:
            if probe.format not in ALLOWED_FORMATS:
                raise HTTPException(415, "only JPEG, PNG or WebP photos are allowed")
            if probe.width * probe.height > MAX_PIXELS:
                raise HTTPException(413, "image dimensions are too large")
        with Image.open(io.BytesIO(data)) as img:
            img.load()
            img = ImageOps.exif_transpose(img)  # keep the visible orientation, then drop EXIF
            if img.mode in ("RGBA", "LA", "P"):
                img = img.convert("RGBA")
                flat = Image.new("RGB", img.size, (255, 255, 255))
                flat.paste(img, mask=img.getchannel("A"))
                img = flat
            elif img.mode != "RGB":
                img = img.convert("RGB")
            img.thumbnail((MAX_EDGE, MAX_EDGE))
            out = io.BytesIO()
            # A fresh image with no exif=/icc= arguments carries no metadata.
            img.save(out, "JPEG", quality=85, optimize=True)
            return out.getvalue()
    except HTTPException:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError, SyntaxError):
        raise HTTPException(415, "only JPEG, PNG or WebP photos are allowed") from None


def save_photo(file: UploadFile, root: Path | None = None) -> str:
    clean = sanitise_image(_read_limited(file))
    name = f"{uuid.uuid4().hex}.jpg"
    ((root or upload_root()) / name).write_bytes(clean)
    return name


def delete_photo_file(filename: str, root: Path | None = None) -> None:
    ((root or upload_root()) / filename).unlink(missing_ok=True)


def photo_url(filename: str) -> str:
    return f"/uploads/{filename}"
