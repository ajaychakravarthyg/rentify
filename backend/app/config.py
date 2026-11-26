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


settings = Settings()
