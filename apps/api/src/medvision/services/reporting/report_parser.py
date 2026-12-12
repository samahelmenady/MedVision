"""Clinical report heading parser, structured extractor, and truncation detector."""

from __future__ import annotations

import re

from medvision.schemas.analysis import StructuredSections

_HEADING_PATTERN = re.compile(
    r"^\s*(?:#{1,6}\s*)?(?:\*{1,2})?(?:[IVXLCDM]+\.\s*|\d+\.\s*)?(?:\*{1,2})?"
    r"(TECHNIQUE|COMPARISON|FINDINGS|IMPRESSIONS?|RECOMMENDATIONS?|CONCLUSIONS?|"
    r"DIFFERENTIAL(?:\s+DIAGNOSIS)?|LIMITATIONS?|CLINICAL\s+HISTORY|HISTORY|INDICATION|"
    r"OBSERVATIONS?|SUMMARY|ASSESSMENT|PLAN|DESCRIPTION|ANATOMY|CLINICAL\s+CORRELATIONS?)"
    r"\s*:?\s*(?:\*{1,2})?\s*:?\s*(.*)$",
    re.IGNORECASE,
)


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
