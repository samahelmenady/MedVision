"""UI-agnostic orchestration pipeline for medical image analysis."""

from __future__ import annotations

import threading
import uuid

from aethra.backends.base import InferenceBackend, InferenceRequest
from aethra.core.config import AethraSettings
from aethra.core.exceptions import (
    BackendUnavailableError,
    InferenceExecutionError,
    ValidationError,
)
from aethra.core.logging import get_logger
from aethra.schemas.analysis import AnalysisResult
from aethra.schemas.common import AnalysisType
from aethra.services.image_service import ImageService
from aethra.services.prompt_service import PromptService
from aethra.services.report_service import ReportService

logger = get_logger(__name__)


class AnalysisPipeline:
    """Coordinates validation, image decoding, prompt prep, inference, and reporting."""

    def __init__(
        self,
        *,
        settings: AethraSettings,
        image_service: ImageService,
        prompt_service: PromptService,
        backend: InferenceBackend,
        report_service: ReportService,
    ) -> None:
        self._settings = settings
        self._image_service = image_service
        self._prompt_service = prompt_service
        self._backend = backend
        self._report_service = report_service
        self._inference_lock = threading.Lock()

    def run(
        self,
        *,
        image_bytes: bytes,
        filename: str,
        query: str,
        analysis_type: AnalysisType = AnalysisType.GENERAL,
    ) -> AnalysisResult:
        """Execute the full end-to-end analysis pipeline synchronously."""
        cleaned_query = query.strip()
        if not cleaned_query:
            raise ValidationError("Clinical query must not be empty.")
        if len(cleaned_query) > 4000:
            raise ValidationError(
                "Clinical query exceeds maximum length of 4000 characters.",
                details={"length": len(cleaned_query)},
            )

        processed = self._image_service.process_bytes(image_bytes, filename)
        system_prompt = self._prompt_service.get_system_prompt(analysis_type)

        if not self._backend.is_ready():
            health = self._backend.health()
            raise BackendUnavailableError(
                health.detail or f"Backend '{self._backend.backend_type.value}' is not ready.",
                details={"backend": self._backend.backend_type.value},
            )

        request = InferenceRequest(
            image=processed.image,
            system_prompt=system_prompt,
            user_query=cleaned_query,
            analysis_type=analysis_type,
            max_new_tokens=self._settings.max_new_tokens,
            temperature=self._settings.temperature,
            top_p=self._settings.top_p,
            do_sample=self._settings.do_sample,
        )

        with self._inference_lock:
            try:
                inference_result = self._backend.generate(request)
            except (BackendUnavailableError, InferenceExecutionError):
                raise
            except Exception as exc:  # noqa: BLE001
                logger.exception("Unexpected inference failure")
                raise InferenceExecutionError(
                    f"Inference failed: {exc}",
                    details={"backend": self._backend.backend_type.value},
                ) from exc

        analysis_id = str(uuid.uuid4())
        stored_report = self._report_service.create_and_save(
            analysis_id=analysis_id,
            raw_text=inference_result.text,
            query=cleaned_query,
            analysis_type=analysis_type,
            backend_used=inference_result.backend_type,
            model_id=inference_result.model_id,
            image_metadata=processed.metadata,
            finish_reason=inference_result.finish_reason,
        )

        return AnalysisResult(
            analysis_id=analysis_id,
            report_id=stored_report.report_id,
            created_at=stored_report.created_at,
            status="completed",
            backend_used=stored_report.backend_used,
            model_id=stored_report.model_id,
            analysis_type=stored_report.analysis_type,
            query=stored_report.query,
            image_metadata=stored_report.image_metadata,
            sections=stored_report.sections,
            raw_text=stored_report.raw_text,
            markdown=stored_report.markdown,
            truncated=stored_report.truncated,
            warnings=stored_report.warnings,
            disclaimer=stored_report.disclaimer,
        )
