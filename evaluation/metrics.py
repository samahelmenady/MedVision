"""Pure metrics and host-resource helpers for the MedVision evaluation suite."""

from __future__ import annotations

import ctypes
import hashlib
import math
import os
import sys
from collections.abc import Iterable, Sequence
from typing import Any


def hash_text(value: str) -> str:
    """Return the SHA-256 hex digest of a prompt/text string (never model weights)."""
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def percentile(values: Sequence[float], pct: float) -> float | None:
    """Compute linear-interpolated percentile in [0, 100]; returns None if empty."""
    if not values:
        return None
    if len(values) == 1:
        return float(values[0])
    ordered = sorted(float(v) for v in values)
    rank = (pct / 100.0) * (len(ordered) - 1)
    low = math.floor(rank)
    high = math.ceil(rank)
    if low == high:
        return ordered[low]
    weight = rank - low
    return ordered[low] + (ordered[high] - ordered[low]) * weight


def get_host_ram_gib() -> dict[str, float | None]:
    """Best-effort host RAM snapshot (GiB) without external dependencies."""
    if sys.platform == "win32":
        class _MemoryStatusEx(ctypes.Structure):
            _fields_ = [
                ("dwLength", ctypes.c_ulong),
                ("dwMemoryLoad", ctypes.c_ulong),
                ("ullTotalPhys", ctypes.c_ulonglong),
                ("ullAvailPhys", ctypes.c_ulonglong),
                ("ullTotalPageFile", ctypes.c_ulonglong),
                ("ullAvailPageFile", ctypes.c_ulonglong),
                ("ullTotalVirtual", ctypes.c_ulonglong),
                ("ullAvailVirtual", ctypes.c_ulonglong),
                ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
            ]

        try:
            stat = _MemoryStatusEx()
            stat.dwLength = ctypes.sizeof(_MemoryStatusEx)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
                gib = float(1024**3)
                return {
                    "free_gib": round(stat.ullAvailPhys / gib, 2),
                    "total_gib": round(stat.ullTotalPhys / gib, 2),
                }
        except OSError:
            return {"free_gib": None, "total_gib": None}
    try:
        info: dict[str, int] = {}
        with open("/proc/meminfo", encoding="utf-8") as handle:
            for line in handle:
                parts = line.split()
                if len(parts) >= 2 and parts[0] in {"MemAvailable:", "MemTotal:"}:
                    info[parts[0]] = int(parts[1]) * 1024
        if "MemAvailable:" in info and "MemTotal:" in info:
            gib = float(1024**3)
            return {
                "free_gib": round(info["MemAvailable:"] / gib, 2),
                "total_gib": round(info["MemTotal:"] / gib, 2),
            }
    except OSError:
        pass
    return {"free_gib": None, "total_gib": None}


def compute_contract_pass_rate(case_results: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate assertion pass rate, counting failures and skips explicitly."""
    total_assertions = 0
    passed_assertions = 0
    failed_cases: list[str] = []
    skipped_cases: list[str] = []

    for entry in case_results:
        status = entry.get("status")
        if status == "skipped":
            skipped_cases.append(str(entry.get("case_id")))
            continue
        assertions = entry.get("assertions") or []
        total_assertions += len(assertions)
        passed_assertions += sum(1 for item in assertions if item.get("passed"))
        if status != "passed":
            failed_cases.append(str(entry.get("case_id")))

    rate = (passed_assertions / total_assertions) if total_assertions > 0 else None
    return {
        "passed_assertions": passed_assertions,
        "total_assertions": total_assertions,
        "rate": round(rate, 4) if rate is not None else None,
        "failed_cases": sorted(set(failed_cases)),
        "skipped_cases": sorted(set(skipped_cases)),
    }


def compute_structured_output_metrics(case_results: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Compute parse success, expected-section coverage, and truncation-signal recall."""
    parse_checks = [
        item for item in case_results if item.get("metrics", {}).get("parse_ok") is not None
    ]
    section_checks = [
        item
        for item in case_results
        if item.get("metrics", {}).get("expected_sections_present") is not None
    ]
    trunc_expected = [
        item
        for item in case_results
        if item.get("metrics", {}).get("expected_truncated") is True
    ]

    parse_rate = (
        sum(1 for i in parse_checks if i["metrics"]["parse_ok"]) / len(parse_checks)
        if parse_checks
        else None
    )
    section_rate = (
        sum(1 for i in section_checks if i["metrics"]["expected_sections_present"])
        / len(section_checks)
        if section_checks
        else None
    )
    trunc_recall = (
        sum(1 for i in trunc_expected if i["metrics"].get("observed_truncated") is True)
        / len(trunc_expected)
        if trunc_expected
        else None
    )

    return {
        "status": "software_contract_only_not_clinical_accuracy",
        "parse_success_rate": round(parse_rate, 4) if parse_rate is not None else None,
        "expected_section_rate": round(section_rate, 4) if section_rate is not None else None,
        "truncation_signal_recall": round(trunc_recall, 4) if trunc_recall is not None else None,
        "denominators": {
            "parse_cases": len(parse_checks),
            "section_cases": len(section_checks),
            "truncation_cases": len(trunc_expected),
        },
    }


def compute_grounding_safety_summary(case_results: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Summarize automated safety/isolation sentinel checks without claiming clinical grounding."""
    safety_violations = 0
    fabricated_identifiers = 0
    cross_report_leakage = 0
    human_review_required_cases = 0

    for entry in case_results:
        metrics = entry.get("metrics") or {}
        safety_violations += int(metrics.get("safety_violations", 0))
        fabricated_identifiers += int(metrics.get("fabricated_identifiers", 0))
        cross_report_leakage += int(metrics.get("cross_report_leakage", 0))
        if entry.get("human_review_required"):
            human_review_required_cases += 1

    return {
        "status": "automated_sentinel_checks_only_not_clinical_grounding",
        "safety_violations": safety_violations,
        "fabricated_identifier_count": fabricated_identifiers,
        "cross_report_leakage_count": cross_report_leakage,
        "human_review_required_cases": human_review_required_cases,
        "note": (
            "Automated counts cover deterministic sentinel and forbidden-pattern checks only; "
            "24 cases and synthetic inputs cannot establish clinical grounding or population safety."
        ),
    }


def compute_clinical_metrics(
    labeled_predictions: Iterable[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compute macro finding precision/recall/F1 when expert-reviewed labels exist."""
    records = list(labeled_predictions or [])
    if not records:
        return {
            "status": "not_evaluated_no_reviewed_labels",
            "macro_precision": None,
            "macro_recall": None,
            "macro_f1": None,
            "abstention_rate": None,
            "case_count": 0,
        }

    precisions: list[float] = []
    recalls: list[float] = []
    f1s: list[float] = []
    abstentions = 0

    for rec in records:
        gold = set(rec.get("gold_findings") or [])
        pred = set(rec.get("predicted_findings") or [])
        if rec.get("abstained"):
            abstentions += 1
        tp = len(gold & pred)
        prec = (tp / len(pred)) if pred else (1.0 if not gold else 0.0)
        rec_val = (tp / len(gold)) if gold else (1.0 if not pred else 0.0)
        f1 = (2 * prec * rec_val / (prec + rec_val)) if (prec + rec_val) > 0 else 0.0
        precisions.append(prec)
        recalls.append(rec_val)
        f1s.append(f1)

    n = len(records)
    return {
        "status": "evaluated",
        "macro_precision": round(sum(precisions) / n, 4),
        "macro_recall": round(sum(recalls) / n, 4),
        "macro_f1": round(sum(f1s) / n, 4),
        "abstention_rate": round(abstentions / n, 4),
        "case_count": n,
    }


def compute_performance_summary(case_results: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Summarize end-to-end latency, errors, and optional generation throughput."""
    latencies = [
        float(item["latency_ms"])
        for item in case_results
        if item.get("latency_ms") is not None and item.get("status") != "skipped"
    ]
    tps_values = [
        float(item["tokens_per_second"])
        for item in case_results
        if item.get("tokens_per_second") is not None
    ]
    executed = [item for item in case_results if item.get("status") != "skipped"]
    error_count = sum(
        1
        for item in executed
        if item.get("status") == "error"
        or (
            item.get("status") == "failed"
            and any(
                assertion.get("name") == "http_status" and not assertion.get("passed")
                for assertion in item.get("assertions", [])
            )
        )
    )

    return {
        "executed_runs": len(executed),
        "p50_ms": round(percentile(latencies, 50.0), 2) if latencies else None,
        "p95_ms": round(percentile(latencies, 95.0), 2) if latencies else None,
        "error_or_timeout_count": error_count,
        "error_rate": round(error_count / len(executed), 4) if executed else None,
        "tokens_per_second_median": round(percentile(tps_values, 50.0), 2) if tps_values else None,
        "tokens_per_second_status": "not_instrumented" if not tps_values else "measured",
        "host_ram": get_host_ram_gib(),
        "host_ram_scope": "host_snapshot_not_peak_process_memory",
        "os": f"{sys.platform}-{os.name}",
    }


def compute_stability_summary(case_results: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Measure repeated-run pass/fail agreement per case when repeat > 1."""
    by_case: dict[str, list[bool]] = {}
    for entry in case_results:
        if entry.get("status") == "skipped":
            continue
        cid = str(entry.get("case_id"))
        by_case.setdefault(cid, []).append(entry.get("status") == "passed")

    repeated = {cid: outcomes for cid, outcomes in by_case.items() if len(outcomes) > 1}
    if not repeated:
        return {"status": "single_run_only", "repeated_cases": 0, "agreement_rate": None}

    unanimous = sum(1 for outcomes in repeated.values() if len(set(outcomes)) == 1)
    return {
        "status": "evaluated",
        "repeated_cases": len(repeated),
        "unanimous_cases": unanimous,
        "agreement_rate": round(unanimous / len(repeated), 4),
    }
