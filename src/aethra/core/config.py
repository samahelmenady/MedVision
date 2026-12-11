"""Centralized Pydantic settings for AETHRA v2."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]

DEFAULT_MEDICAL_DISCLAIMER = (
    "Educational and research use only. This AI-generated output is NOT clinically "
    "validated and is NOT a substitute for professional medical diagnosis, advice, "
    "or treatment."
)


class AethraSettings(BaseSettings):
    """Application settings loaded from environment variables and `.env`."""

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application
    app_name: str = "AETHRA API"
    app_version: str = "0.5.0"
    api_prefix: str = "/api/v1"
    api_host: str = "127.0.0.1"
    api_port: int = 8000
    log_level: str = "INFO"

    # Security / CORS
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
    )

    # Inference backend selection (Phase 2 supports 'mock' only; others reserved for Phase 3)
    inference_backend: Literal["mock", "transformers", "llamacpp_server"] = "mock"
    model_id: str = "google/medgemma-4b-it"
    hf_token: SecretStr | None = None
    llamacpp_server_url: str = "http://127.0.0.1:8081"
    gguf_model_path: str | None = None
    gguf_mmproj_path: str | None = None

    # Generation defaults
    max_new_tokens: int = Field(default=1024, ge=64, le=4096)
    temperature: float = Field(default=0.2, ge=0.0, le=2.0)
    top_p: float = Field(default=0.9, ge=0.0, le=1.0)
    do_sample: bool = False

    # Image validation & preprocessing limits
    supported_extensions: tuple[str, ...] = (".jpg", ".jpeg", ".png", ".dcm", ".dicom")
    max_image_size_mb: float = Field(default=50.0, gt=0.0, le=200.0)
    max_image_dimension: int = Field(default=2048, ge=128, le=8192)
    min_image_dimension: int = Field(default=10, ge=1, le=256)

    # Report storage, retention & PDF rendering
    report_dir: Path = Field(default_factory=lambda: PROJECT_ROOT / "data" / "reports")
    report_retention_days: int = Field(default=30, ge=1, le=365)
    max_stored_reports: int = Field(default=100, ge=1, le=5000)
    local_storage_only: bool = True
    pdf_font_path: Path | None = None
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


def get_settings() -> AethraSettings:
    """Create a fresh settings instance from the environment."""
    return AethraSettings()
