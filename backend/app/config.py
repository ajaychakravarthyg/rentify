from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings

DEV_SECRET = "dev-only-insecure-secret-change-me-in-production"  # >= 32 bytes for HS256


class Settings(BaseSettings):
    environment: Literal["development", "test", "production"] = "development"
    database_url: str = "postgresql+psycopg://rentify:rentify@localhost:5432/rentify"
    cors_origins: list[str] = ["http://localhost:5173"]

    # Override JWT_SECRET in every real environment.
    jwt_secret: str = DEV_SECRET
    jwt_expire_minutes: int = 60 * 24 * 7

    upload_dir: str = "uploads"
    max_upload_mb: int = 5
    max_photos_per_item: int = 8

    # KYC documents are private: stored outside upload_dir and never served statically.
    kyc_dir: str = "kyc_private"
    # Dev/testing only: approve KYC immediately instead of waiting for an admin.
    kyc_auto_approve: bool = False

    # Phone OTP login. Until an SMS provider is wired in, codes are logged, and with
    # otp_dev_mode they are also returned to the client so you can test without SMS.
    otp_dev_mode: bool = False
    otp_ttl_seconds: int = 300
    otp_resend_seconds: int = 30
    otp_max_attempts: int = 5
    otp_max_per_hour: int = 5

    # Public locations are shifted this far (random, fixed per post) from the real one.
    location_fuzz_min_m: int = 150
    location_fuzz_max_m: int = 400

    # Per-IP request limits (in-memory; use Redis or the gateway when running >1 replica).
    rate_limit_enabled: bool = True
    # Multiplies every per-IP limit. Dev/CI run many test logins from one IP, so they relax it;
    # production must keep 1.
    rate_limit_scale: float = 1.0

    @model_validator(mode="after")
    def _refuse_unsafe_production(self):
        """Fail fast instead of quietly running production with dev settings."""
        if self.environment != "production":
            return self
        problems = []
        if self.jwt_secret == DEV_SECRET or len(self.jwt_secret) < 32:
            problems.append("JWT_SECRET must be a random string of at least 32 characters")
        if self.otp_dev_mode:
            problems.append("OTP_DEV_MODE must be false (it shows login codes to anyone)")
        if self.kyc_auto_approve:
            problems.append("KYC_AUTO_APPROVE must be false")
        if not self.rate_limit_enabled:
            problems.append("RATE_LIMIT_ENABLED must be true")
        if self.rate_limit_scale > 1:
            problems.append("RATE_LIMIT_SCALE must be 1 or lower")
        if self.otp_max_per_hour > 10:
            problems.append("OTP_MAX_PER_HOUR must be 10 or lower")
        if any("localhost" in o or "127.0.0.1" in o for o in self.cors_origins):
            problems.append("CORS_ORIGINS must list your real site, not localhost")
        if problems:
            raise ValueError("unsafe production config:\n  - " + "\n  - ".join(problems))
        return self


settings = Settings()
