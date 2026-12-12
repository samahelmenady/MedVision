"""Unicode and Arabic-capable PDF report exporter using fpdf2 + HarfBuzz."""

from __future__ import annotations

import re
from pathlib import Path

from fpdf import FPDF

from medvision.core.config import PROJECT_ROOT, MedVisionSettings
from medvision.core.exceptions import PdfExportError
from medvision.core.logging import get_logger
from medvision.schemas.report import StoredReport

logger = get_logger(__name__)

_ARABIC_CHAR_PATTERN = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")

_FONT_SEARCH_CANDIDATES: tuple[Path, ...] = (
    PROJECT_ROOT / "assets" / "fonts" / "DejaVuSans.ttf",
    PROJECT_ROOT / "assets" / "fonts" / "NotoSansArabic-Regular.ttf",
    Path(r"C:\Windows\Fonts\arial.ttf"),
    Path(r"C:\Windows\Fonts\tahoma.ttf"),
    Path("/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf"),
    Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
)


class PdfExporter:
    """Renders stored reports to PDF with explicit Arabic/Unicode font validation."""

    def __init__(self, settings: MedVisionSettings) -> None:
        self._settings = settings

    def export_pdf(self, report: StoredReport, output_path: Path) -> Path:
        """Render a Unicode/Arabic-safe PDF using fpdf2 + HarfBuzz shaping."""
        font_path = self.resolve_unicode_font()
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
            pdf.add_font("MedVisionUnicode", style="", fname=str(font_path))
            pdf.add_font("MedVisionUnicode", style="B", fname=str(font_path))
            try:
                pdf.set_text_shaping(use_shaping_engine=True)
            except Exception as exc:  # noqa: BLE001
                raise PdfExportError(
                    f"Failed to initialize Unicode/Arabic text shaping engine: {exc}",
                    details={"report_id": report.report_id, "font_path": str(font_path)},
                ) from exc
            font_family = "MedVisionUnicode"
        else:
            logger.warning("No Unicode TTF font found; using Helvetica for ASCII/Latin-1 report.")
            font_family = "Helvetica"

        def write_block(text: str, *, size: int = 10, bold: bool = False) -> None:
            pdf.set_font(font_family, "B" if bold else "", size)
            cleaned = strip_markdown_noise(text)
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
        return output_path

    def resolve_unicode_font(self) -> Path | None:
        if self._settings.pdf_font_path is not None:
            candidate = Path(self._settings.pdf_font_path)
            if candidate.exists():
                return candidate
        for candidate in _FONT_SEARCH_CANDIDATES:
            if candidate.exists():
                return candidate
        return None


def strip_markdown_noise(text: str) -> str:
    """Clean lightweight Markdown syntax for plain PDF layout."""
    cleaned = re.sub(r"\*\*(.*?)\*\*", r"\1", text)
    cleaned = re.sub(r"^\s*[-*]\s+", "• ", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s*#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
    return cleaned
