from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://rentify:rentify@localhost:5432/rentify"
    cors_origins: list[str] = ["http://localhost:5173"]

    # Override JWT_SECRET in every real environment.
    jwt_secret: str = "dev-only-change-me"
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


settings = Settings()
