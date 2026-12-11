"""FastAPI v1 health and readiness endpoint."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from aethra.api.dependencies import get_app_settings, get_backend
from aethra.backends.base import InferenceBackend
from aethra.core.config import AethraSettings
from aethra.schemas.analysis import HealthResponse

router = APIRouter()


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
