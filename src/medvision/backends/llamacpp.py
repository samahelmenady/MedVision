"""llama-server GGUF + mmproj HTTP backend placeholder (scheduled for Phase 3)."""

from __future__ import annotations

from medvision.backends.base import InferenceBackend
from medvision.core.exceptions import BackendUnavailableError
from medvision.schemas.analysis import BackendHealth
from medvision.schemas.common import BackendType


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
