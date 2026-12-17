from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/
BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    APP_NAME: str = "MediVault ZK"
    APP_VERSION: str = "1.0.0"
    ENV: str = "development"

    SECRET_KEY: str = "dev-insecure-secret-change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'medivault.db').as_posix()}"

    # Fernet key. If empty, a key is derived from SECRET_KEY (dev only).
    FERNET_KEY: str = ""
    STORAGE_DIR: str = str(BASE_DIR / "storage")

    MAX_UPLOAD_SIZE_MB: int = 5
    ALLOWED_CONTENT_TYPES: str = "application/pdf,image/png,image/jpeg,image/webp"

    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000,http://127.0.0.1:5173"

    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_PER_MINUTE: int = 300

    CONSENT_DEFAULT_EXPIRY_DAYS: int = 7
    EMERGENCY_MAX_DURATION_MINUTES: int = 240
    EMERGENCY_ALLOWED_CATEGORIES: str = "general,lab_report,prescription"

    ZKP_ENABLED: bool = True
    ZKP_SCRIPT_DIR: str = str(BASE_DIR / "scripts")
    ZKP_BUILD_DIR: str = str(BASE_DIR / "circuits" / "build")

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def allowed_content_types(self) -> set[str]:
        return {c.strip().lower() for c in self.ALLOWED_CONTENT_TYPES.split(",") if c.strip()}

    @property
    def cors_origins(self) -> list[str]:
        return [c.strip() for c in self.CORS_ORIGINS.split(",") if c.strip()]

    @property
    def emergency_allowed_categories(self) -> set[str]:
        return {c.strip().lower() for c in self.EMERGENCY_ALLOWED_CATEGORIES.split(",") if c.strip()}

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
