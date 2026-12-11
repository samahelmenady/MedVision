"""FastAPI v1 endpoints for health, analysis, comparison, reports, and follow-up chat."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import ValidationError as PydanticValidationError

from aethra.api.dependencies import (
    get_app_settings,
    get_backend,
    get_chat_service,
    get_pipeline,
    get_report_service,
)
from aethra.backends.base import InferenceBackend
from aethra.core.config import AethraSettings
from aethra.core.exceptions import PayloadTooLargeError, ValidationError
from aethra.schemas.analysis import AnalysisResult, ClinicalContext, HealthResponse
from aethra.schemas.chat import (
    ChatHistoryResponse,
    ChatMessageRequest,
    ChatMessageResponse,
)
from aethra.schemas.common import AnalysisType, ErrorResponse, ExportFormat
from aethra.schemas.report import (
    DeleteReportResponse,
    ReportDetailResponse,
    ReportListResponse,
)
from aethra.services.chat_service import ChatService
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


def _parse_clinical_context(raw: str | None) -> ClinicalContext | None:
    if raw is None or not raw.strip():
        return None
    try:
        ctx = ClinicalContext.model_validate_json(raw)
    except PydanticValidationError as exc:
        raise ValidationError(
            "Invalid clinical_context payload.",
            details={"errors": exc.errors()},
        ) from exc
    return ctx if ctx.has_any() else None


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health and backend readiness check",
)
def health_check(
    settings: Annotated[AethraSettings, Depends(get_app_settings)],
    backend: Annotated[InferenceBackend, Depends(get_backend)],
) -> HealthResponse:
    """Return service health, backend status, retention policy, and medical disclaimer."""
    backend_health = backend.health()
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        backend=backend_health,
        local_storage_only=settings.local_storage_only,
        report_retention_days=settings.report_retention_days,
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
    summary="Analyze a single medical image (JPEG, PNG, or DICOM)",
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
    clinical_context: Annotated[str | None, Form()] = None,
) -> AnalysisResult:
    """Validate uploaded image, run the configured inference backend, and store a structured report."""
    if not image.filename:
        raise ValidationError("Uploaded file must include a filename.")

    parsed_context = _parse_clinical_context(clinical_context)
    payload = await _read_upload_bounded(image, settings.max_image_size_bytes)
    return pipeline.run(
        image_bytes=payload,
        filename=image.filename,
        query=query,
        analysis_type=analysis_type,
        clinical_context=parsed_context,
    )


@router.post(
    "/comparisons",
    response_model=AnalysisResult,
    responses={
        400: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        415: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        502: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
    summary="Compare two medical images (Current vs Prior)",
)
async def create_comparison(
    current_image: Annotated[
        UploadFile,
        File(..., description="Current study image (.jpg, .jpeg, .png, .dcm, .dicom)"),
    ],
    prior_image: Annotated[
        UploadFile,
        File(..., description="Prior study image (.jpg, .jpeg, .png, .dcm, .dicom)"),
    ],
    settings: Annotated[AethraSettings, Depends(get_app_settings)],
    pipeline: Annotated[AnalysisPipeline, Depends(get_pipeline)],
    query: Annotated[str, Form(min_length=1, max_length=4000)] = (
        "Compare the current and prior medical images and summarize structural differences."
    ),
    clinical_context: Annotated[str | None, Form()] = None,
) -> AnalysisResult:
    """Validate both images independently, compare technically, and store a comparison report."""
    if not current_image.filename or not prior_image.filename:
        raise ValidationError("Both current_image and prior_image must include filenames.")

    parsed_context = _parse_clinical_context(clinical_context)
    current_bytes = await _read_upload_bounded(current_image, settings.max_image_size_bytes)
    prior_bytes = await _read_upload_bounded(prior_image, settings.max_image_size_bytes)

    return pipeline.run_comparison(
        current_bytes=current_bytes,
        current_filename=current_image.filename,
        prior_bytes=prior_bytes,
        prior_filename=prior_image.filename,
        query=query,
        clinical_context=parsed_context,
    )


@router.get(
    "/reports",
    response_model=ReportListResponse,
    summary="List persisted analysis reports (local storage only)",
)
def list_reports(
    settings: Annotated[AethraSettings, Depends(get_app_settings)],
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
            f"Local storage only (no authentication). Reports are retained locally for up to "
            f"{settings.report_retention_days} days; do not expose to untrusted networks or store real PHI."
        ),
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
            filename=f"aethra_report_{report_id[:8]}.pdf",
        )

    file_path = report_service.get_or_export_markdown(report_id)
    return FileResponse(
        path=file_path,
        media_type="text/markdown; charset=utf-8",
        filename=f"aethra_report_{report_id[:8]}.md",
    )


@router.get(
    "/reports/{report_id}/chat",
    response_model=ChatHistoryResponse,
    responses={400: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
    summary="Get report-scoped follow-up chat history",
)
def get_report_chat(
    report_id: str,
    chat_service: Annotated[ChatService, Depends(get_chat_service)],
) -> ChatHistoryResponse:
    """Return follow-up chat turns strictly bound to the specified report."""
    return chat_service.get_history(report_id)


@router.post(
    "/reports/{report_id}/chat",
    response_model=ChatMessageResponse,
    responses={
        400: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        502: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
    summary="Send a follow-up question scoped to a specific report",
)
def post_report_chat(
    report_id: str,
    payload: ChatMessageRequest,
    chat_service: Annotated[ChatService, Depends(get_chat_service)],
) -> ChatMessageResponse:
    """Run model-agnostic follow-up chat using only the specified report's context."""
    return chat_service.send_message(report_id=report_id, message=payload.message)
