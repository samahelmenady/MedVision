import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import type {
  AnalysisResult,
  ChatHistoryResponse,
  ChatMessageResponse,
  HealthResponse,
  ReportDetailResponse,
  ReportListResponse,
} from "./types/api";

const MOCK_HEALTH: HealthResponse = {
  status: "ok",
  service: "MedVision API",
  version: "0.5.0",
  backend: {
    type: "mock",
    ready: true,
    model_id: "google/medgemma-4b-it",
    detail: "Deterministic offline mock backend active.",
  },
  local_storage_only: true,
  report_retention_days: 30,
  medical_disclaimer: "Educational and research use only. Not for clinical diagnosis.",
};

const MOCK_ANALYSIS: AnalysisResult = {
  analysis_id: "analysis-1",
  report_id: "12345678-1234-4123-8123-1234567890ab",
  created_at: "2026-12-11T12:00:00Z",
  status: "completed",
  backend_used: "mock",
  model_id: "google/medgemma-4b-it",
  analysis_type: "report",
  query: "Generate a structured radiology report.",
  clinical_context: {
    age: 45,
    sex: "female",
    symptoms: "Synthetic evaluation query",
  },
  image_metadata: {
    filename: "synthetic.dcm",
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
    Findings: "Synthetic test image processed cleanly.",
    Impression: "Offline mock verification output only.",
    Limitations: "MockBackend does not perform real visual diagnosis.",
  },
  structured_sections: {
    findings: "Synthetic test image processed cleanly.",
    impression: "Offline mock verification output only.",
    differential_diagnosis: null,
    limitations: "MockBackend does not perform real visual diagnosis.",
    recommendations: null,
  },
  raw_text:
    "FINDINGS:\nSynthetic test image processed cleanly.\nIMPRESSION:\nOffline mock verification output only.",
  markdown: "# Report\n\nMock content",
  truncated: true,
  warnings: ["Report text appears truncated before natural completion."],
  disclaimer: "Educational and research use only. Not for clinical diagnosis.",
};

const MOCK_COMPARISON: AnalysisResult = {
  analysis_id: "analysis-comp-1",
  report_id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  created_at: "2026-12-11T12:30:00Z",
  status: "completed",
  backend_used: "mock",
  model_id: "google/medgemma-4b-it",
  analysis_type: "comparison",
  query: "Compare current and prior synthetic scans.",
  clinical_context: null,
  image_metadata: {
    filename: "current_scan.png",
    format: "PNG",
    width: 64,
    height: 48,
    original_width: 64,
    original_height: 48,
    mode: "RGB",
    modality: null,
    photometric_interpretation: null,
    samples_per_pixel: 3,
    num_frames: 1,
    window_center: null,
    window_width: null,
    rescale_applied: false,
    monochrome1_inverted: false,
  },
  comparison_metadata: {
    current_image: {
      filename: "current_scan.png",
      format: "PNG",
      width: 64,
      height: 48,
      original_width: 64,
      original_height: 48,
      mode: "RGB",
      modality: null,
      photometric_interpretation: null,
      samples_per_pixel: 3,
      num_frames: 1,
      window_center: null,
      window_width: null,
      rescale_applied: false,
      monochrome1_inverted: false,
    },
    prior_image: {
      filename: "prior_scan.dcm",
      format: "DICOM",
      width: 512,
      height: 512,
      original_width: 512,
      original_height: 512,
      mode: "RGB",
      modality: "CR",
      photometric_interpretation: null,
      samples_per_pixel: 1,
      num_frames: 1,
      window_center: null,
      window_width: null,
      rescale_applied: false,
      monochrome1_inverted: false,
    },
    technical_differences: {
      dimensions: "Changed from 512x512 px (prior) to 64x48 px (current).",
      format: "Prior DICOM vs Current PNG.",
    },
  },
  sections: {
    Comparison: "Technical comparison completed between current_scan.png and prior_scan.dcm.",
    Limitations: "MockBackend comparative output is technical-only and non-diagnostic.",
  },
  structured_sections: {
    findings: null,
    impression: null,
    differential_diagnosis: null,
    limitations: "MockBackend comparative output is technical-only and non-diagnostic.",
    recommendations: null,
  },
  raw_text:
    "COMPARISON:\nTechnical comparison completed.\nLIMITATIONS:\nMockBackend comparative output is technical-only and non-diagnostic.",
  markdown: "# Comparison Report",
  truncated: false,
  warnings: [],
  disclaimer: "Educational and research use only. Not for clinical diagnosis.",
};

function emptyReportsResponse(): ReportListResponse {
  return {
    items: [],
    total: 0,
    local_storage_only: true,
    retention_notice: "Local storage only (no authentication). Retained up to 30 days.",
  };
}

describe("MedVision Application", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    window.location.hash = "";
  });

  it("renders editorial Landing view and transitions smoothly between #landing and #workspace", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/v1/health")) {
          return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
        }
        if (url.includes("/api/v1/reports?limit=")) {
          return new Response(JSON.stringify(emptyReportsResponse()), { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      })
    );

    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: /See beyond/i })).toBeInTheDocument();
    expect(screen.getByText("Six ways to read an image")).toBeInTheDocument();
    expect(screen.getByText("How it works")).toBeInTheDocument();
    expect(screen.getByText("Assistance, not a diagnosis")).toBeInTheDocument();

    const launchLinks = screen.getAllByRole("link", { name: "Launch Workspace" });
    fireEvent.click(launchLinks[0]);

    expect(await screen.findByText("Medical Image Analysis Workspace")).toBeInTheDocument();
    expect(window.location.hash).toBe("#workspace");

    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    expect(await screen.findByRole("heading", { level: 1, name: /See beyond/i })).toBeInTheDocument();
  });

  it("renders MedVision workspace, mock backend status, six modes, and comparative hint", async () => {
    window.location.hash = "#workspace";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/v1/health")) {
          return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
        }
        if (url.includes("/api/v1/reports?limit=")) {
          return new Response(JSON.stringify(emptyReportsResponse()), { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      })
    );

    render(<App />);

    expect(screen.getByText("MedVision")).toBeInTheDocument();
    expect(await screen.findByText("Mock backend · Demo only")).toBeInTheDocument();
    expect(screen.getByText("Your report appears here")).toBeInTheDocument();

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(6);

    fireEvent.click(screen.getByRole("radio", { name: "Comparative Analysis" }));
    expect(screen.getByText(/Two-image mode: upload both Current and Prior images/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Compare images/i })).toBeDisabled();
  });

  it("handles offline health error and opens Settings modal cleanly", async () => {
    window.location.hash = "#workspace";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      })
    );

    render(<App />);
    expect(await screen.findByText("Backend unreachable")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Settings/i }));
    expect(await screen.findByRole("dialog", { name: /Settings/i })).toBeInTheDocument();
    expect(screen.getByText(/Unable to reach MedVision backend API/i)).toBeInTheDocument();
  });

  it("supports JPEG viewer zoom, brightness, contrast, invert, reset, and removal", async () => {
    window.location.hash = "#workspace";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/v1/health")) {
          return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
        }
        if (url.includes("/api/v1/reports?limit=")) {
          return new Response(JSON.stringify(emptyReportsResponse()), { status: 200 });
        }
        return new Response("Not Found", { status: 404 });
      })
    );

    const originalImage = globalThis.Image;
    class MockImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", MockImage);

    try {
      const { container } = render(<App />);
      const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
      const jpegFile = new File([new Uint8Array([0xff, 0xd8, 0xff])], "chest.jpg", {
        type: "image/jpeg",
      });
      fireEvent.change(fileInput, { target: { files: [jpegFile] } });

      expect(await screen.findByText("100%")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
      expect(screen.getByText("120%")).toBeInTheDocument();

      expect(screen.getByRole("slider", { name: "Brightness" })).toBeInTheDocument();
      expect(screen.getByRole("slider", { name: "Contrast" })).toBeInTheDocument();

      const invertBox = screen.getByRole("checkbox", { name: "Invert" }) as HTMLInputElement;
      expect(invertBox.checked).toBe(false);
      fireEvent.click(invertBox);
      expect(invertBox.checked).toBe(true);

      fireEvent.click(screen.getByRole("button", { name: "Reset view" }));
      expect(screen.getByText("100%")).toBeInTheDocument();
      expect(invertBox.checked).toBe(false);

      fireEvent.click(screen.getByRole("button", { name: "Remove image" }));
      expect(screen.getByText("Place an image here")).toBeInTheDocument();
    } finally {
      vi.stubGlobal("Image", originalImage);
    }
  });

  it("submits clinical context, handles DICOM analysis, chat follow-up, and history deletion", async () => {
    window.location.hash = "#workspace";
    let reportExists = true;
    const chatTurns: ChatHistoryResponse["messages"] = [];
    let capturedAnalysisForm: FormData | null = null;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();

      if (url.endsWith("/api/v1/health")) {
        return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
      }
      if (url.includes("/api/v1/reports?limit=")) {
        const listBody: ReportListResponse = {
          items: reportExists
            ? [
                {
                  report_id: MOCK_ANALYSIS.report_id,
                  created_at: MOCK_ANALYSIS.created_at,
                  analysis_type: MOCK_ANALYSIS.analysis_type,
                  backend_used: MOCK_ANALYSIS.backend_used,
                  model_id: MOCK_ANALYSIS.model_id,
                  filename: MOCK_ANALYSIS.image_metadata.filename,
                  image_format: MOCK_ANALYSIS.image_metadata.format,
                  modality: MOCK_ANALYSIS.image_metadata.modality,
                  is_comparison: false,
                  truncated: true,
                  summary: "Offline mock verification output only.",
                },
              ]
            : [],
          total: reportExists ? 1 : 0,
          local_storage_only: true,
          retention_notice: "Local storage only (no authentication). Retained up to 30 days.",
        };
        return new Response(JSON.stringify(listBody), { status: 200 });
      }
      if (url.endsWith("/api/v1/analyses") && method === "POST") {
        capturedAnalysisForm = init?.body as FormData;
        return new Response(JSON.stringify(MOCK_ANALYSIS), { status: 200 });
      }
      if (url.endsWith(`/api/v1/reports/${MOCK_ANALYSIS.report_id}/chat`)) {
        if (method === "GET") {
          const body: ChatHistoryResponse = {
            report_id: MOCK_ANALYSIS.report_id,
            backend_used: "mock",
            messages: [...chatTurns],
            disclaimer: MOCK_HEALTH.medical_disclaimer,
          };
          return new Response(JSON.stringify(body), { status: 200 });
        }
        if (method === "POST") {
          const parsed = JSON.parse(String(init?.body)) as { message: string };
          const userTurn = {
            turn_id: "t1",
            role: "user" as const,
            content: parsed.message,
            created_at: "2026-12-11T12:05:00Z",
            backend_used: null,
          };
          const assistantTurn = {
            turn_id: "t2",
            role: "assistant" as const,
            content:
              "[Mock Follow-up — Non-Diagnostic Placeholder] Scoped to report 12345678.",
            created_at: "2026-12-11T12:05:01Z",
            backend_used: "mock" as const,
          };
          chatTurns.push(userTurn, assistantTurn);
          const reply: ChatMessageResponse = {
            report_id: MOCK_ANALYSIS.report_id,
            backend_used: "mock",
            user_message: userTurn,
            assistant_message: assistantTurn,
            messages: [...chatTurns],
            truncated: false,
            warnings: [],
            disclaimer: MOCK_HEALTH.medical_disclaimer,
          };
          return new Response(JSON.stringify(reply), { status: 200 });
        }
      }
      if (url.endsWith(`/api/v1/reports/${MOCK_ANALYSIS.report_id}`)) {
        if (method === "DELETE") {
          reportExists = false;
          return new Response(
            JSON.stringify({ deleted: true, report_id: MOCK_ANALYSIS.report_id }),
            { status: 200 }
          );
        }
        const detail: ReportDetailResponse = {
          report: MOCK_ANALYSIS,
          available_exports: ["md", "pdf"],
        };
        return new Response(JSON.stringify(detail), { status: 200 });
      }
      if (url.includes("format=pdf")) {
        return new Response(new Blob(["%PDF-1.4"], { type: "application/pdf" }), {
          status: 200,
          headers: { "content-disposition": 'attachment; filename="medvision_report_12345678.pdf"' },
        });
      }
      if (url.includes("format=md")) {
        return new Response(new Blob(["# Markdown"], { type: "text/markdown" }), {
          status: 200,
          headers: { "content-disposition": 'attachment; filename="medvision_report_12345678.md"' },
        });
      }
      return new Response("Not Found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<App />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    const invalidFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/Unsupported format/i);

    const dicomFile = new File(["DICM_DATA"], "synthetic.dcm", { type: "application/dicom" });
    fireEvent.change(fileInput, { target: { files: [dicomFile] } });
    expect(
      await screen.findByText(/Raw DICOM pixels cannot be previewed directly in browser/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Clinical context \(optional\)/i }));
    fireEvent.change(screen.getByLabelText("Age"), { target: { value: "45" } });
    fireEvent.change(screen.getByLabelText("Sex"), { target: { value: "female" } });
    fireEvent.change(screen.getByLabelText("Symptoms"), {
      target: { value: "Synthetic evaluation query" },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Radiology Report" }));
    fireEvent.click(screen.getByRole("button", { name: /Analyze image/i }));

    await waitFor(() => {
      expect(screen.getByText("Mock · Non-diagnostic")).toBeInTheDocument();
    });
    expect(capturedAnalysisForm).not.toBeNull();
    expect(capturedAnalysisForm!.get("clinical_context")).toContain('"age":45');
    expect(screen.getByText("Output truncated before completion")).toBeInTheDocument();
    expect(screen.getByText("Offline mock verification output only.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Follow-up chat/i }));
    expect(screen.getByText(/MockBackend active/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Follow-up question"), {
      target: { value: "Summarize limitations" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send follow-up question" }));

    expect(
      await screen.findByText(/Mock Follow-up — Non-Diagnostic Placeholder/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /^Report$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Export PDF/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/api/v1/reports/${MOCK_ANALYSIS.report_id}/export?format=pdf`)
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Export Markdown/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/api/v1/reports/${MOCK_ANALYSIS.report_id}/export?format=md`)
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /History/i }));
    const historyBtn = await screen.findByRole("button", { name: /synthetic\.dcm/i });
    fireEvent.click(historyBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/api/v1/reports/${MOCK_ANALYSIS.report_id}`),
        expect.anything()
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /History/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Delete report 12345678/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/api/v1/reports/${MOCK_ANALYSIS.report_id}`),
        expect.objectContaining({ method: "DELETE" })
      );
    });
  });

  it("uploads two images side-by-side and submits POST /api/v1/comparisons", async () => {
    window.location.hash = "#workspace";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/v1/health")) {
        return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
      }
      if (url.includes("/api/v1/reports?limit=")) {
        return new Response(JSON.stringify(emptyReportsResponse()), { status: 200 });
      }
      if (url.endsWith("/api/v1/comparisons") && init?.method === "POST") {
        return new Response(JSON.stringify(MOCK_COMPARISON), { status: 200 });
      }
      if (url.endsWith(`/api/v1/reports/${MOCK_COMPARISON.report_id}/chat`)) {
        return new Response(
          JSON.stringify({
            report_id: MOCK_COMPARISON.report_id,
            backend_used: "mock",
            messages: [],
            disclaimer: MOCK_HEALTH.medical_disclaimer,
          }),
          { status: 200 }
        );
      }
      return new Response("Not Found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("radio", { name: "Comparative Analysis" }));

    const inputs = container.querySelectorAll('input[type="file"]');
    expect(inputs).toHaveLength(2);

    const currentFile = new File(["DICM_CUR"], "current_scan.dcm", {
      type: "application/dicom",
    });
    const priorFile = new File(["DICM_PRI"], "prior_scan.dcm", {
      type: "application/dicom",
    });

    fireEvent.change(inputs[0], { target: { files: [currentFile] } });
    fireEvent.change(inputs[1], { target: { files: [priorFile] } });

    const compareBtn = await screen.findByRole("button", { name: /Compare images/i });
    expect(compareBtn).not.toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /Swap/i }));
    fireEvent.click(compareBtn);

    expect(await screen.findByText("Comparison report")).toBeInTheDocument();
    expect(screen.getByText(/Two-image technical comparison/i)).toBeInTheDocument();
    expect(
      screen.getByText("Changed from 512x512 px (prior) to 64x48 px (current).")
    ).toBeInTheDocument();
  });
});
