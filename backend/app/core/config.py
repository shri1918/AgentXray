from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "AgentXray"
    app_env: Literal["development", "test", "production"] = "development"
    app_version: str = "0.1.0"
    debug: bool = False
    host: str = "0.0.0.0"
    port: int = 8000

    database_url: str = "sqlite+aiosqlite:///./agentxray.db"

    jwt_secret_key: str = Field(
        default="dev-only-insecure-secret-change-before-production",
        min_length=16,
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7

    cors_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )

    max_payload_bytes: int = 2 * 1024 * 1024  # 2 MiB
    default_retention_days: int = 30
    rate_limit_per_minute: int = 600

    @field_validator("database_url")
    @classmethod
    def _use_async_postgres_driver(cls, value: str) -> str:
        """Accept provider URLs (Neon, Render) as given and adapt them for asyncpg."""
        url = make_url(value)
        if url.drivername not in {"postgres", "postgresql", "postgresql+asyncpg"}:
            return value
        query = dict(url.query)
        # libpq-only options that asyncpg rejects as unknown arguments
        query.pop("channel_binding", None)
        sslmode = query.pop("sslmode", None)
        if sslmode is not None:
            query.setdefault("ssl", sslmode)
        url = url.set(drivername="postgresql+asyncpg", query=query)
        return url.render_as_string(hide_password=False)

    @property
    def is_sqlite(self) -> bool:
        """Return True when configured with a SQLite database URL."""
        return self.database_url.startswith("sqlite")

    @property
    def storage_backend(self) -> str:
        """Return human-readable database backend identifier."""
        return "sqlite" if self.is_sqlite else "postgresql"


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
