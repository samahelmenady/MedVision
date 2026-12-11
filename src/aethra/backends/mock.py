"""Deterministic offline MockBackend for Phase 2 testing and API verification."""

from __future__ import annotations

import numpy as np

from aethra.backends.base import InferenceBackend, InferenceRequest, InferenceResult
from aethra.core.exceptions import InferenceExecutionError
from aethra.schemas.analysis import BackendHealth
from aethra.schemas.common import AnalysisType, BackendType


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
        )
        return InferenceResult(
            text=body,
            backend_type=BackendType.MOCK,
            model_id=self._model_id,
            finish_reason="stop",
            tokens_generated=len(body.split()),
        )

    @staticmethod
    def _format_mock_response(
        *,
        analysis_type: AnalysisType,
        query: str,
        width: int,
        height: int,
        mean_intensity: float,
    ) -> str:
        stats_note = (
            f"Processed synthetic/test input ({width}x{height}, RGB, "
            f"mean pixel intensity {mean_intensity:.1f}/255)."
        )

        if analysis_type == AnalysisType.REPORT:
            return (
                "TECHNIQUE:\n"
                f"{stats_note} Non-diagnostic offline mock output.\n\n"
                "COMPARISON:\n"
                "Not provided.\n\n"
                "FINDINGS:\n"
                f"Mock evaluation executed for query: {query}. No real diagnostic inference run.\n\n"
                "IMPRESSION:\n"
                "Offline mock pipeline verification completed successfully."
            )

        if analysis_type == AnalysisType.FINDINGS:
            return (
                "FINDINGS:\n"
                f"1. Input Geometry: {width}x{height} RGB frame verified.\n"
                f"2. Intensity Profile: Mean luminance {mean_intensity:.1f}/255.\n\n"
                "SUMMARY:\n"
                "Mock backend output for automated pipeline verification only."
            )

        if analysis_type == AnalysisType.DIFFERENTIAL:
            return (
                "FINDINGS:\n"
                f"{stats_note}\n\n"
                "DIFFERENTIAL DIAGNOSIS:\n"
                "Not applicable in offline MockBackend mode. Connect verified model backend in Phase 3."
            )

        if analysis_type == AnalysisType.COMPARISON:
            return (
                "COMPARISON:\n"
                "Non-diagnostic offline mock output — not for clinical use. "
                "Single-image baseline note only; true two-image comparison requires Phase 5 verification.\n\n"
                "FINDINGS:\n"
                f"{stats_note}"
            )

        if analysis_type == AnalysisType.PATIENT_FRIENDLY:
            return (
                "SUMMARY:\n"
                "Non-diagnostic offline mock output — not for clinical use. "
                f"Your image ({width}x{height}) was processed cleanly. Please consult a healthcare professional for real medical interpretation."
            )

        return (
            "OVERVIEW:\n"
            f"Non-diagnostic offline mock output — not for clinical use. {stats_note}\n\n"
            "FINDINGS:\n"
            f"Mock analysis response for query: {query}.\n\n"
            "ASSESSMENT:\n"
            "Offline pipeline test complete."
        )
