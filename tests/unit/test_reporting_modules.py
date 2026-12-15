"""Unit tests for modular reporting components and compatibility report_service shim."""

from __future__ import annotations

import importlib.util
from datetime import UTC, datetime

import pytest

from medvision.core.exceptions import PdfExportError
from medvision.schemas.analysis import ClinicalContext, ComparisonMetadata, ImageMetadata
from medvision.schemas.common import AnalysisType, BackendType
from medvision.services.report_service import PdfExporter as CompatPdfExporter
from medvision.services.report_service import ReportService as CompatReportService
from medvision.services.report_service import parse_sections as compat_parse_sections
from medvision.services.report_service import render_markdown as compat_render_markdown
from medvision.services.reporting import (
    PdfExporter,
    ReportService,
    detect_truncation,
    extract_structured_sections,
    parse_sections,
    render_markdown,
)
from medvision.services.reporting import pdf_exporter as pdf_exporter_module


def _meta(name: str) -> ImageMetadata:
    return ImageMetadata(
        filename=name,
        format="PNG",
        width=64,
        height=48,
        original_width=64,
        original_height=48,
        mode="RGB",
    )


def test_report_parser_and_structured_extraction() -> None:
    raw = "FINDINGS:\nClear lungs.\n\nRECOMMENDATIONS:\nFollow-up imaging advised in 4 weeks."
    sections = parse_sections(raw)
    assert sections["Findings"] == "Clear lungs."
    assert sections["Recommendations"] == "Follow-up imaging advised in 4 weeks."

    structured = extract_structured_sections(sections)
    assert structured.findings == "Clear lungs."
    assert structured.recommendations == "Follow-up imaging advised in 4 weeks."
    assert structured.impression is None
    assert structured.differential_diagnosis is None

    truncated, warnings = detect_truncation("Incomplete ending without punctuation", "stop")
    assert truncated is True
    assert len(warnings) == 1


def test_markdown_renderer_includes_context_and_comparison_headers() -> None:
    cur = _meta("cur.png")
    pri = _meta("pri.png")
    md = render_markdown(
        report_id="12345678-1234-4123-8123-1234567890ab",
        created_at=datetime(2026, 12, 11, 12, 0, tzinfo=UTC),
        model_id="mock-model",
        backend_used=BackendType.MOCK,
        analysis_type=AnalysisType.COMPARISON,
        query="Compare technical attributes",
        clinical_context=ClinicalContext(age=50, sex="female", symptoms="Checkup"),
        image_metadata=cur,
        comparison_metadata=ComparisonMetadata(
            current_image=cur,
            prior_image=pri,
            technical_differences={"dimensions": "Match (64x48 px)"},
        ),
        sections={"Comparison": "Same dimensions."},
        raw_text="COMPARISON:\nSame dimensions.",
        truncated=False,
        warnings=[],
        disclaimer="Educational only.",
    )
    assert "Current: cur.png" in md
    assert "Prior: pri.png" in md
    assert "- **Age:** 50" in md
    assert "Educational only." in md


def test_pdf_exporter_renders_arabic_directly(tmp_settings, tmp_path) -> None:
    if importlib.util.find_spec("uharfbuzz") is None:
        pytest.skip("Unicode PDF shaping requires the uharfbuzz optional dependency.")
    svc = ReportService(tmp_settings)
    stored = svc.create_and_save(
        analysis_id="analysis-pdf-mod",
        raw_text="FINDINGS:\nفحص عربي تجريبي.\nIMPRESSION:\nنتيجة طبيعية.",
        query="تقرير طبي تجريبي",
        analysis_type=AnalysisType.REPORT,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_meta("sample.png"),
    )
    out = PdfExporter(tmp_settings).export_pdf(stored, tmp_path / "direct_arabic.pdf")
    assert out.exists()
    assert out.read_bytes().startswith(b"%PDF-")


def test_parse_sections_merges_repeated_headings_in_order() -> None:
    raw = (
        "Introductory context.\n\n"
        "FINDINGS:\n"
        "First observation.\n\n"
        "IMPRESSION:\n"
        "Initial summary.\n\n"
        "UNRECOGNIZED LABEL:\n"
        "Still attached to preceding section.\n\n"
        "FINDINGS: Second observation.\n\n"
        "FINDINGS:\n\n"
        "IMPRESSION:\n"
        "Updated summary."
    )
    sections = parse_sections(raw)
    assert list(sections.keys()) == ["Overview", "Findings", "Impression"]
    assert sections["Overview"] == "Introductory context."
    assert sections["Findings"] == "First observation.\n\nSecond observation."
    assert sections["Impression"] == (
        "Initial summary.\n\nUNRECOGNIZED LABEL:\nStill attached to preceding section.\n\nUpdated summary."
    )


def test_pdf_exporter_unicode_metadata_and_bullet_preflight(
    tmp_settings, tmp_path, monkeypatch
) -> None:
    monkeypatch.setattr(pdf_exporter_module, "_FONT_SEARCH_CANDIDATES", ())
    svc = ReportService(tmp_settings)

    # Pure Latin body/query with Unicode filename must fail cleanly without a Unicode font.
    stored_fname = svc.create_and_save(
        analysis_id="analysis-unicode-fname",
        raw_text="FINDINGS:\nClear synthetic view.",
        query="Latin query only.",
        analysis_type=AnalysisType.GENERAL,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_meta("صورة_صدر.png"),
    )
    with pytest.raises(PdfExportError, match="Unicode TTF font"):
        PdfExporter(tmp_settings).export_pdf(stored_fname, tmp_path / "u_fname.pdf")

    # Latin report with Unicode prior image filename must fail cleanly without a Unicode font.
    stored_prior = svc.create_and_save(
        analysis_id="analysis-unicode-prior",
        raw_text="COMPARISON:\nDimensions match.",
        query="Latin comparison query.",
        analysis_type=AnalysisType.COMPARISON,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_meta("current.png"),
        comparison_metadata=ComparisonMetadata(
            current_image=_meta("current.png"),
            prior_image=_meta("سابق.png"),
            technical_differences={"dimensions": "Match"},
        ),
    )
    with pytest.raises(PdfExportError, match="Unicode TTF font"):
        PdfExporter(tmp_settings).export_pdf(stored_prior, tmp_path / "u_prior.pdf")

    # Latin report with ASCII warnings/bullets still emits Unicode '•' during rendering.
    stored_warn = svc.create_and_save(
        analysis_id="analysis-warn-bullet",
        raw_text="FINDINGS:\nTruncated output",
        query="Latin query.",
        analysis_type=AnalysisType.GENERAL,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_meta("plain.png"),
        finish_reason="length",
    )
    with pytest.raises(PdfExportError, match="Unicode TTF font"):
        PdfExporter(tmp_settings).export_pdf(stored_warn, tmp_path / "u_warn.pdf")


def test_pdf_exporter_multipage_mixed_direction_arabic_english(tmp_settings, tmp_path) -> None:
    if importlib.util.find_spec("uharfbuzz") is None:
        pytest.skip("Unicode PDF shaping requires the uharfbuzz optional dependency.")
    svc = ReportService(tmp_settings)
    repeated_ar = "\n".join(
        f"- ملاحظة رقم {i}: نص عربي مع مصطلح إنجليزي (CT / CXR {i}x{i})." for i in range(1, 55)
    )
    stored = svc.create_and_save(
        analysis_id="analysis-multipage-mixed",
        raw_text=f"FINDINGS:\n{repeated_ar}\n\nIMPRESSION:\nSynthetic mixed-direction review complete.",
        query="Mixed English & العربية review — صورة.png",
        analysis_type=AnalysisType.REPORT,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_meta("صورة_1.png"),
    )
    out = PdfExporter(tmp_settings).export_pdf(stored, tmp_path / "multipage_mixed.pdf")
    raw_pdf = out.read_bytes()
    assert raw_pdf.startswith(b"%PDF-")
    assert raw_pdf.count(b"/Type /Page\n") >= 2 or raw_pdf.count(b"/Type /Page ") >= 2


def test_reporting_compatibility_shim_exports_same_symbols() -> None:
    assert CompatReportService is ReportService
    assert CompatPdfExporter is PdfExporter
    assert compat_parse_sections is parse_sections
    assert compat_render_markdown is render_markdown
