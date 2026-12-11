"""FastAPI dependency providers."""

from __future__ import annotations

from fastapi import Request

from aethra.backends.base import InferenceBackend
from aethra.core.config import AethraSettings
from aethra.services.chat_service import ChatService
from aethra.services.pipeline import AnalysisPipeline
from aethra.services.report_service import ReportService


def get_app_settings(request: Request) -> AethraSettings:
    return request.app.state.settings


def get_backend(request: Request) -> InferenceBackend:
    return request.app.state.backend


def get_report_service(request: Request) -> ReportService:
    return request.app.state.report_service


def get_pipeline(request: Request) -> AnalysisPipeline:
    return request.app.state.pipeline


def get_chat_service(request: Request) -> ChatService:
    return request.app.state.chat_service
