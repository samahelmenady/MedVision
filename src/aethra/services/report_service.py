"""Structured report parsing, persistence, and Unicode/Arabic PDF export."""

from __future__ import annotations

import re
import uuid
from datetime import UTC, datetime
from pathlib import Path

from fpdf import FPDF

from aethra.core.config import PROJECT_ROOT, AethraSettings
from aethra.core.exceptions import PdfExportError, ReportNotFoundError, ValidationError
from aethra.core.logging import get_logger
from aethra.schemas.analysis import ImageMetadata
from aethra.schemas.common import AnalysisType, BackendType
from aethra.schemas.report import StoredReport

logger = get_logger(__name__)

_ARABIC_CHAR_PATTERN = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")
_HEADING_PATTERN = re.compile(
    r"^\s*(?:#{1,6}\s*)?(?:\*{1,2})?(?:[IVXLCDM]+\.\s*|\d+\.\s*)?(?:\*{1,2})?"
    r"(TECHNIQUE|COMPARISON|FINDINGS|IMPRESSIONS?|RECOMMENDATIONS?|CONCLUSIONS?|"
    r"DIFFERENTIAL(?:\s+DIAGNOSIS)?|CLINICAL\s+HISTORY|HISTORY|INDICATION|"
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
    """Creates, persists, retrieves, and exports structured medical analysis reports."""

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
        finish_reason: str = "stop",
    ) -> StoredReport:
        """Parse sections, detect truncation, persist JSON and Markdown idempotently."""
        report_id = str(uuid.uuid4())
        created_at = datetime.now(UTC)
        cleaned_text = raw_text.strip()
        sections = self.parse_sections(cleaned_text)
        truncated, warnings = self.detect_truncation(cleaned_text, finish_reason)

        markdown = self.render_markdown(
            report_id=report_id,
            created_at=created_at,
            model_id=model_id,
            backend_used=backend_used,
            analysis_type=analysis_type,
            query=query,
            image_metadata=image_metadata,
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
            image_metadata=image_metadata,
            sections=sections,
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
        logger.info("Persisted report '%s' at %s", report_id, bundle_dir)
        return report

    def get_report(self, report_id: str) -> StoredReport:
        """Load a persisted report by ID."""
        bundle_dir = self._validate_and_resolve_bundle(report_id)
        json_path = bundle_dir / "report.json"
        if not json_path.exists():
            raise ReportNotFoundError(
                f"Report '{report_id}' was not found.",
                details={"report_id": report_id},
            )
        return StoredReport.model_validate_json(json_path.read_text(encoding="utf-8"))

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
        image_metadata: ImageMetadata,
        sections: dict[str, str],
        raw_text: str,
        truncated: bool,
        warnings: list[str],
        disclaimer: str,
    ) -> str:
        """Render canonical Markdown report."""
        title = f"{analysis_type.value.replace('_', ' ').title()} Analysis Report"
        lines = [
            f"# {title}",
            "",
            "| Field | Value |",
            "|---|---|",
            f"| **Report ID** | `{report_id}` |",
            f"| **Timestamp (UTC)** | {created_at.strftime('%Y-%m-%d %H:%M:%S UTC')} |",
            f"| **Backend / Model** | `{backend_used.value}` / `{model_id}` |",
            f"| **Image** | {image_metadata.filename} ({image_metadata.format}, "
            f"{image_metadata.width}x{image_metadata.height}) |",
            f"| **Analysis Type** | {analysis_type.value.replace('_', ' ').title()} |",
            f"| **Truncated** | {'Yes' if truncated else 'No'} |",
            "",
            "## Clinical Query",
            "",
            f"> {query}",
            "",
        ]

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

        needs_unicode_font = any(
            ord(ch) > 255 for part in all_text_parts for ch in part
        )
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
        logger.info("Exported PDF report to %s", output_path)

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
