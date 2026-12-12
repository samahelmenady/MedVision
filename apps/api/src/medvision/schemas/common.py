"""Shared enums and structured error schemas for MedVision API."""

from __future__ import annotations

from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field


class AnalysisType(StrEnum):
    """Supported clinical analysis prompt modes."""

    GENERAL = "general"
    FINDINGS = "findings"
    DIFFERENTIAL = "differential"
    REPORT = "report"
    COMPARISON = "comparison"
    PATIENT_FRIENDLY = "patient_friendly"


class BackendType(StrEnum):
    """Supported and planned inference backend identifiers."""

    MOCK = "mock"
    TRANSFORMERS = "transformers"
    LLAMACPP_SERVER = "llamacpp_server"


class ExportFormat(StrEnum):
    """Supported report export formats."""

    MARKDOWN = "md"
    PDF = "pdf"


class ErrorDetail(BaseModel):
    """Machine-readable error payload."""

    code: str
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorResponse(BaseModel):
    """Top-level structured API error envelope."""

    error: ErrorDetail
