"""Unit tests for InferenceBackend, MockBackend, and UI-agnostic AnalysisPipeline."""

from __future__ import annotations

import logging

import numpy as np
import pytest

from medvision.backends.mock import MockBackend
from medvision.backends.registry import create_backend
from medvision.core.exceptions import (
    BackendUnavailableError,
    ImageProcessingError,
    InferenceExecutionError,
    ValidationError,
)
from medvision.schemas.analysis import ClinicalContext
from medvision.schemas.common import AnalysisType, BackendType
from medvision.services.image_service import ImageService
from medvision.services.pipeline import AnalysisPipeline
from medvision.services.prompt_service import PromptService
from medvision.services.report_service import ReportService
from tests.conftest import make_png_bytes, make_synthetic_dicom_bytes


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
        cfg = tmp_settings.model_copy(
            update={
                "inference_backend": backend_name,
                "llamacpp_server_url": "http://127.0.0.1:59999",
                "llamacpp_health_timeout_seconds": 0.5,
            }
        )
        backend = create_backend(cfg)
        assert backend.is_ready() is False
        assert backend.health().ready is False
        with pytest.raises(BackendUnavailableError):
            backend.generate(None)


def test_pipeline_passes_clinical_context_without_logging_sensitive_text(
    tmp_settings, caplog
) -> None:
    pipeline = _build_pipeline(tmp_settings)
    context = ClinicalContext(
        age=42,
        sex="female",
        symptoms="SYNTHETIC_COUGH_MARKER",
        clinical_history="SYNTHETIC_HISTORY_MARKER",
        examination_notes="PA upright synthetic phantom",
    )

    with caplog.at_level(logging.INFO):
        result = pipeline.run(
            image_bytes=make_png_bytes(48, 36),
            filename="synthetic_ctx.png",
            query="Evaluate synthetic study with context",
            analysis_type=AnalysisType.GENERAL,
            clinical_context=context,
        )

    assert result.clinical_context is not None
    assert result.clinical_context.age == 42
    assert result.clinical_context.sex == "female"
    assert "42" in result.markdown
    assert "SYNTHETIC_COUGH_MARKER" not in caplog.text
    assert "SYNTHETIC_HISTORY_MARKER" not in caplog.text


def test_pipeline_run_comparison_two_images_and_technical_safety(tmp_settings) -> None:
    pipeline = _build_pipeline(tmp_settings)
    current_png = make_png_bytes(64, 48)
    prior_dcm = make_synthetic_dicom_bytes(
        np.full((32, 32), 100, dtype=np.uint16),
        photometric="MONOCHROME1",
    )

    result = pipeline.run_comparison(
        current_bytes=current_png,
        current_filename="current.png",
        prior_bytes=prior_dcm,
        prior_filename="prior.dcm",
        query="Compare technical properties across two synthetic inputs",
    )

    assert result.backend_used == BackendType.MOCK
    assert result.analysis_type == AnalysisType.COMPARISON
    assert result.comparison_metadata is not None
    assert result.comparison_metadata.current_image.filename == "current.png"
    assert result.comparison_metadata.prior_image.filename == "prior.dcm"
    assert result.comparison_metadata.prior_image.monochrome1_inverted is True
    assert result.comparison_metadata.technical_differences
    assert result.structured_sections.limitations is not None
    assert "non-diagnostic" in result.raw_text.lower() or "placeholder" in result.raw_text.lower()

    with pytest.raises(ImageProcessingError):
        pipeline.run_comparison(
            current_bytes=current_png,
            current_filename="current.png",
            prior_bytes=b"not-valid-image",
            prior_filename="corrupt.png",
            query="Should fail on bad second image",
        )
