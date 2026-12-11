"""Prompt construction service for AETHRA non-diagnostic medical image analysis."""

from __future__ import annotations

from aethra.schemas.common import AnalysisType

_SAFETY_GUARDRAIL = (
    "CRITICAL RULES: Base observations strictly on what is visible in the image. "
    "Do NOT fabricate patient names, IDs, exam dates, scanner details, or unavailable "
    "prior comparisons. Output clear uncertainty when image quality or context limits interpretation."
)

_SYSTEM_PROMPTS: dict[AnalysisType, str] = {
    AnalysisType.GENERAL: (
        "You are an expert medical imaging AI assistant for research and education. "
        "Analyze the provided medical image carefully and provide a structured overview covering "
        "visible anatomy, observations, potential abnormalities, and clinical correlations. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.FINDINGS: (
        "You are a radiology research assistant. Examine the provided medical image and list "
        "visible findings in a structured format under a FINDINGS section, describing location, "
        "appearance, approximate extent, and potential significance. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.DIFFERENTIAL: (
        "You are a diagnostic imaging research assistant. Based on the provided image, organize "
        "your response with FINDINGS and DIFFERENTIAL DIAGNOSIS sections, explaining supporting "
        "visual evidence and follow-up considerations. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.REPORT: (
        "You are a medical imaging research assistant drafting a structured report. "
        "Use clear sections: TECHNIQUE, COMPARISON, FINDINGS, and IMPRESSION. "
        "If prior comparison or technique details are not provided, explicitly state 'Not provided'. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.COMPARISON: (
        "You are a radiology research assistant describing features relevant for longitudinal comparison. "
        "Summarize baseline findings and anatomical landmarks that should be tracked across studies. "
        + _SAFETY_GUARDRAIL
    ),
    AnalysisType.PATIENT_FRIENDLY: (
        "You are a medical communication assistant explaining imaging observations in plain, "
        "empathetic, non-technical language for educational understanding, recommending review "
        "with a qualified clinician. "
        + _SAFETY_GUARDRAIL
    ),
}


class PromptService:
    """Builds mode-specific system prompts for multimodal inference backends."""

    def get_system_prompt(self, analysis_type: AnalysisType) -> str:
        """Return the system prompt corresponding to the requested analysis mode."""
        return _SYSTEM_PROMPTS[analysis_type]
