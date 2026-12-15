"""Model-agnostic follow-up AI chat service strictly isolated per report_id."""

from __future__ import annotations

import json
import threading
import uuid
from datetime import UTC, datetime
from pathlib import Path

from pydantic import TypeAdapter

from medvision.backends.base import ChatInferenceRequest, InferenceBackend
from medvision.core.config import MedVisionSettings
from medvision.core.exceptions import (
    BackendUnavailableError,
    InferenceExecutionError,
    MedVisionError,
    ReportNotFoundError,
    ValidationError,
)
from medvision.core.logging import get_logger
from medvision.schemas.chat import ChatHistoryResponse, ChatMessageResponse, ChatTurn
from medvision.services.prompt_service import PromptService
from medvision.services.reporting import ReportService

logger = get_logger(__name__)
_CHAT_LIST_ADAPTER = TypeAdapter(list[ChatTurn])


class ChatService:
    """Manages report-scoped follow-up conversations without cross-report context leaks."""

    def __init__(
        self,
        *,
        settings: MedVisionSettings,
        report_service: ReportService,
        prompt_service: PromptService,
        backend: InferenceBackend,
        inference_lock: threading.Lock | None = None,
    ) -> None:
        self._settings = settings
        self._report_service = report_service
        self._prompt_service = prompt_service
        self._backend = backend
        self._inference_lock = inference_lock or threading.Lock()

    def get_history(self, report_id: str) -> ChatHistoryResponse:
        """Return chat history exclusively for the validated report_id."""
        with self._report_service.bundle_lock(report_id):
            report = self._report_service.get_report(report_id)
            turns = self._load_turns(report.report_id)
        return ChatHistoryResponse(
            report_id=report.report_id,
            backend_used=self._backend.backend_type,
            messages=turns,
            disclaimer=self._settings.medical_disclaimer,
        )

    def send_message(self, *, report_id: str, message: str) -> ChatMessageResponse:
        """Send a follow-up question scoped strictly to the specified report_id."""
        cleaned = message.strip()
        if not cleaned:
            raise ValidationError("Follow-up chat message must not be empty.")
        if len(cleaned) > 2000:
            raise ValidationError(
                "Follow-up chat message exceeds 2000 characters.",
                details={"length": len(cleaned)},
            )

        # Ensure report exists (raises 400 on bad UUID or 404 if missing/deleted)
        report = self._report_service.get_report(report_id)

        if not self._backend.is_ready():
            health = self._backend.health()
            raise BackendUnavailableError(
                health.detail or f"Backend '{self._backend.backend_type.value}' is not ready.",
                details={"backend": self._backend.backend_type.value},
            )

        with self._report_service.bundle_lock(report.report_id):
            existing_turns = self._load_turns(report.report_id)

        request = ChatInferenceRequest(
            report_id=report.report_id,
            analysis_type=report.analysis_type,
            report_summary_context=report.raw_text[:3000],
            image_metadata=report.image_metadata,
            history=tuple(existing_turns[-12:]),
            user_message=cleaned,
            system_prompt=self._prompt_service.get_chat_system_prompt(),
            max_new_tokens=min(self._settings.max_new_tokens, 768),
            temperature=self._settings.temperature,
            top_p=self._settings.top_p,
        )

        with self._inference_lock:
            try:
                result = self._backend.generate_chat(request)
            except (BackendUnavailableError, InferenceExecutionError):
                raise
            except Exception as exc:  # noqa: BLE001
                logger.error(
                    "Unexpected chat inference failure for report '%s' (type=%s)",
                    report.report_id,
                    type(exc).__name__,
                )
                raise InferenceExecutionError(
                    "Chat inference failed due to an unexpected backend error.",
                    details={"backend": self._backend.backend_type.value},
                ) from exc

        truncated, warnings = self._report_service.detect_truncation(
            result.text,
            result.finish_reason,
        )

        now = datetime.now(UTC)
        user_turn = ChatTurn(
            turn_id=str(uuid.uuid4()),
            role="user",
            content=cleaned,
            created_at=now,
        )
        assistant_turn = ChatTurn(
            turn_id=str(uuid.uuid4()),
            role="assistant",
            content=result.text.strip(),
            created_at=datetime.now(UTC),
            backend_used=result.backend_type,
        )

        with self._report_service.bundle_lock(report.report_id):
            bundle_dir = self._report_service.resolve_bundle_dir(report.report_id)
            if not (bundle_dir / "report.json").exists():
                raise ReportNotFoundError(
                    f"Report '{report.report_id}' was deleted before chat turn could be saved.",
                    details={"report_id": report.report_id},
                )
            updated_turns = [*self._load_turns(report.report_id), user_turn, assistant_turn]
            self._save_turns(report.report_id, updated_turns)

        logger.info(
            "Recorded chat turn for report '%s' (total_turns=%d)",
            report.report_id,
            len(updated_turns),
        )
        return ChatMessageResponse(
            report_id=report.report_id,
            user_message=user_turn,
            assistant_message=assistant_turn,
            messages=updated_turns,
            backend_used=result.backend_type,
            truncated=truncated,
            warnings=warnings,
            disclaimer=self._settings.medical_disclaimer,
        )

    def _chat_file(self, report_id: str) -> Path:
        return self._report_service.resolve_bundle_dir(report_id) / "chat.json"

    def _load_turns(self, report_id: str) -> list[ChatTurn]:
        chat_path = self._chat_file(report_id)
        if not chat_path.exists():
            return []
        try:
            raw = json.loads(chat_path.read_text(encoding="utf-8"))
            return _CHAT_LIST_ADAPTER.validate_python(raw)
        except Exception as exc:  # noqa: BLE001
            logger.warning(
                "Unreadable chat history for report '%s' (type=%s)",
                report_id,
                type(exc).__name__,
            )
            raise MedVisionError(
                "Stored chat history is unreadable or corrupted.",
                details={"report_id": report_id},
            ) from exc

    def _save_turns(self, report_id: str, turns: list[ChatTurn]) -> None:
        chat_path = self._chat_file(report_id)
        serialized = _CHAT_LIST_ADAPTER.dump_json(turns, indent=2).decode("utf-8")
        self._report_service.atomic_write_text(chat_path, serialized)
