"""Pydantic schemas for health checks and image analysis endpoints."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from aethra.schemas.common import AnalysisType, BackendType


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
    medical_disclaimer: str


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


class AnalysisResult(BaseModel):
    """Response payload for `POST /api/v1/analyses`."""

    analysis_id: str
    report_id: str
    created_at: datetime
    status: str = "completed"
    backend_used: BackendType
    model_id: str
    analysis_type: AnalysisType
    query: str
    image_metadata: ImageMetadata
    sections: dict[str, str] = Field(default_factory=dict)
    raw_text: str
    markdown: str
    truncated: bool = False
    warnings: list[str] = Field(default_factory=list)
    disclaimer: str
