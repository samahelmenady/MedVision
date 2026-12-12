import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { AnalysisResult } from "../../types/api";
import { ReportPanel } from "./ReportPanel";

const SAMPLE_REPORT: AnalysisResult = {
  analysis_id: "a1",
  report_id: "12345678-1234-4123-8123-1234567890ab",
  created_at: "2026-12-11T12:00:00Z",
  status: "completed",
  backend_used: "mock",
  model_id: "google/medgemma-4b-it",
  analysis_type: "general",
  query: "Check chest view",
  clinical_context: { age: 52, sex: "female", symptoms: "Cough" },
  image_metadata: {
    filename: "chest.dcm",
    format: "DICOM",
    width: 512,
    height: 512,
    original_width: 512,
    original_height: 512,
    mode: "RGB",
    modality: "CR",
    photometric_interpretation: "MONOCHROME1",
    samples_per_pixel: 1,
    num_frames: 1,
    window_center: 40,
    window_width: 400,
    rescale_applied: true,
    monochrome1_inverted: true,
  },
  comparison_metadata: null,
  sections: {
    Findings: "Normal synthetic appearance.",
    Limitations: "Mock output only.",
  },
  structured_sections: {
    findings: "Normal synthetic appearance.",
    impression: null,
    differential_diagnosis: null,
    limitations: "Mock output only.",
    recommendations: null,
  },
  raw_text: "FINDINGS:\nNormal synthetic appearance.",
  markdown: "# General Analysis Report\n\nMock markdown",
  truncated: false,
  warnings: [],
  disclaimer: "Educational and research use only.",
};

describe("ReportPanel", () => {
  it("renders clinical context chips, DICOM metadata, and switches to Markdown tab", () => {
    const onExport = vi.fn();
    render(
      <ReportPanel
        status="done"
        errorMessage={null}
        report={SAMPLE_REPORT}
        exportingFormat={null}
        chatMessages={[]}
        chatLoading={false}
        chatError={null}
        onDismissError={vi.fn()}
        onCopyMarkdown={vi.fn()}
        onExport={onExport}
        onSendChatMessage={vi.fn(async () => undefined)}
      />
    );

    expect(screen.getByText("Age: 52")).toBeInTheDocument();
    expect(screen.getByText("Sex: female")).toBeInTheDocument();
    expect(screen.getByText("MONOCHROME1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Markdown" }));
    expect(screen.getByText(/Mock markdown/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Export PDF/i }));
    expect(onExport).toHaveBeenCalledWith("pdf");

    fireEvent.click(screen.getByRole("button", { name: /Open Full Report/i }));
    const dialog = screen.getByRole("dialog", { name: /Full medical imaging report/i });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("Medical imaging report")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Download PDF/i }));
    expect(onExport).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: /Close report view/i }));
    expect(screen.queryByRole("dialog", { name: /Full medical imaging report/i })).not.toBeInTheDocument();
  });
});
