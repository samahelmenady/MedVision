"""Unit tests for InferenceBackend, MockBackend, and UI-agnostic AnalysisPipeline."""

from __future__ import annotations

import pytest

from aethra.backends.mock import MockBackend
from aethra.backends.registry import create_backend
from aethra.core.exceptions import (
    BackendUnavailableError,
    InferenceExecutionError,
    ValidationError,
)
from aethra.schemas.common import AnalysisType, BackendType
from aethra.services.image_service import ImageService
from aethra.services.pipeline import AnalysisPipeline
from aethra.services.prompt_service import PromptService
from aethra.services.report_service import ReportService
from tests.conftest import make_png_bytes


def _build_pipeline(tmp_settings, backend=None) -> AnalysisPipeline:
    return AnalysisPipeline(
        settings=tmp_settings,
        image_service=ImageService(tmp_settings),
        prompt_service=PromptService(),
        backend=backend or MockBackend(),
        report_service=ReportService(tmp_settings),
    )


@pytest.mark.parametrize("mode", list(AnalysisType))
def test_pipeline_runs_all_modes_with_mock_backend(tmp_settings, mode: AnalysisType) -> None:
    pipeline = _build_pipeline(tmp_settings)
    result = pipeline.run(
        image_bytes=make_png_bytes(40, 30),
        filename="synthetic.png",
        query="Describe synthetic input",
        analysis_type=mode,
    )
    assert result.backend_used == BackendType.MOCK
    assert result.analysis_type == mode
    assert result.image_metadata.width == 40
    assert result.image_metadata.height == 30
    assert result.truncated is False
    assert "Educational and research use only" in result.disclaimer
    assert "mock" in result.raw_text.lower()
    assert len(result.sections) >= 1


def test_pipeline_validation_truncation_and_error_paths(tmp_settings) -> None:
    pipeline = _build_pipeline(tmp_settings)

    with pytest.raises(ValidationError):
        pipeline.run(image_bytes=make_png_bytes(), filename="a.png", query="   ")

    with pytest.raises(ValidationError):
        pipeline.run(image_bytes=make_png_bytes(), filename="a.png", query="x" * 4001)

    trunc_pipeline = _build_pipeline(tmp_settings, backend=MockBackend(simulate_truncation=True))
    trunc_res = trunc_pipeline.run(
        image_bytes=make_png_bytes(),
        filename="a.png",
        query="Check truncation",
    )
    assert trunc_res.truncated is True
    assert trunc_res.warnings

    failing_pipeline = _build_pipeline(tmp_settings, backend=MockBackend(simulate_failure=True))
    with pytest.raises(InferenceExecutionError):
        failing_pipeline.run(image_bytes=make_png_bytes(), filename="a.png", query="Fail")

    unready_pipeline = _build_pipeline(tmp_settings, backend=MockBackend(ready=False))
    with pytest.raises(BackendUnavailableError):
        unready_pipeline.run(image_bytes=make_png_bytes(), filename="a.png", query="Unready")


def test_phase3_backend_placeholders_fail_safely(tmp_settings) -> None:
    for backend_name in ("transformers", "llamacpp_server"):
        cfg = tmp_settings.model_copy(update={"inference_backend": backend_name})
        backend = create_backend(cfg)
        assert backend.is_ready() is False
        assert backend.health().ready is False
        with pytest.raises(BackendUnavailableError):
            backend.generate(None)
