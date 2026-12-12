"""Pydantic schemas for report-scoped follow-up AI chat."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from medvision.schemas.common import BackendType


class ChatTurn(BaseModel):
    """Single user or assistant turn bound to a specific report."""

    turn_id: str
    role: Literal["user", "assistant"]
    content: str
    created_at: datetime
    backend_used: BackendType | None = None


class ChatMessageRequest(BaseModel):
    """Request payload for `POST /api/v1/reports/{report_id}/chat`."""

    message: str = Field(..., min_length=1, max_length=2000)

    @field_validator("message")
    @classmethod
    def _strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Chat message must not be empty.")
        return cleaned


class ChatHistoryResponse(BaseModel):
    """Response payload for `GET /api/v1/reports/{report_id}/chat`."""

    report_id: str
    backend_used: BackendType
    messages: list[ChatTurn] = Field(default_factory=list)
    disclaimer: str


class ChatMessageResponse(BaseModel):
    """Response payload for `POST /api/v1/reports/{report_id}/chat`."""

    report_id: str
    user_message: ChatTurn
    assistant_message: ChatTurn
    messages: list[ChatTurn] = Field(default_factory=list)
    backend_used: BackendType
    truncated: bool = False
    warnings: list[str] = Field(default_factory=list)
    disclaimer: str
