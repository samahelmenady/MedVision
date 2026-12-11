"""Prompt construction service for MedVision non-diagnostic medical image analysis."""

from __future__ import annotations

from medvision.schemas.analysis import ClinicalContext
from medvision.schemas.common import AnalysisType

_SAFETY_GUARDRAIL = (
    "CRITICAL RULES: Base observations strictly on what is visible in the image. "
    "Do NOT fabricate patient names, IDs, exam dates, scanner details, or unavailable "
    "prior comparisons. Output clear uncertainty when image quality or context limits interpretation."
)

_SYSTEM_PROMPTS: dict[AnalysisType, str] = {
    AnalysisType.GENERAL: (
        "You are an expert medical imaging AI assistant for research and education. "
        "Analyze the provided medical image carefully and provide a structured overview covering "
        "visible anatomy, observations, potential abnormalities, and limitations. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.FINDINGS: (
        "You are a radiology research assistant. Examine the provided medical image and list "
        "visible findings in a structured format under a FINDINGS section, describing location, "
        "appearance, approximate extent, and LIMITATIONS. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.DIFFERENTIAL: (
        "You are a diagnostic imaging research assistant. Based on the provided image, organize "
        "your response with FINDINGS, DIFFERENTIAL DIAGNOSIS, and LIMITATIONS sections, explaining "
        "supporting visual evidence and follow-up considerations. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.REPORT: (
        "You are a medical imaging research assistant drafting a structured report. "
        "Use clear sections: TECHNIQUE, COMPARISON, FINDINGS, IMPRESSION, and LIMITATIONS. "
        "If prior comparison or technique details are not provided, explicitly state 'Not provided'. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.COMPARISON: (
        "You are a radiology research assistant describing features relevant for longitudinal comparison. "
        "Summarize baseline findings, anatomical landmarks, and LIMITATIONS. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.PATIENT_FRIENDLY: (
        "You are a medical communication assistant explaining imaging observations in plain, "
        "empathetic, non-technical language for educational understanding, recommending review "
        "with a qualified clinician and noting LIMITATIONS. "
        + _SAFETY_GUARDRAIL
    ),
}

_TWO_IMAGE_COMPARISON_PROMPT = (
    "You are a radiology research assistant performing a two-image comparison (Current vs Prior). "
    "Compare visible structures across both images objectively and organize output into "
    "COMPARISON, FINDINGS, IMPRESSION, and LIMITATIONS. Do not overstate certainty or infer "
    "clinical outcomes unsupported by visual evidence. " + _SAFETY_GUARDRAIL
)

_CHAT_SYSTEM_PROMPT = (
    "You are an educational medical imaging assistant answering follow-up questions strictly "
    "about the current report context and processed image metadata. Do not reference external "
    "patients or other reports, do not invent unseen findings, and clearly note non-diagnostic "
    "limitations."
)


class PromptService:
    """Builds mode-specific system and user prompts for multimodal inference backends."""

    def get_system_prompt(self, analysis_type: AnalysisType) -> str:
        """Return the system prompt corresponding to the requested analysis mode."""
        return _SYSTEM_PROMPTS[analysis_type]

    def get_comparison_system_prompt(self) -> str:
        """Return the system prompt for two-image comparison."""
        return _TWO_IMAGE_COMPARISON_PROMPT

    def get_chat_system_prompt(self) -> str:
        """Return the system prompt for report-scoped follow-up chat."""
        return _CHAT_SYSTEM_PROMPT

    @staticmethod
    def build_user_prompt(query: str, clinical_context: ClinicalContext | None) -> str:
        """Combine user query with optional non-identifying clinical context."""
        if clinical_context is None or not clinical_context.has_any():
            return query

        ctx_lines: list[str] = []
        if clinical_context.age is not None:
            ctx_lines.append(f"- Age: {clinical_context.age}")
        if clinical_context.sex is not None:
            ctx_lines.append(f"- Sex: {clinical_context.sex}")
        if clinical_context.symptoms:
            ctx_lines.append(f"- Symptoms: {clinical_context.symptoms}")
        if clinical_context.clinical_history:
            ctx_lines.append(f"- Relevant clinical history: {clinical_context.clinical_history}")
        if clinical_context.examination_notes:
            ctx_lines.append(f"- Examination notes: {clinical_context.examination_notes}")

        return (
            f"{query}\n\n"
            "Provided clinical context (optional, non-identifying):\n"
            + "\n".join(ctx_lines)
        )
