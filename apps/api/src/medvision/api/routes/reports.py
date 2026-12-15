"""FastAPI v1 endpoints for persisted report listing, retrieval, deletion, and export."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse

from medvision.api.dependencies import get_app_settings, get_report_service
from medvision.core.config import MedVisionSettings
from medvision.schemas.common import ErrorResponse, ExportFormat
from medvision.schemas.report import (
    DeleteReportResponse,
    ReportDetailResponse,
    ReportListResponse,
)
from medvision.services.reporting import ReportService

router = APIRouter()


@router.get(
    "/reports",
    response_model=ReportListResponse,
    summary="List persisted analysis reports (local storage only)",
)
def list_reports(
    settings: Annotated[MedVisionSettings, Depends(get_app_settings)],
    report_service: Annotated[ReportService, Depends(get_report_service)],
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
) -> ReportListResponse:
    """Return newest-first summaries of locally persisted reports."""
    items = report_service.list_reports(limit=limit)
    return ReportListResponse(
        items=items,
        total=len(items),
        local_storage_only=settings.local_storage_only,
        retention_notice=(
            (
                f"Automatic cleanup is enabled: the {settings.report_retention_days}-day age and "
                f"{settings.max_stored_reports}-report cap are enforced at startup and after saving a report."
            )
            if settings.auto_cleanup_reports
            else "Automatic report cleanup is disabled. Reports remain until manually deleted; "
            "the configured age and count limits are not enforced."
        )
        + " Local storage only (no authentication); do not expose to untrusted networks or store real PHI.",
    )


@router.get(
    "/reports/{report_id}",
    response_model=ReportDetailResponse,
    responses={400: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
    summary="Fetch a stored analysis report by ID",
)
def get_report(
    report_id: str,
    report_service: Annotated[ReportService, Depends(get_report_service)],
) -> ReportDetailResponse:
    """Retrieve structured JSON and Markdown for a previously generated report."""
    stored = report_service.get_report(report_id)
    return ReportDetailResponse(report=stored)


@router.delete(
    "/reports/{report_id}",
    response_model=DeleteReportResponse,
    responses={400: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
    summary="Delete a stored report and its chat history",
)
def delete_report(
    report_id: str,
    report_service: Annotated[ReportService, Depends(get_report_service)],
) -> DeleteReportResponse:
    """Permanently delete the report bundle and associated follow-up chat history."""
    report_service.delete_report(report_id)
    return DeleteReportResponse(deleted=True, report_id=report_id)


@router.get(
    "/reports/{report_id}/export",
    responses={
        400: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        500: {"model": ErrorResponse},
    },
    summary="Export a stored report as Markdown or Unicode PDF",
)
def export_report(
    report_id: str,
    report_service: Annotated[ReportService, Depends(get_report_service)],
    format: Annotated[ExportFormat, Query()] = ExportFormat.MARKDOWN,
) -> FileResponse:
    """Export a persisted report as `.md` or `.pdf` without creating duplicate artifacts."""
    if format == ExportFormat.PDF:
        file_path = report_service.get_or_export_pdf(report_id)
        return FileResponse(
            path=file_path,
            media_type="application/pdf",
            filename=f"medvision_report_{report_id[:8]}.pdf",
        )

    file_path = report_service.get_or_export_markdown(report_id)
    return FileResponse(
        path=file_path,
        media_type="text/markdown; charset=utf-8",
        filename=f"medvision_report_{report_id[:8]}.md",
    )
