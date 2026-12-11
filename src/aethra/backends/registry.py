"""Backend factory responsible for selecting and instantiating InferenceBackend."""

from __future__ import annotations

from aethra.backends.base import InferenceBackend
from aethra.backends.llamacpp import LlamaCppBackend
from aethra.backends.mock import MockBackend
from aethra.backends.transformers import TransformersBackend
from aethra.core.config import AethraSettings
from aethra.core.exceptions import BackendUnavailableError
from aethra.schemas.common import BackendType

__all__ = ["LlamaCppBackend", "TransformersBackend", "create_backend"]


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
