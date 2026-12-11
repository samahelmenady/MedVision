"""Backend factory and Phase 3 architecture placeholders."""

from __future__ import annotations

from aethra.backends.base import InferenceBackend
from aethra.backends.mock import MockBackend
from aethra.core.config import AethraSettings
from aethra.core.exceptions import BackendUnavailableError
from aethra.schemas.analysis import BackendHealth
from aethra.schemas.common import BackendType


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
            detail="TransformersBackend integration into AETHRA v2 is scheduled for Phase 3.",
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


class LlamaCppBackend(InferenceBackend):
    """Placeholder for llama-server GGUF + mmproj HTTP backend (Phase 3)."""

    def __init__(self, model_id: str, server_url: str) -> None:
        self._model_id = model_id
        self._server_url = server_url

    @property
    def backend_type(self) -> BackendType:
        return BackendType.LLAMACPP_SERVER

    @property
    def model_id(self) -> str:
        return self._model_id

    def is_ready(self) -> bool:
        return False

    def health(self) -> BackendHealth:
        return BackendHealth(
            type=BackendType.LLAMACPP_SERVER,
            ready=False,
            model_id=self._model_id,
            detail="LlamaCppBackend is planned for Phase 3 after compatibility validation.",
        )

    def generate(self, request):  # noqa: ANN001, ANN201
        raise BackendUnavailableError(
            "LlamaCppBackend is not implemented yet. Use INFERENCE_BACKEND=mock.",
            details={"backend": self.backend_type.value, "server_url": self._server_url},
        )

    def generate_comparison(self, request):  # noqa: ANN001, ANN201
        raise BackendUnavailableError(
            "LlamaCppBackend comparison is not implemented yet. Use INFERENCE_BACKEND=mock.",
            details={"backend": self.backend_type.value, "server_url": self._server_url},
        )

    def generate_chat(self, request):  # noqa: ANN001, ANN201
        raise BackendUnavailableError(
            "LlamaCppBackend chat is not implemented yet. Use INFERENCE_BACKEND=mock.",
            details={"backend": self.backend_type.value, "server_url": self._server_url},
        )


def create_backend(settings: AethraSettings) -> InferenceBackend:
    """Instantiate the configured inference backend."""
    if settings.inference_backend == BackendType.MOCK.value:
        return MockBackend(model_id=settings.model_id)
    if settings.inference_backend == BackendType.TRANSFORMERS.value:
        return TransformersBackend(model_id=settings.model_id)
    if settings.inference_backend == BackendType.LLAMACPP_SERVER.value:
        return LlamaCppBackend(
            model_id=settings.model_id,
            server_url=settings.llamacpp_server_url,
        )
    raise BackendUnavailableError(
        f"Unknown inference backend '{settings.inference_backend}'."
    )
