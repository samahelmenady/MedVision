"""Abstract inference backend interface for AETHRA."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass

from PIL import Image

from aethra.schemas.analysis import BackendHealth
from aethra.schemas.common import AnalysisType, BackendType


@dataclass(frozen=True)
class InferenceRequest:
    """Normalized multimodal inference request passed to any backend."""

    image: Image.Image
    system_prompt: str
    user_query: str
    analysis_type: AnalysisType
    max_new_tokens: int
    temperature: float
    top_p: float
    do_sample: bool


@dataclass(frozen=True)
class InferenceResult:
    """Normalized inference output returned by any backend."""

    text: str
    backend_type: BackendType
    model_id: str
    finish_reason: str = "stop"
    tokens_generated: int | None = None


class InferenceBackend(ABC):
    """Contract implemented by Mock, Transformers, and llama.cpp backends."""

    @property
    @abstractmethod
    def backend_type(self) -> BackendType:
        """Identifier of this backend implementation."""

    @property
    @abstractmethod
    def model_id(self) -> str:
        """Model identifier or checkpoint name."""

    @abstractmethod
    def is_ready(self) -> bool:
        """Whether the backend can accept inference requests."""

    @abstractmethod
    def health(self) -> BackendHealth:
        """Return structured health state without revealing secrets."""

    @abstractmethod
    def generate(self, request: InferenceRequest) -> InferenceResult:
        """Run multimodal generation for the provided image and prompts."""
