"""FastAPI v1 endpoints for health, image analysis, and report retrieval/export."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import FileResponse

from aethra.api.dependencies import (
    get_app_settings,
    get_backend,
    get_pipeline,
    get_report_service,
)
from aethra.backends.base import InferenceBackend
from aethra.core.config import AethraSettings
from aethra.core.exceptions import PayloadTooLargeError, ValidationError
from aethra.schemas.analysis import AnalysisResult, HealthResponse
from aethra.schemas.common import AnalysisType, ErrorResponse, ExportFormat
from aethra.schemas.report import ReportDetailResponse
from aethra.services.pipeline import AnalysisPipeline
from aethra.services.report_service import ReportService

router = APIRouter(tags=["aethra-v1"])


async def _read_upload_bounded(upload: UploadFile, max_bytes: int) -> bytes:
    """Read uploaded file in chunks and reject payloads exceeding max_bytes early."""
    chunks: list[bytes] = []
    total = 0
    chunk_size = 1024 * 1024  # 1 MiB
    while True:
        chunk = await upload.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise PayloadTooLargeError(
                f"Uploaded file exceeds maximum allowed size ({max_bytes} bytes).",
                details={"max_bytes": max_bytes},
            )
        chunks.append(chunk)
    return b"".join(chunks)


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health and backend readiness check",
)
def health_check(
    settings: Annotated[AethraSettings, Depends(get_app_settings)],
    backend: Annotated[InferenceBackend, Depends(get_backend)],
) -> HealthResponse:
    """Return service health, backend status, and medical safety disclaimer."""
    backend_health = backend.health()
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        backend=backend_health,
        medical_disclaimer=settings.medical_disclaimer,
    )


@router.post(
    "/analyses",
    response_model=AnalysisResult,
    responses={
        400: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        415: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        502: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
    summary="Analyze a medical image (JPEG, PNG, or DICOM)",
)
async def create_analysis(
    image: Annotated[
        UploadFile,
        File(..., description="Medical image file (.jpg, .jpeg, .png, .dcm, .dicom)"),
    ],
    settings: Annotated[AethraSettings, Depends(get_app_settings)],
    pipeline: Annotated[AnalysisPipeline, Depends(get_pipeline)],
    analysis_type: Annotated[AnalysisType, Form()] = AnalysisType.GENERAL,
    query: Annotated[str, Form(min_length=1, max_length=4000)] = (
        "Analyze this medical image and describe any notable findings."
    ),
) -> AnalysisResult:
    """Validate uploaded image, run the configured inference backend, and store a structured report."""
    if not image.filename:
        raise ValidationError("Uploaded file must include a filename.")

    payload = await _read_upload_bounded(image, settings.max_image_size_bytes)
    return pipeline.run(
        image_bytes=payload,
        filename=image.filename,
        query=query,
        analysis_type=analysis_type,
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
            filename=f"aethra_report_{report_id[:8]}.pdf",
        )

    file_path = report_service.get_or_export_markdown(report_id)
    return FileResponse(
        path=file_path,
        media_type="text/markdown; charset=utf-8",
        filename=f"aethra_report_{report_id[:8]}.md",
    )
