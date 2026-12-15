"""Pydantic schemas for health checks, clinical context, analyses, and image comparisons."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from medvision.schemas.common import AnalysisType, BackendType


class BackendHealth(BaseModel):
    """Status of the configured inference backend."""

    type: BackendType
    ready: bool
    model_id: str
    detail: str | None = None


class HealthResponse(BaseModel):
    """Response payload for `GET /api/v1/health`."""

    status: str
    service: str
    version: str
    backend: BackendHealth
    local_storage_only: bool = True
    report_retention_days: int
    auto_cleanup_reports: bool = False
    max_stored_reports: int = 100
    medical_disclaimer: str


class ClinicalContext(BaseModel):
    """Optional, non-identifying clinical context provided by the user."""

    age: int | None = Field(default=None, ge=0, le=120)
    sex: Literal["female", "male", "other", "unspecified"] | None = None
    symptoms: str | None = Field(default=None, max_length=500)
    clinical_history: str | None = Field(default=None, max_length=1000)
    examination_notes: str | None = Field(default=None, max_length=500)

    @field_validator("symptoms", "clinical_history", "examination_notes", mode="before")
    @classmethod
    def _clean_optional_text(cls, value: object) -> str | None:
        if value is None:
            return None
        text = str(value).strip()
        return text or None

    @field_validator("sex", mode="before")
    @classmethod
    def _normalize_sex(cls, value: object) -> str | None:
        if value is None:
            return None
        text = str(value).strip().lower()
        return text or None

    def has_any(self) -> bool:
        return any(
            [
                self.age is not None,
                self.sex is not None,
                self.symptoms is not None,
                self.clinical_history is not None,
                self.examination_notes is not None,
            ]
        )


class ImageMetadata(BaseModel):
    """Non-identifying technical metadata extracted from the processed image."""

    filename: str
    format: str
    width: int
    height: int
    original_width: int
    original_height: int
    mode: str
    modality: str | None = None
    photometric_interpretation: str | None = None
    samples_per_pixel: int = 1
    num_frames: int = 1
    window_center: float | None = None
    window_width: float | None = None
    rescale_applied: bool = False
    monochrome1_inverted: bool = False


class ComparisonMetadata(BaseModel):
    """Technical metadata comparing current and prior medical images."""

    current_image: ImageMetadata
    prior_image: ImageMetadata
    technical_differences: dict[str, str] = Field(default_factory=dict)


class StructuredSections(BaseModel):
    """Canonical clinical sections extracted ONLY when present in model output."""

    findings: str | None = None
    impression: str | None = None
    differential_diagnosis: str | None = None
    limitations: str | None = None
    recommendations: str | None = None


class AnalysisResult(BaseModel):
    """Response payload for `POST /api/v1/analyses` and `POST /api/v1/comparisons`."""

    analysis_id: str
    report_id: str
    created_at: datetime
    status: str = "completed"
    backend_used: BackendType
    model_id: str
    analysis_type: AnalysisType
    query: str
    clinical_context: ClinicalContext | None = None
    image_metadata: ImageMetadata
    comparison_metadata: ComparisonMetadata | None = None
    sections: dict[str, str] = Field(default_factory=dict)
    structured_sections: StructuredSections = Field(default_factory=StructuredSections)
    raw_text: str
    markdown: str
    truncated: bool = False
    warnings: list[str] = Field(default_factory=list)
    disclaimer: str
