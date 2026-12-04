from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent

DEFAULT_DISCLAIMER = (
    "This is an independent guidance tool. It is NOT an official service of "
    "the Brihanmumbai Municipal Corporation or any government body. It does not "
    "submit complaints on your behalf. Always confirm information and submit "
    "complaints through official channels."
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "Civic Assistant (Independent Tool)"
    app_version: str = "0.1.0"
    environment: Literal["development", "test", "production"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    cors_origins: str = "http://localhost:5173,http://localhost:3000"

    topics_file: Path = BASE_DIR / "data" / "topics.yaml"
    sources_file: Path = BASE_DIR / "data" / "sources.yaml"
    disclaimer: str = DEFAULT_DISCLAIMER

    services_file: Path = BASE_DIR / "data" / "services.yaml"
    channels_file: Path = BASE_DIR / "data" / "channels.yaml"
    guides_dir: Path = BASE_DIR / "data" / "guides"
    embedding_cache_file: Path = BASE_DIR / "data" / ".embedding_cache.json"
    complaint_classifier_model: Path = BASE_DIR / "models" / "complaint_classifier.joblib"
    complaint_classifier_meta: Path = BASE_DIR / "models" / "complaint_classifier_meta.json"
    complaint_classifier_threshold: float = 0.45
    duplicate_detector_model: Path = BASE_DIR / "models" / "duplicate_detector.joblib"
    duplicate_detector_meta: Path = BASE_DIR / "models" / "duplicate_detector_meta.json"
    # While true, unverified catalog entries are shown (clearly labelled).
    # Set ALLOW_UNVERIFIED_DATA=false once your sources are verified.
    allow_unverified_data: bool = True

    # Database & Auth
    database_url: str = "sqlite:///./civic_assistant.db"
    auto_create_tables: bool = True
    jwt_secret: str = "dev-insecure-secret-key-change-in-production-32bytes"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 480

    # Gemini API (optional in dev/test; falls back to rule-based when unset)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    gemini_fallback_models: str = "gemini-3.5-flash-lite,gemini-3.5-flash"
    gemini_embedding_model: str = "gemini-embedding-001"
    min_retrieval_score: float = 0.50

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def gemini_fallback_model_list(self) -> list[str]:
        return [m.strip() for m in self.gemini_fallback_models.split(",") if m.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()