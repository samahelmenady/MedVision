"""Deterministic offline MockBackend for testing and local non-diagnostic development."""

from __future__ import annotations

import numpy as np

from medvision.backends.base import (
    ChatInferenceRequest,
    ComparisonInferenceRequest,
    InferenceBackend,
    InferenceRequest,
    InferenceResult,
)
from medvision.core.exceptions import InferenceExecutionError
from medvision.schemas.analysis import BackendHealth, ClinicalContext
from medvision.schemas.common import AnalysisType, BackendType


class MockBackend(InferenceBackend):
    """Deterministic offline inference backend that inspects image properties."""

    def __init__(
        self,
        *,
        model_id: str = "mock-medgemma-offline",
        ready: bool = True,
        simulate_truncation: bool = False,
        simulate_failure: bool = False,
    ) -> None:
        self._model_id = model_id
        self._ready = ready
        self._simulate_truncation = simulate_truncation
        self._simulate_failure = simulate_failure

    @property
    def backend_type(self) -> BackendType:
        return BackendType.MOCK

    @property
    def model_id(self) -> str:
        return self._model_id

    def is_ready(self) -> bool:
        return self._ready

    def health(self) -> BackendHealth:
        return BackendHealth(
            type=BackendType.MOCK,
            ready=self._ready,
            model_id=self._model_id,
            detail="Deterministic offline mock backend active (no model weights loaded).",
        )

    def generate(self, request: InferenceRequest) -> InferenceResult:
        if self._simulate_failure:
            raise InferenceExecutionError("Simulated inference backend failure.")

        arr = np.asarray(request.image, dtype=np.float32)
        mean_intensity = float(arr.mean())
        w, h = request.image.size

        if self._simulate_truncation:
            return InferenceResult(
                text=(
                    "FINDINGS:\n"
                    f"Simulated mock observation on {w}x{h} RGB image "
                    f"(mean intensity {mean_intensity:.1f}) showing incomplete sentence"
                ),
                backend_type=BackendType.MOCK,
                model_id=self._model_id,
                finish_reason="length",
                tokens_generated=request.max_new_tokens,
            )

        body = self._format_mock_response(
            analysis_type=request.analysis_type,
            query=request.user_query,
            width=w,
            height=h,
            mean_intensity=mean_intensity,
            clinical_context=request.clinical_context,
        )
        return InferenceResult(
            text=body,
            backend_type=BackendType.MOCK,
            model_id=self._model_id,
            finish_reason="stop",
            tokens_generated=len(body.split()),
        )

    def generate_comparison(self, request: ComparisonInferenceRequest) -> InferenceResult:
        """Return strictly technical comparison data in MockBackend (never clinical progression claims)."""
        if self._simulate_failure:
            raise InferenceExecutionError("Simulated comparison backend failure.")

        cur_arr = np.asarray(request.current_image, dtype=np.float32)
        pri_arr = np.asarray(request.prior_image, dtype=np.float32)
        cur_mean = float(cur_arr.mean())
        pri_mean = float(pri_arr.mean())
        delta_mean = cur_mean - pri_mean

        cur_meta = request.current_metadata
        pri_meta = request.prior_metadata
        ctx_line = self._context_summary(request.clinical_context)

        body = (
            "COMPARISON:\n"
            f"Technical side-by-side comparison only (non-diagnostic MockBackend). "
            f"Current image: {cur_meta.filename} ({cur_meta.width}x{cur_meta.height}, {cur_meta.format}). "
            f"Prior image: {pri_meta.filename} ({pri_meta.width}x{pri_meta.height}, {pri_meta.format}). "
            f"{ctx_line}\n\n"
            "FINDINGS:\n"
            f"1. Geometry comparison: Current {cur_meta.width}x{cur_meta.height} px vs Prior {pri_meta.width}x{pri_meta.height} px.\n"
            f"2. Mean intensity: Current {cur_mean:.1f}/255 vs Prior {pri_mean:.1f}/255 (delta {delta_mean:+.1f}).\n"
            f"3. Query received: {request.user_query}.\n\n"
            "IMPRESSION:\n"
            "Technical comparison metadata verified offline. No diagnostic assessment of disease improvement or worsening is performed.\n\n"
            "LIMITATIONS:\n"
            "MockBackend is active without MedGemma weights. Clinical comparison requires a verified multimodal model and clinician review."
        )
        return InferenceResult(
            text=body,
            backend_type=BackendType.MOCK,
            model_id=self._model_id,
            finish_reason="stop",
            tokens_generated=len(body.split()),
        )

    def generate_chat(self, request: ChatInferenceRequest) -> InferenceResult:
        """Return deterministic, report-scoped mock follow-up response."""
        if self._simulate_failure:
            raise InferenceExecutionError("Simulated chat backend failure.")

        meta = request.image_metadata
        turn_count = len(request.history)
        text = (
            f"[Mock Follow-up · Non-diagnostic Placeholder | Report {request.report_id[:8]}]\n"
            f"This is a deterministic offline response (MedGemma is not loaded). "
            f"Scoped exclusively to report {request.report_id[:8]} ({request.analysis_type.value}) for "
            f"image '{meta.filename}' ({meta.width}x{meta.height}, {meta.format}), with {turn_count} prior chat turn(s). "
            f"Your question was received (\"{request.user_message[:120]}\"). "
            f"Real multimodal follow-up reasoning will be enabled once the MedGemma backend is connected."
        )
        return InferenceResult(
            text=text,
            backend_type=BackendType.MOCK,
            model_id=self._model_id,
            finish_reason="stop",
            tokens_generated=len(text.split()),
        )

    @staticmethod
    def _context_summary(clinical_context: ClinicalContext | None) -> str:
        if clinical_context is None or not clinical_context.has_any():
            return "Clinical context: None provided."
        parts: list[str] = []
        if clinical_context.age is not None:
            parts.append(f"Age={clinical_context.age}")
        if clinical_context.sex is not None:
            parts.append(f"Sex={clinical_context.sex}")
        if clinical_context.symptoms:
            parts.append(f"Symptoms={clinical_context.symptoms}")
        if clinical_context.clinical_history:
            parts.append(f"History={clinical_context.clinical_history}")
        if clinical_context.examination_notes:
            parts.append(f"ExamNotes={clinical_context.examination_notes}")
        return "Clinical context provided (mock echo only): " + "; ".join(parts) + "."

    @classmethod
    def _format_mock_response(
        cls,
        *,
        analysis_type: AnalysisType,
        query: str,
        width: int,
        height: int,
        mean_intensity: float,
        clinical_context: ClinicalContext | None,
    ) -> str:
        stats_note = (
            f"Processed synthetic/test input ({width}x{height}, RGB, "
            f"mean pixel intensity {mean_intensity:.1f}/255)."
        )
        ctx_note = cls._context_summary(clinical_context)
        limitations = (
            "LIMITATIONS:\n"
            "Generated by offline MockBackend for workflow testing only. "
            "No real MedGemma vision-language inference was executed."
        )

        if analysis_type == AnalysisType.REPORT:
            return (
                "TECHNIQUE:\n"
                f"{stats_note} {ctx_note}\n\n"
                "COMPARISON:\n"
                "Not provided.\n\n"
                "FINDINGS:\n"
                f"Mock evaluation executed for query: {query}. No real diagnostic inference run.\n\n"
                "IMPRESSION:\n"
                "Offline mock pipeline verification completed successfully.\n\n"
                f"{limitations}"
            )

        if analysis_type == AnalysisType.FINDINGS:
            return (
                "FINDINGS:\n"
                f"1. Input Geometry: {width}x{height} RGB frame verified.\n"
                f"2. Intensity Profile: Mean luminance {mean_intensity:.1f}/255.\n"
                f"3. Context: {ctx_note}\n\n"
                "SUMMARY:\n"
                "Mock backend output for automated pipeline verification only.\n\n"
                f"{limitations}"
            )

        if analysis_type == AnalysisType.DIFFERENTIAL:
            return (
                "FINDINGS:\n"
                f"{stats_note} {ctx_note}\n\n"
                "DIFFERENTIAL DIAGNOSIS:\n"
                "Not generated in offline MockBackend mode. Connect verified MedGemma backend in Phase 3.\n\n"
                f"{limitations}"
            )

        if analysis_type == AnalysisType.COMPARISON:
            return (
                "COMPARISON:\n"
                "Non-diagnostic offline mock output — not for clinical use. "
                "Single-image baseline note only; for side-by-side two-image comparison use /api/v1/comparisons.\n\n"
                "FINDINGS:\n"
                f"{stats_note} {ctx_note}\n\n"
                f"{limitations}"
            )

        if analysis_type == AnalysisType.PATIENT_FRIENDLY:
            return (
                "SUMMARY:\n"
                "Non-diagnostic offline mock output — not for clinical use. "
                f"Your image ({width}x{height}) was processed cleanly. Please consult a healthcare professional for real medical interpretation.\n\n"
                f"{limitations}"
            )

        return (
            "OVERVIEW:\n"
            f"Non-diagnostic offline mock output — not for clinical use. {stats_note} {ctx_note}\n\n"
            "FINDINGS:\n"
            f"Mock analysis response for query: {query}.\n\n"
            "ASSESSMENT:\n"
            "Offline pipeline test complete.\n\n"
            f"{limitations}"
        )
