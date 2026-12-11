"""Modular reporting package for parsing, Markdown rendering, Unicode PDF export, and storage."""

from __future__ import annotations

from aethra.services.reporting.markdown_renderer import render_markdown
from aethra.services.reporting.pdf_exporter import PdfExporter
from aethra.services.reporting.report_parser import (
    detect_truncation,
    extract_structured_sections,
    parse_sections,
)
from aethra.services.reporting.report_service import ReportService

__all__ = [
    "PdfExporter",
    "ReportService",
    "detect_truncation",
    "extract_structured_sections",
    "parse_sections",
    "render_markdown",
]
