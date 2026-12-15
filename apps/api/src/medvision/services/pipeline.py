"""UI-agnostic orchestration pipeline for single-image analysis and two-image comparison."""

from __future__ import annotations

import threading
import uuid

from medvision.backends.base import (
    ComparisonInferenceRequest,
    InferenceBackend,
    InferenceRequest,
)
from medvision.core.config import MedVisionSettings
from medvision.core.exceptions import (
    BackendUnavailableError,
    InferenceExecutionError,
    ValidationError,
)
from medvision.core.logging import get_logger
from medvision.schemas.analysis import (
    AnalysisResult,
    ClinicalContext,
    ComparisonMetadata,
    ImageMetadata,
)
from medvision.schemas.common import AnalysisType
from medvision.services.imaging import ImageService
from medvision.services.prompt_service import PromptService
from medvision.services.reporting import ReportService

logger = get_logger(__name__)


class AnalysisPipeline:
    """Coordinates validation, image decoding, prompt prep, inference, and reporting."""

    def __init__(
        self,
        *,
        settings: MedVisionSettings,
        image_service: ImageService,
        prompt_service: PromptService,
        backend: InferenceBackend,
        report_service: ReportService,
        inference_lock: threading.Lock | None = None,
    ) -> None:
        self._settings = settings
        self._image_service = image_service
        self._prompt_service = prompt_service
        self._backend = backend
        self._report_service = report_service
        self._inference_lock = inference_lock or threading.Lock()

    @property
    def inference_lock(self) -> threading.Lock:
        return self._inference_lock

    def run(
        self,
        *,
        image_bytes: bytes,
        filename: str,
        query: str,
        analysis_type: AnalysisType = AnalysisType.GENERAL,
        clinical_context: ClinicalContext | None = None,
    ) -> AnalysisResult:
        """Execute single-image analysis pipeline synchronously."""
        cleaned_query = self._validate_query(query)
        processed = self._image_service.process_bytes(image_bytes, filename)
        system_prompt = self._prompt_service.get_system_prompt(analysis_type)
        prepared_query = self._prompt_service.build_user_prompt(cleaned_query, clinical_context)

        self._ensure_backend_ready()

        request = InferenceRequest(
            image=processed.image,
            system_prompt=system_prompt,
            user_query=prepared_query,
            analysis_type=analysis_type,
            max_new_tokens=self._settings.max_new_tokens,
            temperature=self._settings.temperature,
            top_p=self._settings.top_p,
            do_sample=self._settings.do_sample,
            clinical_context=clinical_context,
        )

        with self._inference_lock:
            try:
                inference_result = self._backend.generate(request)
            except (BackendUnavailableError, InferenceExecutionError):
                raise
            except Exception as exc:  # noqa: BLE001
                logger.error("Unexpected inference failure (type=%s)", type(exc).__name__)
                raise InferenceExecutionError(
                    "Inference failed due to an unexpected backend error.",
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
            clinical_context=clinical_context,
            finish_reason=inference_result.finish_reason,
        )

        logger.info(
            "Completed analysis '%s' (mode=%s, has_clinical_context=%s)",
            stored_report.report_id,
            analysis_type.value,
            bool(clinical_context and clinical_context.has_any()),
        )
        return self._to_analysis_result(analysis_id, stored_report)

    def run_comparison(
        self,
        *,
        current_bytes: bytes,
        current_filename: str,
        prior_bytes: bytes,
        prior_filename: str,
        query: str,
        clinical_context: ClinicalContext | None = None,
    ) -> AnalysisResult:
        """Execute two-image comparison pipeline (current vs prior)."""
        cleaned_query = self._validate_query(query)
        current_processed = self._image_service.process_bytes(current_bytes, current_filename)
        prior_processed = self._image_service.process_bytes(prior_bytes, prior_filename)

        self._ensure_backend_ready()

        comparison_meta = ComparisonMetadata(
            current_image=current_processed.metadata,
            prior_image=prior_processed.metadata,
            technical_differences=self._compute_technical_differences(
                current_processed.metadata,
                prior_processed.metadata,
            ),
        )

        request = ComparisonInferenceRequest(
            current_image=current_processed.image,
            prior_image=prior_processed.image,
            current_metadata=current_processed.metadata,
            prior_metadata=prior_processed.metadata,
            system_prompt=self._prompt_service.get_comparison_system_prompt(),
            user_query=self._prompt_service.build_user_prompt(cleaned_query, clinical_context),
            max_new_tokens=self._settings.max_new_tokens,
            temperature=self._settings.temperature,
            top_p=self._settings.top_p,
            do_sample=self._settings.do_sample,
            clinical_context=clinical_context,
        )

        with self._inference_lock:
            try:
                inference_result = self._backend.generate_comparison(request)
            except (BackendUnavailableError, InferenceExecutionError):
                raise
            except Exception as exc:  # noqa: BLE001
                logger.error("Unexpected comparison inference failure (type=%s)", type(exc).__name__)
                raise InferenceExecutionError(
                    "Comparison inference failed due to an unexpected backend error.",
                    details={"backend": self._backend.backend_type.value},
                ) from exc

        analysis_id = str(uuid.uuid4())
        stored_report = self._report_service.create_and_save(
            analysis_id=analysis_id,
            raw_text=inference_result.text,
            query=cleaned_query,
            analysis_type=AnalysisType.COMPARISON,
            backend_used=inference_result.backend_type,
            model_id=inference_result.model_id,
            image_metadata=current_processed.metadata,
            clinical_context=clinical_context,
            comparison_metadata=comparison_meta,
            finish_reason=inference_result.finish_reason,
        )

        logger.info(
            "Completed two-image comparison '%s' (has_clinical_context=%s)",
            stored_report.report_id,
            bool(clinical_context and clinical_context.has_any()),
        )
        return self._to_analysis_result(analysis_id, stored_report)

    @staticmethod
    def _validate_query(query: str) -> str:
        cleaned_query = query.strip()
        if not cleaned_query:
            raise ValidationError("Clinical query must not be empty.")
        if len(cleaned_query) > 4000:
            raise ValidationError(
                "Clinical query exceeds maximum length of 4000 characters.",
                details={"length": len(cleaned_query)},
            )
        return cleaned_query

    def _ensure_backend_ready(self) -> None:
        if not self._backend.is_ready():
            health = self._backend.health()
            raise BackendUnavailableError(
                health.detail or f"Backend '{self._backend.backend_type.value}' is not ready.",
                details={"backend": self._backend.backend_type.value},
            )

    @staticmethod
    def _compute_technical_differences(
        current: ImageMetadata,
        prior: ImageMetadata,
    ) -> dict[str, str]:
        return {
            "resolution": (
                "Matched"
                if (current.width, current.height) == (prior.width, prior.height)
                else f"Different ({current.width}x{current.height} vs {prior.width}x{prior.height})"
            ),
            "format": (
                current.format
                if current.format == prior.format
                else f"Different ({current.format} vs {prior.format})"
            ),
            "modality": (
                current.modality or "N/A"
                if current.modality == prior.modality
                else f"Different ({current.modality or 'N/A'} vs {prior.modality or 'N/A'})"
            ),
            "photometric_interpretation": (
                current.photometric_interpretation or "N/A"
                if current.photometric_interpretation == prior.photometric_interpretation
                else f"Different ({current.photometric_interpretation or 'N/A'} vs {prior.photometric_interpretation or 'N/A'})"
            ),
        }

    @staticmethod
    def _to_analysis_result(analysis_id: str, stored_report) -> AnalysisResult:  # noqa: ANN001
        return AnalysisResult(
            analysis_id=analysis_id,
            report_id=stored_report.report_id,
            created_at=stored_report.created_at,
            status="completed",
            backend_used=stored_report.backend_used,
            model_id=stored_report.model_id,
            analysis_type=stored_report.analysis_type,
            query=stored_report.query,
            clinical_context=stored_report.clinical_context,
            image_metadata=stored_report.image_metadata,
            comparison_metadata=stored_report.comparison_metadata,
            sections=stored_report.sections,
            structured_sections=stored_report.structured_sections,
            raw_text=stored_report.raw_text,
            markdown=stored_report.markdown,
            truncated=stored_report.truncated,
            warnings=stored_report.warnings,
            disclaimer=stored_report.disclaimer,
        )
