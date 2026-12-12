"""Hugging Face Transformers MedGemma backend placeholder (scheduled for Phase 3)."""

from __future__ import annotations

from medvision.backends.base import InferenceBackend
from medvision.core.exceptions import BackendUnavailableError
from medvision.schemas.analysis import BackendHealth
from medvision.schemas.common import BackendType


class TransformersBackend(InferenceBackend):
    """Placeholder for Hugging Face Transformers MedGemma backend (Phase 3)."""

    def __init__(self, model_id: str) -> None:
        self._model_id = model_id

    @property
    def backend_type(self) -> BackendType:
        return BackendType.TRANSFORMERS

    @property
    def model_id(self) -> str:
        return self._model_id

    def is_ready(self) -> bool:
        return False

    def health(self) -> BackendHealth:
        return BackendHealth(
            type=BackendType.TRANSFORMERS,
            ready=False,
            model_id=self._model_id,
            detail="TransformersBackend integration into MedVision is scheduled for Phase 3.",
        )

    def generate(self, request):  # noqa: ANN001, ANN201
        raise BackendUnavailableError(
            "TransformersBackend is not enabled. Use INFERENCE_BACKEND=mock.",
            details={"backend": self.backend_type.value},
        )

    def generate_comparison(self, request):  # noqa: ANN001, ANN201
        raise BackendUnavailableError(
            "TransformersBackend comparison is not enabled. Use INFERENCE_BACKEND=mock.",
            details={"backend": self.backend_type.value},
        )

    def generate_chat(self, request):  # noqa: ANN001, ANN201
        raise BackendUnavailableError(
            "TransformersBackend chat is not enabled. Use INFERENCE_BACKEND=mock.",
            details={"backend": self.backend_type.value},
        )
