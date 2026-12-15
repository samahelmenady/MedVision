"""Shared upload size enforcement and clinical context parsing helpers for API routes."""

from __future__ import annotations

from fastapi import Request, UploadFile
from fastapi.responses import JSONResponse
from pydantic import ValidationError as PydanticValidationError
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from medvision.core.exceptions import PayloadTooLargeError, ValidationError
from medvision.schemas.analysis import ClinicalContext


class RequestBodyLimitMiddleware:
    """Enforce declared and streamed body limits before multipart parsing."""

    def __init__(self, app: ASGIApp, *, single_limit: int, comparison_limit: int) -> None:
        self.app = app
        self.limits = {
            "/api/v1/analyses": single_limit,
            "/api/v1/comparisons": comparison_limit,
        }

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        limit = self.limits.get(path) if scope.get("method") == "POST" else None
        if limit is None:
            await self.app(scope, receive, send)
            return

        headers = {key.lower(): value for key, value in scope.get("headers", [])}
        raw_length = headers.get(b"content-length")
        if raw_length is not None:
            try:
                content_length = int(raw_length)
            except ValueError:
                response = JSONResponse(
                    status_code=400,
                    content={
                        "error": {
                            "code": "validation_error",
                            "message": "Invalid Content-Length header.",
                            "details": {},
                        }
                    },
                )
                await response(scope, receive, send)
                return
            if content_length < 0 or content_length > limit:
                response = JSONResponse(
                    status_code=413,
                    content={
                        "error": {
                            "code": "payload_too_large",
                            "message": f"Request payload exceeds maximum allowed size ({limit} bytes).",
                            "details": {"max_bytes": limit},
                        }
                    },
                )
                await response(scope, receive, send)
                return

        received = 0

        exceeded = False

        async def limited_receive() -> Message:
            nonlocal received, exceeded
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    exceeded = True
                    return {
                        "type": "http.request",
                        "body": b"",
                        "more_body": False,
                    }
            return message

        async def limited_send(message: Message) -> None:
            if exceeded and message.get("type") == "http.response.start":
                response = JSONResponse(
                    status_code=413,
                    content={
                        "error": {
                            "code": "payload_too_large",
                            "message": f"Request payload exceeds maximum allowed size ({limit} bytes).",
                            "details": {"max_bytes": limit},
                        }
                    },
                )
                await response(scope, receive, send)
                return
            await send(message)

        await self.app(scope, limited_receive, limited_send)


def enforce_request_content_length(request: Request, max_bytes: int) -> None:
    """Reject requests whose declared Content-Length exceeds max_bytes before reading body."""
    raw_header = request.headers.get("content-length")
    if raw_header is None:
        return
    try:
        content_length = int(raw_header)
    except ValueError as exc:
        raise ValidationError("Invalid Content-Length header.") from exc
    if content_length < 0:
        raise ValidationError("Invalid negative Content-Length header.")
    if content_length > max_bytes:
        raise PayloadTooLargeError(
            f"Request payload exceeds maximum allowed size ({max_bytes} bytes).",
            details={"max_bytes": max_bytes},
        )


async def read_upload_bounded(
    upload: UploadFile,
    max_bytes: int,
    *,
    max_total_bytes: int | None = None,
    already_read_bytes: int = 0,
) -> bytes:
    """Read uploaded file in chunks and reject payloads exceeding per-file or total limits."""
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
        if max_total_bytes is not None and (already_read_bytes + total) > max_total_bytes:
            raise PayloadTooLargeError(
                f"Combined upload exceeds maximum allowed request size ({max_total_bytes} bytes).",
                details={"max_bytes": max_total_bytes},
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
        sanitized = [
            {"loc": err.get("loc"), "msg": err.get("msg"), "type": err.get("type")}
            for err in exc.errors()
        ]
        raise ValidationError(
            "Invalid clinical_context payload.",
            details={"errors": sanitized},
        ) from exc
    return ctx if ctx.has_any() else None
