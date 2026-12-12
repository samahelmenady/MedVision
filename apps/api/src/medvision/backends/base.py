"""Abstract inference backend interface for MedVision."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field

from PIL import Image

from medvision.schemas.analysis import BackendHealth, ClinicalContext, ImageMetadata
from medvision.schemas.chat import ChatTurn
from medvision.schemas.common import AnalysisType, BackendType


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
    clinical_context: ClinicalContext | None = None


@dataclass(frozen=True)
class ComparisonInferenceRequest:
    """Normalized two-image comparison inference request passed to any backend."""

    current_image: Image.Image
    prior_image: Image.Image
    current_metadata: ImageMetadata
    prior_metadata: ImageMetadata
    system_prompt: str
    user_query: str
    max_new_tokens: int
    temperature: float
    top_p: float
    do_sample: bool
    clinical_context: ClinicalContext | None = None


@dataclass(frozen=True)
class ChatInferenceRequest:
    """Model-agnostic follow-up chat request scoped to a single report."""

    report_id: str
    analysis_type: AnalysisType
    report_summary_context: str
    image_metadata: ImageMetadata
    history: tuple[ChatTurn, ...] = field(default_factory=tuple)
    user_message: str = ""
    system_prompt: str = ""
    max_new_tokens: int = 512
    temperature: float = 0.2
    top_p: float = 0.9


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
        """Run multimodal generation for the provided single image and prompts."""

    @abstractmethod
    def generate_comparison(self, request: ComparisonInferenceRequest) -> InferenceResult:
        """Run two-image comparison generation for current and prior images."""

    @abstractmethod
    def generate_chat(self, request: ChatInferenceRequest) -> InferenceResult:
        """Run report-scoped follow-up chat generation."""
