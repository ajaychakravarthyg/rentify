from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://rentify:rentify@localhost:5432/rentify"
    cors_origins: list[str] = ["http://localhost:5173"]


settings = Settings()
