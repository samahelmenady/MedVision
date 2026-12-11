"""Structured report parsing, persistence, history management, and Unicode/Arabic PDF export."""

from __future__ import annotations

import re
import shutil
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from fpdf import FPDF

from aethra.core.config import PROJECT_ROOT, AethraSettings
from aethra.core.exceptions import PdfExportError, ReportNotFoundError, ValidationError
from aethra.core.logging import get_logger
from aethra.schemas.analysis import (
    ClinicalContext,
    ComparisonMetadata,
    ImageMetadata,
    StructuredSections,
)
from aethra.schemas.common import AnalysisType, BackendType
from aethra.schemas.report import ReportSummary, StoredReport

logger = get_logger(__name__)

_ARABIC_CHAR_PATTERN = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")
_HEADING_PATTERN = re.compile(
    r"^\s*(?:#{1,6}\s*)?(?:\*{1,2})?(?:[IVXLCDM]+\.\s*|\d+\.\s*)?(?:\*{1,2})?"
    r"(TECHNIQUE|COMPARISON|FINDINGS|IMPRESSIONS?|RECOMMENDATIONS?|CONCLUSIONS?|"
    r"DIFFERENTIAL(?:\s+DIAGNOSIS)?|LIMITATIONS?|CLINICAL\s+HISTORY|HISTORY|INDICATION|"
    r"OBSERVATIONS?|SUMMARY|ASSESSMENT|PLAN|DESCRIPTION|ANATOMY|CLINICAL\s+CORRELATIONS?)"
    r"\s*:?\s*(?:\*{1,2})?\s*:?\s*(.*)$",
    re.IGNORECASE,
)

_FONT_SEARCH_CANDIDATES: tuple[Path, ...] = (
    PROJECT_ROOT / "assets" / "fonts" / "DejaVuSans.ttf",
    PROJECT_ROOT / "assets" / "fonts" / "NotoSansArabic-Regular.ttf",
    Path(r"C:\Windows\Fonts\arial.ttf"),
    Path(r"C:\Windows\Fonts\tahoma.ttf"),
    Path("/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf"),
    Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
)


class ReportService:
    """Creates, persists, lists, deletes, retrieves, and exports structured reports."""

    def __init__(self, settings: AethraSettings) -> None:
        self._settings = settings
        self._report_dir = Path(settings.report_dir)
        self._report_dir.mkdir(parents=True, exist_ok=True)

    def create_and_save(
        self,
        *,
        analysis_id: str,
        raw_text: str,
        query: str,
        analysis_type: AnalysisType,
        backend_used: BackendType,
        model_id: str,
        image_metadata: ImageMetadata,
        clinical_context: ClinicalContext | None = None,
        comparison_metadata: ComparisonMetadata | None = None,
        finish_reason: str = "stop",
    ) -> StoredReport:
        """Parse sections cleanly (no invented fields), detect truncation, persist JSON/MD."""
        report_id = str(uuid.uuid4())
        created_at = datetime.now(UTC)
        cleaned_text = raw_text.strip()
        sections = self.parse_sections(cleaned_text)
        structured = self.extract_structured_sections(sections)
        truncated, warnings = self.detect_truncation(cleaned_text, finish_reason)

        markdown = self.render_markdown(
            report_id=report_id,
            created_at=created_at,
            model_id=model_id,
            backend_used=backend_used,
            analysis_type=analysis_type,
            query=query,
            clinical_context=clinical_context,
            image_metadata=image_metadata,
            comparison_metadata=comparison_metadata,
            sections=sections,
            raw_text=cleaned_text,
            truncated=truncated,
            warnings=warnings,
            disclaimer=self._settings.medical_disclaimer,
        )

        report = StoredReport(
            report_id=report_id,
            analysis_id=analysis_id,
            created_at=created_at,
            model_id=model_id,
            backend_used=backend_used,
            analysis_type=analysis_type,
            query=query,
            clinical_context=clinical_context,
            image_metadata=image_metadata,
            comparison_metadata=comparison_metadata,
            sections=sections,
            structured_sections=structured,
            raw_text=cleaned_text,
            markdown=markdown,
            truncated=truncated,
            warnings=warnings,
            disclaimer=self._settings.medical_disclaimer,
        )

        bundle_dir = self._bundle_dir(report_id)
        bundle_dir.mkdir(parents=True, exist_ok=True)
        (bundle_dir / "report.json").write_text(report.model_dump_json(indent=2), encoding="utf-8")
        (bundle_dir / "report.md").write_text(report.markdown, encoding="utf-8")
        logger.info("Persisted report '%s'", report_id)
        return report

    def get_report(self, report_id: str) -> StoredReport:
        """Load a persisted report by ID after strict UUID and path-containment validation."""
        bundle_dir = self._validate_and_resolve_bundle(report_id)
        json_path = bundle_dir / "report.json"
        if not json_path.exists():
            raise ReportNotFoundError(
                f"Report '{report_id}' was not found.",
                details={"report_id": report_id},
            )
        return StoredReport.model_validate_json(json_path.read_text(encoding="utf-8"))

    def list_reports(self, *, limit: int | None = None) -> list[ReportSummary]:
        """List stored reports sorted newest-first without exposing raw clinical queries."""
        max_items = limit or self._settings.max_stored_reports
        summaries: list[ReportSummary] = []

        if not self._report_dir.exists():
            return summaries

        for child in self._report_dir.iterdir():
            if not child.is_dir():
                continue
            try:
                parsed = uuid.UUID(child.name)
            except ValueError:
                continue
            if str(parsed) != child.name.lower():
                continue
            json_path = child / "report.json"
            if not json_path.exists():
                continue
            try:
                report = StoredReport.model_validate_json(json_path.read_text(encoding="utf-8"))
            except Exception as exc:  # noqa: BLE001
                logger.warning("Skipping unreadable report bundle '%s': %s", child.name, exc)
                continue

            snippet = (
                report.structured_sections.impression
                or report.structured_sections.findings
                or report.sections.get("Summary")
                or report.raw_text
            ).strip()
            if len(snippet) > 160:
                snippet = snippet[:157].rstrip() + "..."

            summaries.append(
                ReportSummary(
                    report_id=report.report_id,
                    created_at=report.created_at,
                    analysis_type=report.analysis_type,
                    backend_used=report.backend_used,
                    model_id=report.model_id,
                    filename=report.image_metadata.filename,
                    image_format=report.image_metadata.format,
                    modality=report.image_metadata.modality,
                    is_comparison=report.comparison_metadata is not None,
                    truncated=report.truncated,
                    summary=snippet,
                )
            )

        summaries.sort(key=lambda item: item.created_at, reverse=True)
        return summaries[:max_items]

    def delete_report(self, report_id: str) -> None:
        """Delete a stored report bundle (JSON, Markdown, PDF, and chat history)."""
        bundle_dir = self._validate_and_resolve_bundle(report_id)
        if not bundle_dir.exists() or not (bundle_dir / "report.json").exists():
            raise ReportNotFoundError(
                f"Report '{report_id}' was not found.",
                details={"report_id": report_id},
            )
        shutil.rmtree(bundle_dir)
        logger.info("Deleted report bundle '%s'", report_id)

    def cleanup_expired_reports(self, *, now: datetime | None = None) -> int:
        """Apply local retention policy by removing reports older than retention days."""
        ref_now = now or datetime.now(UTC)
        cutoff = ref_now - timedelta(days=self._settings.report_retention_days)
        removed = 0
        for item in self.list_reports(limit=5000):
            if item.created_at < cutoff:
                self.delete_report(item.report_id)
                removed += 1
        return removed

    def get_or_export_markdown(self, report_id: str) -> Path:
        """Return cached Markdown path without creating duplicate files."""
        report = self.get_report(report_id)
        md_path = self._bundle_dir(report.report_id) / "report.md"
        if not md_path.exists():
            md_path.write_text(report.markdown, encoding="utf-8")
        return md_path

    def get_or_export_pdf(self, report_id: str) -> Path:
        """Return cached PDF path, rendering with Unicode/Arabic TTF support if absent."""
        report = self.get_report(report_id)
        pdf_path = self._bundle_dir(report.report_id) / "report.pdf"
        if pdf_path.exists():
            return pdf_path

        self._render_pdf(report, pdf_path)
        return pdf_path

    @staticmethod
    def parse_sections(text: str) -> dict[str, str]:
        """Parse headings across Markdown, bold, numbered, and Roman numeral patterns."""
        if not text.strip():
            return {"Analysis": ""}

        sections: dict[str, str] = {}
        current_header: str | None = None
        current_lines: list[str] = []

        for line in text.splitlines():
            match = _HEADING_PATTERN.match(line)
            if match:
                if current_header is not None:
                    sections[current_header] = "\n".join(current_lines).strip()
                elif any(item.strip() for item in current_lines):
                    sections["Overview"] = "\n".join(current_lines).strip()

                raw_heading = re.sub(r"\s+", " ", match.group(1)).strip().title()
                current_header = raw_heading
                inline_rest = match.group(2).strip()
                current_lines = [inline_rest] if inline_rest else []
            else:
                current_lines.append(line)

        if current_header is not None:
            sections[current_header] = "\n".join(current_lines).strip()
        elif current_lines:
            sections["Analysis"] = "\n".join(current_lines).strip()

        return {key: val for key, val in sections.items() if val} or {"Analysis": text.strip()}

    @staticmethod
    def extract_structured_sections(sections: dict[str, str]) -> StructuredSections:
        """Map ONLY sections actually present in parsed output without inventing anything."""
        normalized = {key.strip().lower(): val for key, val in sections.items()}

        def pick(*aliases: str) -> str | None:
            for alias in aliases:
                if alias in normalized and normalized[alias].strip():
                    return normalized[alias]
            return None

        return StructuredSections(
            findings=pick("findings", "observations"),
            impression=pick("impression", "impressions", "conclusion", "conclusions", "assessment"),
            differential_diagnosis=pick("differential diagnosis", "differential"),
            limitations=pick("limitations", "limitation"),
            recommendations=pick("recommendations", "recommendation", "plan"),
        )

    @staticmethod
    def detect_truncation(text: str, finish_reason: str) -> tuple[bool, list[str]]:
        """Detect whether generation ended prematurely due to token limit or incomplete text."""
        warnings: list[str] = []
        stripped = text.strip()
        truncated = finish_reason == "length"

        if not truncated and stripped:
            if stripped.count("**") % 2 != 0:
                truncated = True
            elif not stripped.endswith((".", "!", "?", ":", ")", "]", "。", "؟")):
                truncated = True

        if truncated:
            warnings.append(
                "Report text appears truncated before natural completion; "
                "increase MAX_NEW_TOKENS or review carefully."
            )
        return truncated, warnings

    @staticmethod
    def render_markdown(
        *,
        report_id: str,
        created_at: datetime,
        model_id: str,
        backend_used: BackendType,
        analysis_type: AnalysisType,
        query: str,
        clinical_context: ClinicalContext | None,
        image_metadata: ImageMetadata,
        comparison_metadata: ComparisonMetadata | None,
        sections: dict[str, str],
        raw_text: str,
        truncated: bool,
        warnings: list[str],
        disclaimer: str,
    ) -> str:
        """Render canonical Markdown report."""
        title = f"{analysis_type.value.replace('_', ' ').title()} Analysis Report"
        image_desc = (
            f"{image_metadata.filename} ({image_metadata.format}, "
            f"{image_metadata.width}x{image_metadata.height})"
        )
        if comparison_metadata is not None:
            pri = comparison_metadata.prior_image
            image_desc = (
                f"Current: {image_desc} | Prior: {pri.filename} ({pri.format}, "
                f"{pri.width}x{pri.height})"
            )

        lines = [
            f"# {title}",
            "",
            "| Field | Value |",
            "|---|---|",
            f"| **Report ID** | `{report_id}` |",
            f"| **Timestamp (UTC)** | {created_at.strftime('%Y-%m-%d %H:%M:%S UTC')} |",
            f"| **Backend / Model** | `{backend_used.value}` / `{model_id}` |",
            f"| **Image** | {image_desc} |",
            f"| **Analysis Type** | {analysis_type.value.replace('_', ' ').title()} |",
            f"| **Truncated** | {'Yes' if truncated else 'No'} |",
            "",
            "## Clinical Query",
            "",
            f"> {query}",
            "",
        ]

        if clinical_context is not None and clinical_context.has_any():
            lines.extend(["## Clinical Context (Optional)", ""])
            if clinical_context.age is not None:
                lines.append(f"- **Age:** {clinical_context.age}")
            if clinical_context.sex is not None:
                lines.append(f"- **Sex:** {clinical_context.sex}")
            if clinical_context.symptoms:
                lines.append(f"- **Symptoms:** {clinical_context.symptoms}")
            if clinical_context.clinical_history:
                lines.append(f"- **Clinical History:** {clinical_context.clinical_history}")
            if clinical_context.examination_notes:
                lines.append(f"- **Examination Notes:** {clinical_context.examination_notes}")
            lines.append("")

        if warnings:
            lines.append("## Warnings")
            lines.append("")
            for warning in warnings:
                lines.append(f"- ⚠️ {warning}")
            lines.append("")

        if sections:
            for heading, body in sections.items():
                lines.extend([f"## {heading}", "", body, ""])
        else:
            lines.extend(["## Analysis", "", raw_text, ""])

        lines.extend(["---", "", f"> ⚠️ **Disclaimer:** {disclaimer}"])
        return "\n".join(lines)

    def _render_pdf(self, report: StoredReport, output_path: Path) -> None:
        """Render a Unicode/Arabic-safe PDF using fpdf2 + HarfBuzz shaping."""
        font_path = self._resolve_unicode_font()
        title = f"{report.analysis_type.value.replace('_', ' ').title()} Analysis Report"
        all_text_parts = [title, report.query, report.disclaimer, *report.warnings]
        for heading, content in report.sections.items():
            all_text_parts.extend([heading, content])

        needs_unicode_font = any(ord(ch) > 255 for part in all_text_parts for ch in part)
        if font_path is None and needs_unicode_font:
            raise PdfExportError(
                "Cannot export PDF containing Arabic or non-Latin-1 Unicode text because no "
                "Unicode TTF font is available. Set PDF_FONT_PATH or install a compatible font.",
                details={"report_id": report.report_id},
            )

        pdf = FPDF()
        pdf.set_auto_page_break(auto=True, margin=15)
        pdf.add_page()

        if font_path is not None:
            pdf.add_font("AethraUnicode", style="", fname=str(font_path))
            pdf.add_font("AethraUnicode", style="B", fname=str(font_path))
            try:
                pdf.set_text_shaping(use_shaping_engine=True)
            except Exception as exc:  # noqa: BLE001
                raise PdfExportError(
                    f"Failed to initialize Unicode/Arabic text shaping engine: {exc}",
                    details={"report_id": report.report_id, "font_path": str(font_path)},
                ) from exc
            font_family = "AethraUnicode"
        else:
            logger.warning("No Unicode TTF font found; using Helvetica for ASCII/Latin-1 report.")
            font_family = "Helvetica"

        def write_block(text: str, *, size: int = 10, bold: bool = False) -> None:
            pdf.set_font(font_family, "B" if bold else "", size)
            cleaned = self._strip_markdown_noise(text)
            for paragraph in cleaned.splitlines() or [""]:
                if not paragraph.strip():
                    pdf.ln(3)
                    continue
                align = "R" if _ARABIC_CHAR_PATTERN.search(paragraph) else "L"
                pdf.multi_cell(0, 6, paragraph, align=align, new_x="LMARGIN", new_y="NEXT")

        pdf.set_font(font_family, "B", 15)
        pdf.multi_cell(0, 9, title, align="C", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)

        meta_lines = [
            f"Report ID: {report.report_id}",
            f"Date: {report.created_at.strftime('%Y-%m-%d %H:%M:%S UTC')}",
            f"Backend / Model: {report.backend_used.value} / {report.model_id}",
            f"Image: {report.image_metadata.filename} ({report.image_metadata.format}, "
            f"{report.image_metadata.width}x{report.image_metadata.height})",
        ]
        if report.comparison_metadata is not None:
            pri = report.comparison_metadata.prior_image
            meta_lines.append(
                f"Prior Image: {pri.filename} ({pri.format}, {pri.width}x{pri.height})"
            )
        write_block("\n".join(meta_lines), size=9)
        pdf.ln(4)

        write_block("Clinical Query", size=12, bold=True)
        write_block(report.query, size=10)
        pdf.ln(3)

        if report.warnings:
            write_block("Warnings", size=12, bold=True)
            write_block("\n".join(f"• {w}" for w in report.warnings), size=10)
            pdf.ln(3)

        for heading, content in report.sections.items():
            write_block(heading, size=12, bold=True)
            write_block(content, size=10)
            pdf.ln(2)

        pdf.ln(4)
        write_block(f"DISCLAIMER: {report.disclaimer}", size=8)
        pdf.output(str(output_path))
        logger.info("Exported PDF report for '%s'", report.report_id)

    def _resolve_unicode_font(self) -> Path | None:
        if self._settings.pdf_font_path is not None:
            candidate = Path(self._settings.pdf_font_path)
            if candidate.exists():
                return candidate
        for candidate in _FONT_SEARCH_CANDIDATES:
            if candidate.exists():
                return candidate
        return None

    @staticmethod
    def _strip_markdown_noise(text: str) -> str:
        cleaned = re.sub(r"\*\*(.*?)\*\*", r"\1", text)
        cleaned = re.sub(r"^\s*[-*]\s+", "• ", cleaned, flags=re.MULTILINE)
        cleaned = re.sub(r"^\s*#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
        return cleaned

    def _bundle_dir(self, report_id: str) -> Path:
        return self._report_dir / report_id

    def _validate_and_resolve_bundle(self, report_id: str) -> Path:
        try:
            parsed = uuid.UUID(report_id)
        except ValueError as exc:
            raise ValidationError(
                "Invalid report_id format; expected UUID.",
                details={"report_id": report_id},
            ) from exc

        normalized_id = str(parsed)
        if normalized_id != report_id.lower():
            raise ValidationError(
                "Invalid report_id format; expected canonical UUID.",
                details={"report_id": report_id},
            )

        resolved = (self._report_dir / normalized_id).resolve()
        root_resolved = self._report_dir.resolve()
        if root_resolved not in resolved.parents:
            raise ValidationError("Invalid report path.", details={"report_id": report_id})
        return resolved
