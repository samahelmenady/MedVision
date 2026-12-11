"""Shared upload size enforcement and clinical context parsing helpers for API routes."""

from __future__ import annotations

from fastapi import UploadFile
from pydantic import ValidationError as PydanticValidationError

from medvision.core.exceptions import PayloadTooLargeError, ValidationError
from medvision.schemas.analysis import ClinicalContext


async def read_upload_bounded(upload: UploadFile, max_bytes: int) -> bytes:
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


def parse_clinical_context(raw: str | None) -> ClinicalContext | None:
    """Validate optional JSON-encoded clinical_context form data."""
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
