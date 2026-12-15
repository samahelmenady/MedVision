"""FastAPI application factory and centralized error handling."""

from __future__ import annotations

from collections.abc import AsyncIterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from weakref import WeakKeyDictionary

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from medvision.api.routes import router
from medvision.api.uploads import RequestBodyLimitMiddleware
from medvision.backends.base import InferenceBackend
from medvision.backends.registry import create_backend
from medvision.core.config import MedVisionSettings, get_settings
from medvision.core.exceptions import MedVisionError
from medvision.core.logging import configure_logging, get_logger
from medvision.schemas.common import ErrorDetail, ErrorResponse
from medvision.services.chat_service import ChatService
from medvision.services.imaging import ImageService
from medvision.services.pipeline import AnalysisPipeline
from medvision.services.prompt_service import PromptService
from medvision.services.reporting import ReportService

logger = get_logger(__name__)


def create_app(
    *,
    settings: MedVisionSettings | None = None,
    backend: InferenceBackend | None = None,
) -> FastAPI:
    """Build and configure the FastAPI application with explicit dependencies."""
    cfg = settings or get_settings()
    configure_logging(cfg.log_level)

    active_backend = backend or create_backend(cfg)
    image_service = ImageService(cfg)
    prompt_service = PromptService()
    report_service = ReportService(cfg)
    pipeline = AnalysisPipeline(
        settings=cfg,
        image_service=image_service,
        prompt_service=prompt_service,
        backend=active_backend,
        report_service=report_service,
    )
    chat_service = ChatService(
        settings=cfg,
        report_service=report_service,
        prompt_service=prompt_service,
        backend=active_backend,
        inference_lock=pipeline.inference_lock,
    )

    analysis_executor = ThreadPoolExecutor(
        max_workers=cfg.max_concurrent_analyses,
        thread_name_prefix="medvision-analysis",
    )

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        if cfg.auto_cleanup_reports:
            removed = report_service.enforce_retention_policy()
            if removed:
                logger.info("Startup retention cleanup removed %d report(s).", removed)
        try:
            yield
        finally:
            analysis_executor.shutdown(wait=False, cancel_futures=True)

    app = FastAPI(
        title=cfg.app_name,
        version=cfg.app_version,
        description=(
            "MedVision Multimodal Medical Image Analysis API. "
            "For educational and research use only — NOT for clinical diagnosis."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    app.state.settings = cfg
    app.state.backend = active_backend
    app.state.report_service = report_service
    app.state.pipeline = pipeline
    app.state.chat_service = chat_service
    app.state.analysis_executor = analysis_executor
    app.state.analysis_semaphores = WeakKeyDictionary()

    app.add_middleware(
        RequestBodyLimitMiddleware,
        single_limit=cfg.max_single_request_bytes,
        comparison_limit=cfg.max_comparison_request_bytes,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Accept"],
    )

    @app.exception_handler(MedVisionError)
    async def handle_medvision_error(_request: Request, exc: MedVisionError) -> JSONResponse:
        payload = ErrorResponse(
            error=ErrorDetail(
                code=exc.error_code,
                message=exc.message,
                details=exc.details,
            )
        )
        return JSONResponse(status_code=exc.status_code, content=payload.model_dump())

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        sanitized = [
            {"loc": err.get("loc"), "msg": err.get("msg"), "type": err.get("type")}
            for err in exc.errors()
        ]
        payload = ErrorResponse(
            error=ErrorDetail(
                code="request_validation_error",
                message="Invalid request payload or parameters.",
                details={"errors": sanitized},
            )
        )
        return JSONResponse(status_code=422, content=payload.model_dump())

    @app.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        logger.error("Unhandled server exception (type=%s)", type(exc).__name__)
        payload = ErrorResponse(
            error=ErrorDetail(
                code="internal_server_error",
                message="An unexpected internal error occurred.",
            )
        )
        return JSONResponse(status_code=500, content=payload.model_dump())

    app.include_router(router, prefix=cfg.api_prefix)
    return app
