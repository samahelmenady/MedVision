import type { AnalysisType } from "../types/api";

export interface AnalysisModeOption {
  value: AnalysisType;
  label: string;
  shortLabel: string;
  description: string;
  defaultQuery: string;
  helperNote?: string;
}

export const ANALYSIS_MODE_OPTIONS: AnalysisModeOption[] = [
  {
    value: "general",
    label: "General Analysis",
    shortLabel: "General",
    description: "Structured overview of anatomy, observations, and limitations.",
    defaultQuery:
      "Please analyze this medical image and provide a comprehensive assessment of visible findings and limitations.",
  },
  {
    value: "findings",
    label: "Detailed Findings",
    shortLabel: "Findings",
    description: "Organized findings list detailing location, appearance, and extent.",
    defaultQuery:
      "List all visible findings in this medical image in a structured format organized by anatomical region.",
  },
  {
    value: "differential",
    label: "Differential Diagnosis",
    shortLabel: "Differential",
    description: "Imaging-based considerations and supporting visual observations.",
    defaultQuery:
      "Based on the visible findings in this medical image, outline differential considerations with supporting evidence.",
  },
  {
    value: "report",
    label: "Radiology Report",
    shortLabel: "Report",
    description: "Structured report with Technique, Comparison, Findings, Impression, and Limitations.",
    defaultQuery:
      "Generate a structured radiology report including TECHNIQUE, COMPARISON, FINDINGS, IMPRESSION, and LIMITATIONS sections.",
  },
  {
    value: "comparison",
    label: "Comparative Analysis",
    shortLabel: "Comparison",
    description: "Side-by-side technical & visual comparison of Current vs Prior image.",
    defaultQuery:
      "Compare the current and prior medical images and summarize structural and technical differences.",
    helperNote:
      "Two-image mode: upload both Current and Prior images side-by-side to run POST /api/v1/comparisons.",
  },
  {
    value: "patient_friendly",
    label: "Patient-Friendly Explanation",
    shortLabel: "Patient",
    description: "Clear, non-technical summary suitable for educational understanding.",
    defaultQuery:
      "Explain the visible observations in this medical image in simple, plain, non-technical language.",
  },
];

export function getModeOption(mode: AnalysisType): AnalysisModeOption {
  return (
    ANALYSIS_MODE_OPTIONS.find((item) => item.value === mode) ?? ANALYSIS_MODE_OPTIONS[0]
  );
}
