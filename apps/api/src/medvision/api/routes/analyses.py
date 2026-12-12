"""FastAPI v1 endpoints for single-image analysis and two-image comparison."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, UploadFile

from medvision.api.dependencies import get_app_settings, get_pipeline
from medvision.api.uploads import parse_clinical_context, read_upload_bounded
from medvision.core.config import MedVisionSettings
from medvision.core.exceptions import ValidationError
from medvision.schemas.analysis import AnalysisResult
from medvision.schemas.common import AnalysisType, ErrorResponse
from medvision.services.pipeline import AnalysisPipeline

router = APIRouter()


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
    settings: Annotated[MedVisionSettings, Depends(get_app_settings)],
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

    parsed_context = parse_clinical_context(clinical_context)
    payload = await read_upload_bounded(image, settings.max_image_size_bytes)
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
    settings: Annotated[MedVisionSettings, Depends(get_app_settings)],
    pipeline: Annotated[AnalysisPipeline, Depends(get_pipeline)],
    query: Annotated[str, Form(min_length=1, max_length=4000)] = (
        "Compare the current and prior medical images and summarize structural differences."
    ),
    clinical_context: Annotated[str | None, Form()] = None,
) -> AnalysisResult:
    """Validate both images independently, compare technically, and store a comparison report."""
    if not current_image.filename or not prior_image.filename:
        raise ValidationError("Both current_image and prior_image must include filenames.")

    parsed_context = parse_clinical_context(clinical_context)
    current_bytes = await read_upload_bounded(current_image, settings.max_image_size_bytes)
    prior_bytes = await read_upload_bounded(prior_image, settings.max_image_size_bytes)

    return pipeline.run_comparison(
        current_bytes=current_bytes,
        current_filename=current_image.filename,
        prior_bytes=prior_bytes,
        prior_filename=prior_image.filename,
        query=query,
        clinical_context=parsed_context,
    )
