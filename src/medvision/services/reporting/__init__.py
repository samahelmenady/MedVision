"""Modular reporting package for parsing, Markdown rendering, Unicode PDF export, and storage."""

from __future__ import annotations

from medvision.services.reporting.markdown_renderer import render_markdown
from medvision.services.reporting.pdf_exporter import PdfExporter
from medvision.services.reporting.report_parser import (
    detect_truncation,
    extract_structured_sections,
    parse_sections,
)
from medvision.services.reporting.report_service import ReportService

__all__ = [
    "PdfExporter",
    "ReportService",
    "detect_truncation",
    "extract_structured_sections",
    "parse_sections",
    "render_markdown",
]
