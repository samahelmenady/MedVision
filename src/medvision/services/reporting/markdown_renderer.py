"""Markdown renderer for MedVision analysis and comparison reports."""

from __future__ import annotations

from datetime import datetime

from medvision.schemas.analysis import ClinicalContext, ComparisonMetadata, ImageMetadata
from medvision.schemas.common import AnalysisType, BackendType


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
