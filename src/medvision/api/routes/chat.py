"""FastAPI v1 endpoints for report-scoped follow-up AI chat."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from medvision.api.dependencies import get_chat_service
from medvision.schemas.chat import (
    ChatHistoryResponse,
    ChatMessageRequest,
    ChatMessageResponse,
)
from medvision.schemas.common import ErrorResponse
from medvision.services.chat_service import ChatService

router = APIRouter()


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
