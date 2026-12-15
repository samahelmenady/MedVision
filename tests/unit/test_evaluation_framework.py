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


def test_mock_evaluation_passes_all_24_cases_and_marks_non_clinical() -> None:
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
    assert cpr["failed_cases"] == ["E24"]
    assert cpr["skipped_cases"] == []
    assert cpr["rate"] < 1.0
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
