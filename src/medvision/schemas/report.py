"""Pydantic schemas for stored reports, history listing, deletion, and export."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from medvision.schemas.analysis import (
    ClinicalContext,
    ComparisonMetadata,
    ImageMetadata,
    StructuredSections,
)
from medvision.schemas.common import AnalysisType, BackendType


class StoredReport(BaseModel):
    """Canonical representation of a persisted non-diagnostic analysis report."""

    report_id: str
    analysis_id: str
    created_at: datetime
    model_id: str
    backend_used: BackendType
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


class ReportDetailResponse(BaseModel):
    """Response payload for `GET /api/v1/reports/{report_id}`."""

    report: StoredReport
    available_exports: list[str] = Field(default_factory=lambda: ["md", "pdf"])


class ReportSummary(BaseModel):
    """Lightweight summary row for `GET /api/v1/reports`."""

    report_id: str
    created_at: datetime
    analysis_type: AnalysisType
    backend_used: BackendType
    model_id: str
    filename: str
    image_format: str
    modality: str | None = None
    is_comparison: bool = False
    truncated: bool = False
    summary: str


class ReportListResponse(BaseModel):
    """Response payload for `GET /api/v1/reports`."""

    items: list[ReportSummary] = Field(default_factory=list)
    total: int = 0
    local_storage_only: bool = True
    retention_notice: str


class DeleteReportResponse(BaseModel):
    """Response payload for `DELETE /api/v1/reports/{report_id}`."""

    deleted: bool = True
    report_id: str
