"""Centralized Pydantic settings for MedVision."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[5]

DEFAULT_MEDICAL_DISCLAIMER = (
    "Educational and research use only. This AI-generated output is NOT clinically "
    "validated and is NOT a substitute for professional medical diagnosis, advice, "
    "or treatment."
)


class MedVisionSettings(BaseSettings):
    """Application settings loaded from environment variables and `.env`.

    Supports `MEDVISION_`-prefixed variables alongside legacy unprefixed names
    (and transitional `AETHRA_` aliases) so existing `.env` configurations keep working.
    """

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application
    app_name: str = Field(
        default="MedVision API",
        validation_alias=AliasChoices("MEDVISION_APP_NAME", "APP_NAME", "AETHRA_APP_NAME"),
    )
    app_version: str = Field(
        default="0.5.0",
        validation_alias=AliasChoices("MEDVISION_APP_VERSION", "APP_VERSION", "AETHRA_APP_VERSION"),
    )
    api_prefix: str = Field(
        default="/api/v1",
        validation_alias=AliasChoices("MEDVISION_API_PREFIX", "API_PREFIX"),
    )
    api_host: str = Field(
        default="127.0.0.1",
        validation_alias=AliasChoices("MEDVISION_API_HOST", "API_HOST", "AETHRA_API_HOST"),
    )
    api_port: int = Field(
        default=8000,
        validation_alias=AliasChoices("MEDVISION_API_PORT", "API_PORT", "AETHRA_API_PORT"),
    )
    log_level: str = Field(
        default="INFO",
        validation_alias=AliasChoices("MEDVISION_LOG_LEVEL", "LOG_LEVEL", "AETHRA_LOG_LEVEL"),
    )

    # Security / CORS
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ],
        validation_alias=AliasChoices("MEDVISION_CORS_ORIGINS", "CORS_ORIGINS", "AETHRA_CORS_ORIGINS"),
    )

    # Inference backend selection ('mock' active; MedGemma/llama.cpp backends scheduled for Phase 3)
    inference_backend: Literal["mock", "transformers", "llamacpp_server"] = Field(
        default="mock",
        validation_alias=AliasChoices(
            "MEDVISION_INFERENCE_BACKEND",
            "INFERENCE_BACKEND",
            "AETHRA_INFERENCE_BACKEND",
        ),
    )
    model_id: str = Field(
        default="google/medgemma-4b-it",
        validation_alias=AliasChoices("MEDVISION_MODEL_ID", "MODEL_ID"),
    )
    hf_token: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("MEDVISION_HF_TOKEN", "HF_TOKEN"),
    )
    llamacpp_server_url: str = Field(
        default="http://127.0.0.1:8081",
        validation_alias=AliasChoices("MEDVISION_LLAMACPP_SERVER_URL", "LLAMACPP_SERVER_URL"),
    )
    llamacpp_timeout_seconds: float = Field(
        default=180.0,
        ge=5.0,
        le=900.0,
        validation_alias=AliasChoices(
            "MEDVISION_LLAMACPP_TIMEOUT_SECONDS",
            "LLAMACPP_TIMEOUT_SECONDS",
        ),
    )
    llamacpp_health_timeout_seconds: float = Field(
        default=3.0,
        ge=0.5,
        le=30.0,
        validation_alias=AliasChoices(
            "MEDVISION_LLAMACPP_HEALTH_TIMEOUT_SECONDS",
            "LLAMACPP_HEALTH_TIMEOUT_SECONDS",
        ),
    )
    llamacpp_api_key: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("MEDVISION_LLAMACPP_API_KEY", "LLAMACPP_API_KEY"),
    )
    gguf_model_path: str | None = Field(
        default=None,
        validation_alias=AliasChoices("MEDVISION_GGUF_MODEL_PATH", "GGUF_MODEL_PATH"),
    )
    gguf_mmproj_path: str | None = Field(
        default=None,
        validation_alias=AliasChoices("MEDVISION_GGUF_MMPROJ_PATH", "GGUF_MMPROJ_PATH"),
    )

    # Generation defaults
    max_new_tokens: int = Field(
        default=1024,
        ge=64,
        le=4096,
        validation_alias=AliasChoices("MEDVISION_MAX_NEW_TOKENS", "MAX_NEW_TOKENS"),
    )
    temperature: float = Field(
        default=0.2,
        ge=0.0,
        le=2.0,
        validation_alias=AliasChoices("MEDVISION_TEMPERATURE", "TEMPERATURE"),
    )
    top_p: float = Field(
        default=0.9,
        ge=0.0,
        le=1.0,
        validation_alias=AliasChoices("MEDVISION_TOP_P", "TOP_P"),
    )
    do_sample: bool = Field(
        default=False,
        validation_alias=AliasChoices("MEDVISION_DO_SAMPLE", "DO_SAMPLE"),
    )

    # Image validation & preprocessing limits
    supported_extensions: tuple[str, ...] = (".jpg", ".jpeg", ".png", ".dcm", ".dicom")
    max_image_size_mb: float = Field(
        default=50.0,
        gt=0.0,
        le=200.0,
        validation_alias=AliasChoices("MEDVISION_MAX_IMAGE_SIZE_MB", "MAX_IMAGE_SIZE_MB"),
    )
    max_image_dimension: int = Field(
        default=2048,
        ge=128,
        le=8192,
        validation_alias=AliasChoices("MEDVISION_MAX_IMAGE_DIMENSION", "MAX_IMAGE_DIMENSION"),
    )
    min_image_dimension: int = Field(
        default=10,
        ge=1,
        le=256,
        validation_alias=AliasChoices("MEDVISION_MIN_IMAGE_DIMENSION", "MIN_IMAGE_DIMENSION"),
    )

    # Report storage, retention & PDF rendering
    report_dir: Path = Field(
        default_factory=lambda: PROJECT_ROOT / "data" / "reports",
        validation_alias=AliasChoices("MEDVISION_REPORT_DIR", "REPORT_DIR", "AETHRA_REPORT_DIR"),
    )
    report_retention_days: int = Field(
        default=30,
        ge=1,
        le=365,
        validation_alias=AliasChoices("MEDVISION_REPORT_RETENTION_DAYS", "REPORT_RETENTION_DAYS"),
    )
    max_stored_reports: int = Field(
        default=100,
        ge=1,
        le=5000,
        validation_alias=AliasChoices("MEDVISION_MAX_STORED_REPORTS", "MAX_STORED_REPORTS"),
    )
    local_storage_only: bool = Field(
        default=True,
        validation_alias=AliasChoices("MEDVISION_LOCAL_STORAGE_ONLY", "LOCAL_STORAGE_ONLY"),
    )
    pdf_font_path: Path | None = Field(
        default=None,
        validation_alias=AliasChoices("MEDVISION_PDF_FONT_PATH", "PDF_FONT_PATH"),
    )
    medical_disclaimer: str = DEFAULT_MEDICAL_DISCLAIMER

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: object) -> list[str]:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        if isinstance(value, list):
            return [str(item).strip() for item in value if str(item).strip()]
        raise ValueError("cors_origins must be a list or comma-separated string.")

    @field_validator("log_level")
    @classmethod
    def _normalize_log_level(cls, value: str) -> str:
        allowed = {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}
        normalized = value.strip().upper()
        if normalized not in allowed:
            raise ValueError(f"Unsupported log level '{value}'. Expected one of {sorted(allowed)}.")
        return normalized

    @property
    def max_image_size_bytes(self) -> int:
        return int(self.max_image_size_mb * 1024 * 1024)


# Transitional alias preserved for compatibility during package rebranding
AethraSettings = MedVisionSettings


def get_settings() -> MedVisionSettings:
    """Create a fresh settings instance from the environment."""
    return MedVisionSettings()
