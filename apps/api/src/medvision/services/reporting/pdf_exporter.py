"""Unicode and Arabic-capable PDF report exporter using fpdf2 + HarfBuzz."""

from __future__ import annotations

import os
import re
import tempfile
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
        """Render a Unicode/Arabic-safe PDF using fpdf2 + HarfBuzz shaping.

        Preflights every rendered string (title, metadata including filenames and
        model ID, query, warning bullets, cleaned section headings/content, and
        disclaimer) before falling back to Helvetica.
        """
        font_path = self.resolve_unicode_font()
        title = f"{report.analysis_type.value.replace('_', ' ').title()} Analysis Report"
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

        meta_text = "\n".join(meta_lines)
        cleaned_query = strip_markdown_noise(report.query)
        warnings_text = (
            strip_markdown_noise("\n".join(f"• {w}" for w in report.warnings))
            if report.warnings
            else ""
        )
        section_blocks = [
            (strip_markdown_noise(heading), strip_markdown_noise(content))
            for heading, content in report.sections.items()
        ]
        disclaimer_text = strip_markdown_noise(f"DISCLAIMER: {report.disclaimer}")

        rendered_parts = [title, meta_text, cleaned_query, disclaimer_text]
        if warnings_text:
            rendered_parts.append(warnings_text)
        for heading, content in section_blocks:
            rendered_parts.extend([heading, content])

        needs_unicode_font = any(ord(ch) > 255 for part in rendered_parts for ch in part)
        if font_path is None and needs_unicode_font:
            raise PdfExportError(
                "Cannot export PDF containing Arabic or non-Latin-1 Unicode text because no "
                "Unicode TTF font is available. Set MEDVISION_PDF_FONT_PATH (or PDF_FONT_PATH) "
                "or install a compatible font.",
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
            for paragraph in text.splitlines() or [""]:
                if not paragraph.strip():
                    pdf.ln(3)
                    continue
                align = "R" if _ARABIC_CHAR_PATTERN.search(paragraph) else "L"
                pdf.multi_cell(0, 6, paragraph, align=align, new_x="LMARGIN", new_y="NEXT")

        pdf.set_font(font_family, "B", 15)
        pdf.multi_cell(0, 9, title, align="C", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)

        write_block(meta_text, size=9)
        pdf.ln(4)

        write_block("Clinical Query", size=12, bold=True)
        write_block(cleaned_query, size=10)
        pdf.ln(3)

        if warnings_text:
            write_block("Warnings", size=12, bold=True)
            write_block(warnings_text, size=10)
            pdf.ln(3)

        for heading, content in section_blocks:
            write_block(heading, size=12, bold=True)
            write_block(content, size=10)
            pdf.ln(2)

        pdf.ln(4)
        write_block(disclaimer_text, size=8)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(
            dir=str(output_path.parent),
            prefix=f".{output_path.name}.",
            suffix=".tmp",
        )
        os.close(fd)
        tmp_path = Path(tmp_name)
        try:
            pdf.output(str(tmp_path))
            os.replace(tmp_path, output_path)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise
        logger.info("Exported PDF report for '%s'", report.report_id)
        return output_path

    def resolve_unicode_font(self) -> Path | None:
        if self._settings.pdf_font_path is not None:
            candidate = Path(self._settings.pdf_font_path)
            if candidate.exists():
                return candidate
            logger.warning(
                "Configured MEDVISION_PDF_FONT_PATH '%s' does not exist; falling back to font search.",
                candidate,
            )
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
