"""Unit tests for the Phase 4 evaluation framework, metrics, manifest, and runner safety."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
from evaluation.metrics import (
    compute_clinical_metrics,
    compute_contract_pass_rate,
    compute_performance_summary,
    compute_stability_summary,
    percentile,
)
from evaluation.run import load_cases, run_evaluation

from medvision.core.config import PROJECT_ROOT
from medvision.core.exceptions import PdfExportError
from medvision.schemas.analysis import ImageMetadata
from medvision.schemas.common import AnalysisType, BackendType
from medvision.services.reporting import PdfExporter, ReportService


def test_cases_jsonl_defines_24_unique_structured_cases() -> None:
    cases_path = PROJECT_ROOT / "evaluation" / "cases.jsonl"
    cases = load_cases(cases_path)
    assert len(cases) == 24
    expected_ids = [f"E{i:02d}" for i in range(1, 25)]
    assert [c["id"] for c in cases] == expected_ids

    required_keys = {
        "id",
        "version",
        "category",
        "title",
        "mode",
        "fixture_spec",
        "provenance",
        "contract_checks",
        "expected_limitations",
        "scorer_rubric",
    }
    for case in cases:
        assert required_keys.issubset(case.keys())
        assert case["provenance"]["de_identified"] is True
        assert case["provenance"]["clinical_ground_truth"] is False


def test_model_manifest_records_valid_hashes_without_overclaiming_upstream() -> None:
    manifest_path = PROJECT_ROOT / "evaluation" / "model_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    prov = manifest["provenance"]
    assert manifest["model_id"] == "google/medgemma-4b-it"
    assert prov["status"] == "local_hash_recorded_upstream_pending"
    assert prov["quantization_repository"] == "unknown"
    assert prov["quantization_revision"] == "unknown"
    for key in ("model_sha256", "mmproj_sha256"):
        assert re.fullmatch(r"[0-9a-f]{64}", prov[key])
    assert prov["model_size_bytes"] == 2489894304
    assert prov["mmproj_size_bytes"] == 851252000


def test_metrics_helpers_compute_exact_values_and_never_fabricate_clinical_scores() -> None:
    assert percentile([], 50) is None
    assert percentile([10.0, 20.0, 30.0, 40.0], 50) == 25.0
    assert percentile([10.0, 20.0, 30.0, 40.0], 95) == pytest.approx(38.5)

    clinical_empty = compute_clinical_metrics(None)
    assert clinical_empty["status"] == "not_evaluated_no_reviewed_labels"
    assert clinical_empty["macro_f1"] is None

    clinical_scored = compute_clinical_metrics(
        [
            {"gold_findings": ["opacity", "effusion"], "predicted_findings": ["opacity"]},
            {"gold_findings": [], "predicted_findings": [], "abstained": True},
        ]
    )
    assert clinical_scored["status"] == "evaluated"
    assert clinical_scored["macro_precision"] == 1.0
    assert clinical_scored["macro_recall"] == 0.75
    assert clinical_scored["abstention_rate"] == 0.5

    sample_results = [
        {"case_id": "E01", "status": "passed", "assertions": [{"passed": True}]},
        {"case_id": "E01", "status": "passed", "assertions": [{"passed": True}]},
        {"case_id": "E02", "status": "failed", "assertions": [{"passed": False}]},
        {"case_id": "E03", "status": "skipped", "assertions": []},
    ]
    cpr = compute_contract_pass_rate(sample_results)
    assert cpr == {
        "passed_assertions": 2,
        "total_assertions": 3,
        "rate": 0.6667,
        "failed_cases": ["E02"],
        "skipped_cases": ["E03"],
    }
    stab = compute_stability_summary(sample_results)
    assert stab == {"status": "evaluated", "repeated_cases": 1, "unanimous_cases": 1, "agreement_rate": 1.0}

    operational = compute_performance_summary(
        [
            {
                "status": "failed",
                "assertions": [{"name": "http_status", "passed": False, "detail": "got=502"}],
                "latency_ms": 10.0,
            },
            {"status": "failed", "assertions": [{"name": "sections_nonempty", "passed": False}]},
            {"status": "error", "assertions": []},
        ]
    )
    assert operational["error_or_timeout_count"] == 2
    assert operational["error_rate"] == pytest.approx(0.6667)


def test_e24_pdf_export_fails_without_unicode_font(tmp_settings, tmp_path, monkeypatch) -> None:
    from medvision.services.reporting import pdf_exporter as pdf_exporter_module

    monkeypatch.setattr(pdf_exporter_module, "_FONT_SEARCH_CANDIDATES", ())
    settings = tmp_settings.model_copy(update={"pdf_font_path": None})
    report = ReportService(settings).create_and_save(
        analysis_id="e24-missing-font",
        raw_text="FINDINGS:\nSynthetic finding.",
        query="Unicode filename review — صورة_صدر.png",
        analysis_type=AnalysisType.REPORT,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=ImageMetadata(
            filename="صورة_صدر.png",
            format="PNG",
            width=48,
            height=36,
            original_width=48,
            original_height=36,
            mode="RGB",
        ),
    )
    with pytest.raises(PdfExportError, match="no Unicode TTF font is available"):
        PdfExporter(settings).export_pdf(report, tmp_path / "missing-font.pdf")


def test_e24_pdf_export_succeeds_with_unicode_font(tmp_settings, tmp_path, monkeypatch) -> None:
    from medvision.services.reporting import pdf_exporter as pdf_exporter_module

    font_path = next(
        (
            candidate
            for candidate in pdf_exporter_module._FONT_SEARCH_CANDIDATES
            if candidate.is_file()
        ),
        None,
    )
    if font_path is None:
        pytest.skip("This host has no compatible Unicode TTF font installed.")

    from fpdf import FPDF

    monkeypatch.setattr(FPDF, "set_text_shaping", lambda self, **kwargs: None)
    monkeypatch.setattr(pdf_exporter_module, "_FONT_SEARCH_CANDIDATES", (font_path,))
    settings = tmp_settings.model_copy(update={"pdf_font_path": None})
    report = ReportService(settings).create_and_save(
        analysis_id="e24-available-font",
        raw_text="FINDINGS:\nSynthetic finding.",
        query="Unicode filename review — صورة_صدر.png",
        analysis_type=AnalysisType.REPORT,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=ImageMetadata(
            filename="صورة_صدر.png",
            format="PNG",
            width=48,
            height=36,
            original_width=48,
            original_height=36,
            mode="RGB",
        ),
    )
    output = PdfExporter(settings).export_pdf(report, tmp_path / "available-font.pdf")
    assert output.read_bytes().startswith(b"%PDF-")


def test_mock_evaluation_passes_all_24_cases_and_marks_non_clinical(tmp_path, monkeypatch) -> None:
    from fpdf import FPDF

    from medvision.services.reporting import pdf_exporter as pdf_exporter_module

    font_path = tmp_path / "ci-font.ttf"
    font_path.write_bytes(b"font presence is sufficient for the mocked shaping test")
    monkeypatch.setattr(pdf_exporter_module, "_FONT_SEARCH_CANDIDATES", (font_path,))
    monkeypatch.setattr(FPDF, "add_font", lambda *args, **kwargs: None)
    monkeypatch.setattr(FPDF, "set_text_shaping", lambda self, **kwargs: None)
    monkeypatch.setattr(
        FPDF,
        "set_font",
        lambda self, family="helvetica", style="", size=0: setattr(self, "font_family", family),
    )
    monkeypatch.setattr(FPDF, "multi_cell", lambda *args, **kwargs: None)

    report = run_evaluation(
        backend_name="mock",
        cases_path=PROJECT_ROOT / "evaluation" / "cases.jsonl",
        repeat=1,
    )
    assert report["evaluation_tier"] == "mock_software_contract"
    assert report["clinical_validation"] is False
    assert report["cases_selected"] == 24
    tiers = {item["case_id"]: item["execution_tier"] for item in report["case_results"]}
    assert tiers["E22"] == "deterministic_software_control"
    assert tiers["E23"] == "deterministic_software_control"
    assert report["evaluation_tier"] == "mock_software_contract"
    cpr = report["summary"]["contract_pass_rate"]
    assert cpr["failed_cases"] == []
    assert cpr["skipped_cases"] == []
    assert cpr["rate"] == 1.0
    assert report["summary"]["clinical_subset"]["status"] == "not_evaluated_no_reviewed_labels"
    assert report["model_manifest_ref"]["provenance_status"] == "local_hash_recorded_upstream_pending"
    assert re.fullmatch(r"[0-9a-f]{64}", report["model_manifest_ref"]["model_sha256"])


def test_live_evaluation_fails_explicitly_without_mock_fallback() -> None:
    with pytest.raises(RuntimeError, match="without mock fallback"):
        run_evaluation(
            backend_name="llamacpp_server",
            cases_path=Path(PROJECT_ROOT / "evaluation" / "cases.jsonl"),
            server_url="http://127.0.0.1:59999",
            repeat=1,
        )
