"""Pydantic schemas for stored reports and export endpoints."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from aethra.schemas.analysis import ImageMetadata
from aethra.schemas.common import AnalysisType, BackendType


class StoredReport(BaseModel):
    """Canonical representation of a persisted non-diagnostic analysis report."""

    report_id: str
    analysis_id: str
    created_at: datetime
    model_id: str
    backend_used: BackendType
    analysis_type: AnalysisType
    query: str
    image_metadata: ImageMetadata
    sections: dict[str, str] = Field(default_factory=dict)
    raw_text: str
    markdown: str
    truncated: bool = False
    warnings: list[str] = Field(default_factory=list)
    disclaimer: str


class ReportDetailResponse(BaseModel):
    """Response payload for `GET /api/v1/reports/{report_id}`."""

    report: StoredReport
    available_exports: list[str] = Field(default_factory=lambda: ["md", "pdf"])
