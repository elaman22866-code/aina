from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_prefix="SOSTAV_")

    database_url: str = "postgresql+asyncpg://sostav:sostav@localhost:5432/sostav"
    # Подписывает токены устройств и cookie админки. В production — длинная случайная строка.
    secret_key: str = "dev-secret-change-me"
    media_dir: Path = BACKEND_DIR / "media"
    media_base_url: str = "/media"

    off_base_url: str = "https://world.openfoodfacts.org"
    # OFF просит указывать приложение и контакт в User-Agent.
    off_user_agent: str = "Sostav/0.1 (sostav-scanner; contact@example.com)"
    off_timeout_seconds: float = 4.0

    # Google Cloud Vision для кириллических этикеток. Пусто — эндпоинт /ocr отвечает 503.
    google_vision_api_key: str = ""
    ocr_timeout_seconds: float = 8.0

    cors_origins: list[str] = ["*"]
    default_lang: str = "ru"


@lru_cache
def get_settings() -> Settings:
    return Settings()
