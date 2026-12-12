"""Backend factory responsible for selecting and instantiating InferenceBackend."""

from __future__ import annotations

from medvision.backends.base import InferenceBackend
from medvision.backends.llamacpp import LlamaCppBackend
from medvision.backends.mock import MockBackend
from medvision.backends.transformers import TransformersBackend
from medvision.core.config import MedVisionSettings
from medvision.core.exceptions import BackendUnavailableError
from medvision.schemas.common import BackendType

__all__ = ["LlamaCppBackend", "TransformersBackend", "create_backend"]


def create_backend(settings: MedVisionSettings) -> InferenceBackend:
    """Instantiate the configured inference backend."""
    if settings.inference_backend == BackendType.MOCK.value:
        return MockBackend(model_id=settings.model_id)
    if settings.inference_backend == BackendType.TRANSFORMERS.value:
        return TransformersBackend(model_id=settings.model_id)
    if settings.inference_backend == BackendType.LLAMACPP_SERVER.value:
        return LlamaCppBackend(
            model_id=settings.model_id,
            server_url=settings.llamacpp_server_url,
            timeout_seconds=settings.llamacpp_timeout_seconds,
            health_timeout_seconds=settings.llamacpp_health_timeout_seconds,
            api_key=(
                settings.llamacpp_api_key.get_secret_value()
                if settings.llamacpp_api_key is not None
                else None
            ),
        )
    raise BackendUnavailableError(
        f"Unknown inference backend '{settings.inference_backend}'."
    )
