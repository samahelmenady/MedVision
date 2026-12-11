"""Unit tests for report-scoped ChatService and cross-report isolation."""

from __future__ import annotations

import logging

import pytest

from medvision.backends.mock import MockBackend
from medvision.core.exceptions import (
    BackendUnavailableError,
    ReportNotFoundError,
    ValidationError,
)
from medvision.schemas.analysis import ImageMetadata
from medvision.schemas.common import AnalysisType, BackendType
from medvision.services.chat_service import ChatService
from medvision.services.prompt_service import PromptService
from medvision.services.report_service import ReportService


def _sample_meta(filename: str) -> ImageMetadata:
    return ImageMetadata(
        filename=filename,
        format="PNG",
        width=40,
        height=32,
        original_width=40,
        original_height=32,
        mode="RGB",
    )


def _create_report(report_service: ReportService, filename: str, raw_text: str) -> str:
    stored = report_service.create_and_save(
        analysis_id=f"analysis-{filename}",
        raw_text=raw_text,
        query=f"Inspect {filename}",
        analysis_type=AnalysisType.GENERAL,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_sample_meta(filename),
    )
    return stored.report_id


def test_chat_history_is_strictly_isolated_per_report(tmp_settings, caplog) -> None:
    report_service = ReportService(tmp_settings)
    chat_service = ChatService(
        settings=tmp_settings,
        report_service=report_service,
        prompt_service=PromptService(),
        backend=MockBackend(),
    )

    report_a = _create_report(
        report_service,
        "alpha_study.png",
        "FINDINGS:\nAlpha synthetic study findings.\nLIMITATIONS:\nMock output.",
    )
    report_b = _create_report(
        report_service,
        "beta_study.png",
        "FINDINGS:\nBeta synthetic study findings.\nLIMITATIONS:\nMock output.",
    )

    secret_question = "UNIQUE_ALPHA_CHAT_PHRASE_XYZ"
    with caplog.at_level(logging.INFO):
        reply_a = chat_service.send_message(report_id=report_a, message=secret_question)

    assert reply_a.report_id == report_a
    assert reply_a.backend_used == BackendType.MOCK
    assert reply_a.user_message.content == secret_question
    assert "mock" in reply_a.assistant_message.content.lower()
    assert "alpha_study.png" in reply_a.assistant_message.content
    assert (
        "not a diagnostic" in reply_a.assistant_message.content.lower()
        or "non-diagnostic" in reply_a.assistant_message.content.lower()
    )
    assert report_a[:8] in reply_a.assistant_message.content

    # Logs must NOT include raw chat message text
    assert secret_question not in caplog.text

    history_a = chat_service.get_history(report_a)
    history_b = chat_service.get_history(report_b)
    assert len(history_a.messages) == 2
    assert history_b.messages == []

    # Deleting report_a removes its chat history permanently
    report_service.delete_report(report_a)
    with pytest.raises(ReportNotFoundError):
        chat_service.get_history(report_a)
    with pytest.raises(ReportNotFoundError):
        chat_service.send_message(report_id=report_a, message="Still there?")


def test_chat_validation_and_backend_readiness(tmp_settings) -> None:
    report_service = ReportService(tmp_settings)
    report_id = _create_report(report_service, "sample.png", "FINDINGS:\nOk.")

    chat_service = ChatService(
        settings=tmp_settings,
        report_service=report_service,
        prompt_service=PromptService(),
        backend=MockBackend(),
    )

    with pytest.raises(ValidationError):
        chat_service.send_message(report_id=report_id, message="   ")

    with pytest.raises(ValidationError):
        chat_service.send_message(report_id=report_id, message="x" * 2001)

    with pytest.raises(ValidationError):
        chat_service.get_history("../invalid")

    offline_chat = ChatService(
        settings=tmp_settings,
        report_service=report_service,
        prompt_service=PromptService(),
        backend=MockBackend(ready=False),
    )
    with pytest.raises(BackendUnavailableError):
        offline_chat.send_message(report_id=report_id, message="Any findings?")
