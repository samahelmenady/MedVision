"""Unit tests for ReportService section parsing, truncation, deduplication, and Arabic PDF."""

from __future__ import annotations

import importlib.util
from datetime import UTC, datetime, timedelta

import pytest

from medvision.core.exceptions import PdfExportError, ReportNotFoundError, ValidationError
from medvision.schemas.analysis import ComparisonMetadata, ImageMetadata
from medvision.schemas.common import AnalysisType, BackendType
from medvision.services.reporting import ReportService
from medvision.services.reporting import pdf_exporter as pdf_exporter_module


def _sample_meta() -> ImageMetadata:
    return ImageMetadata(
        filename="synthetic.png",
        format="PNG",
        width=32,
        height=24,
        original_width=32,
        original_height=24,
        mode="RGB",
    )


def test_parse_sections_handles_markdown_bold_roman_and_numbered_headers() -> None:
    raw = (
        "Preamble observation.\n\n"
        "**I. Anatomy:**\n"
        "Ribs and mediastinum visible.\n\n"
        "## FINDINGS\n"
        "Clear lung fields.\n\n"
        "1. **Impression:**\n"
        "No acute abnormality noted."
    )
    sections = ReportService.parse_sections(raw)
    assert "Overview" in sections
    assert "Anatomy" in sections
    assert "Findings" in sections
    assert "Impression" in sections


def test_truncation_detection_for_length_and_incomplete_ending() -> None:
    trunc_flag, warnings = ReportService.detect_truncation("Findings look complete.", "length")
    assert trunc_flag is True
    assert len(warnings) == 1

    trunc_mid, warnings_mid = ReportService.detect_truncation(
        "The patient clinical history including",
        "stop",
    )
    assert trunc_mid is True
    assert len(warnings_mid) == 1

    clean_flag, clean_warnings = ReportService.detect_truncation("Normal appearance.", "stop")
    assert clean_flag is False
    assert clean_warnings == []


def test_report_persistence_no_duplicate_files_and_arabic_pdf_export(tmp_settings) -> None:
    if importlib.util.find_spec("uharfbuzz") is None:
        pytest.skip("Unicode PDF shaping requires the uharfbuzz optional dependency.")
    svc = ReportService(tmp_settings)
    arabic_query = "حلل هذه الصورة الطبية مع الانتباه لدرجة الحرارة ≤ 37.5°"
    arabic_body = (
        "FINDINGS:\n"
        "تظهر الصورة بنية طبيعية واضحة بدون علامات حادة (± 2 mm).\n\n"
        "IMPRESSION:\n"
        "نتيجة طبيعية للاختبار المعملي."
    )

    stored = svc.create_and_save(
        analysis_id="analysis-123",
        raw_text=arabic_body,
        query=arabic_query,
        analysis_type=AnalysisType.REPORT,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_sample_meta(),
        finish_reason="stop",
    )

    md1 = svc.get_or_export_markdown(stored.report_id)
    md2 = svc.get_or_export_markdown(stored.report_id)
    assert md1 == md2
    assert md1.exists()

    pdf1 = svc.get_or_export_pdf(stored.report_id)
    pdf2 = svc.get_or_export_pdf(stored.report_id)
    assert pdf1 == pdf2
    assert pdf1.exists()

    pdf_bytes = pdf1.read_bytes()
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 1000

    # Ensure no extra duplicate directories or files were spawned inside report_dir
    bundle_files = sorted(p.name for p in (tmp_settings.report_dir / stored.report_id).iterdir())
    assert bundle_files == ["report.json", "report.md", "report.pdf"]


def test_report_lookup_rejects_missing_and_traversal_ids(tmp_settings) -> None:
    svc = ReportService(tmp_settings)

    with pytest.raises(ValidationError):
        svc.get_report("../secret")

    with pytest.raises(ReportNotFoundError):
        svc.get_report("12345678-1234-1234-1234-1234567890ab")


def test_arabic_pdf_export_fails_explicitly_when_unicode_font_missing(
    tmp_settings, monkeypatch
) -> None:
    monkeypatch.setattr(pdf_exporter_module, "_FONT_SEARCH_CANDIDATES", ())
    svc = ReportService(tmp_settings)

    stored = svc.create_and_save(
        analysis_id="analysis-arabic-nofont",
        raw_text="FINDINGS:\nتقرير تجريبي باللغة العربية.",
        query="حلل الصورة",
        analysis_type=AnalysisType.GENERAL,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_sample_meta(),
    )

    with pytest.raises(PdfExportError, match="Unicode TTF font"):
        svc.get_or_export_pdf(stored.report_id)


def test_structured_sections_never_invent_missing_fields(tmp_settings) -> None:
    svc = ReportService(tmp_settings)
    stored = svc.create_and_save(
        analysis_id="analysis-partial",
        raw_text=(
            "FINDINGS:\nSynthetic opacity check.\n\n"
            "LIMITATIONS:\nMockBackend output is deterministic and non-diagnostic."
        ),
        query="Partial output test",
        analysis_type=AnalysisType.FINDINGS,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_sample_meta(),
    )

    assert stored.structured_sections.findings == "Synthetic opacity check."
    assert stored.structured_sections.limitations is not None
    # Absent headings MUST stay None — never fabricated
    assert stored.structured_sections.impression is None
    assert stored.structured_sections.differential_diagnosis is None
    assert stored.structured_sections.recommendations is None


def test_report_history_list_delete_and_retention_cleanup(tmp_settings) -> None:
    svc = ReportService(tmp_settings)
    first = svc.create_and_save(
        analysis_id="a1",
        raw_text="FINDINGS:\nFirst report.\nIMPRESSION:\nNormal synthetic check.",
        query="First query",
        analysis_type=AnalysisType.GENERAL,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_sample_meta(),
    )
    second = svc.create_and_save(
        analysis_id="a2",
        raw_text="COMPARISON:\nTechnical comparison only.",
        query="Compare studies",
        analysis_type=AnalysisType.COMPARISON,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_sample_meta(),
        comparison_metadata=ComparisonMetadata(
            current_image=_sample_meta(),
            prior_image=_sample_meta(),
            technical_differences={"dimensions": "Match (32x24 px)."},
        ),
    )

    listed = svc.list_reports()
    assert [item.report_id for item in listed] == [second.report_id, first.report_id]
    assert listed[0].is_comparison is True
    assert listed[1].is_comparison is False

    svc.delete_report(first.report_id)
    assert [item.report_id for item in svc.list_reports()] == [second.report_id]
    with pytest.raises(ReportNotFoundError):
        svc.get_report(first.report_id)
    with pytest.raises(ReportNotFoundError):
        svc.delete_report(first.report_id)

    # Retention cleanup removes second report when simulated clock moves past retention_days
    future_now = datetime.now(UTC) + timedelta(days=tmp_settings.report_retention_days + 1)
    removed_count = svc.cleanup_expired_reports(now=future_now)
    assert removed_count == 1
    assert svc.list_reports() == []
