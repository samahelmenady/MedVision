"""Typed domain exceptions for AETHRA mapped to HTTP responses."""

from __future__ import annotations

from typing import Any


class AethraError(Exception):
    """Base exception for all AETHRA domain and application errors."""

    status_code: int = 500
    error_code: str = "internal_error"

    def __init__(self, message: str, *, details: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details or {}


class ValidationError(AethraError):
    """Raised when request inputs or query parameters fail validation."""

    status_code = 400
    error_code = "validation_error"


class UnsupportedMediaTypeError(AethraError):
    """Raised when an uploaded file format is unsupported or mismatched."""

    status_code = 415
    error_code = "unsupported_media_type"


class PayloadTooLargeError(AethraError):
    """Raised when an uploaded image exceeds configured size limits."""

    status_code = 413
    error_code = "payload_too_large"


class ImageProcessingError(AethraError):
    """Raised when a JPEG, PNG, or DICOM file cannot be safely decoded."""

    status_code = 400
    error_code = "image_processing_error"


class BackendUnavailableError(AethraError):
    """Raised when the configured inference backend is not ready or unsupported."""

    status_code = 503
    error_code = "backend_unavailable"


class InferenceExecutionError(AethraError):
    """Raised when the inference backend fails during generation."""

    status_code = 502
    error_code = "inference_error"


class ReportNotFoundError(AethraError):
    """Raised when a requested report identifier does not exist."""

    status_code = 404
    error_code = "report_not_found"


class PdfExportError(AethraError):
    """Raised when a report cannot be safely rendered to PDF (e.g., missing Unicode font)."""

    status_code = 500
    error_code = "pdf_export_error"
