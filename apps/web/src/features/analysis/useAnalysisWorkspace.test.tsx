import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  AnalysisResult,
  ChatHistoryResponse,
  ChatMessageResponse,
  ReportDetailResponse,
  ReportListResponse,
} from "../../types/api";
import { useAnalysisWorkspace } from "./useAnalysisWorkspace";

const REPORT_A_ID = "11111111-1111-4111-8111-111111111111";
const REPORT_B_ID = "22222222-2222-4222-8222-222222222222";

function makeStoredResult(reportId: string, filename: string): AnalysisResult {
  return {
    analysis_id: `analysis-${reportId}`,
    report_id: reportId,
    created_at: "2026-12-11T12:00:00Z",
    status: "completed",
    backend_used: "mock",
    model_id: "google/medgemma-4b-it",
    analysis_type: "general",
    query: `Query for ${filename}`,
    clinical_context: null,
    image_metadata: {
      filename,
      format: "PNG",
      width: 64,
      height: 64,
      original_width: 64,
      original_height: 64,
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
    comparison_metadata: null,
    sections: { Findings: `Findings for ${filename}` },
    structured_sections: {
      findings: `Findings for ${filename}`,
      impression: null,
      differential_diagnosis: null,
      limitations: null,
      recommendations: null,
    },
    raw_text: `FINDINGS:\nFindings for ${filename}`,
    markdown: `# Report ${reportId}\n\nMock content`,
    truncated: false,
    warnings: [],
    disclaimer: "Educational use only.",
  };
}

describe("Slice 4 workspace hooks", () => {
  const originalImage = globalThis.Image;
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;

  beforeEach(() => {
    vi.restoreAllMocks();

    class MockImage {
      naturalWidth = 128;
      naturalHeight = 128;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", MockImage);
  });

  afterEach(() => {
    vi.stubGlobal("Image", originalImage);
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });

  it("cleans up ObjectURLs when replacing, removing, or unmounting image slots", async () => {
    let urlCounter = 0;
    const createSpy = vi.fn(() => `blob:mock-${++urlCounter}`);
    const revokeSpy = vi.fn();
    URL.createObjectURL = createSpy;
    URL.revokeObjectURL = revokeSpy;

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            items: [],
            total: 0,
            local_storage_only: true,
            retention_notice: "Local only",
          } satisfies ReportListResponse),
          { status: 200 }
        )
      )
    );

    const { result, unmount } = renderHook(() => useAnalysisWorkspace());
    await waitFor(() => expect(result.current.historyLoading).toBe(false));

    const firstFile = new File([new Uint8Array([1, 2, 3])], "first.png", { type: "image/png" });
    const secondFile = new File([new Uint8Array([4, 5, 6])], "second.png", { type: "image/png" });

    act(() => {
      result.current.loadFile(firstFile);
    });
    await waitFor(() => expect(result.current.loadedImage?.previewUrl).toBe("blob:mock-1"));

    act(() => {
      result.current.loadFile(secondFile);
    });
    await waitFor(() => expect(result.current.loadedImage?.previewUrl).toBe("blob:mock-2"));
    expect(revokeSpy).toHaveBeenCalledWith("blob:mock-1");

    act(() => {
      result.current.removeImage();
    });
    expect(revokeSpy).toHaveBeenCalledWith("blob:mock-2");

    unmount();
  });

  it("aborts in-flight analysis when image is removed and switches modes cleanly", async () => {
    let capturedSignal: AbortSignal | undefined;

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/reports?limit=")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                items: [],
                total: 0,
                local_storage_only: true,
                retention_notice: "Local only",
              }),
              { status: 200 }
            )
          );
        }
        if (url.endsWith("/api/v1/analyses")) {
          capturedSignal = init?.signal ?? undefined;
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          });
        }
        return Promise.resolve(new Response("Not Found", { status: 404 }));
      })
    );

    const { result } = renderHook(() => useAnalysisWorkspace());
    await waitFor(() => expect(result.current.historyLoading).toBe(false));

    act(() => {
      result.current.selectAnalysisType("comparison");
    });
    expect(result.current.analysisType).toBe("comparison");
    expect(result.current.query).toContain("Compare");

    const dcmFile = new File(["DICM"], "scan.dcm", { type: "application/dicom" });
    act(() => {
      result.current.selectAnalysisType("general");
      result.current.loadFile(dcmFile);
    });

    act(() => {
      void result.current.runAnalysis();
    });
    await waitFor(() => expect(result.current.status).toBe("running"));
    expect(capturedSignal?.aborted).toBe(false);

    act(() => {
      result.current.removeImage();
    });
    expect(capturedSignal?.aborted).toBe(true);
    await waitFor(() => expect(result.current.status).toBe("idle"));
  });

  it("isolates history and resets chat state across report switching, export, and deletion", async () => {
    const revokeSpy = vi.fn();
    URL.createObjectURL = vi.fn(() => "blob:export-url");
    URL.revokeObjectURL = revokeSpy;
    const writeTextMock = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const reportA = makeStoredResult(REPORT_A_ID, "alpha.png");
    const reportB = makeStoredResult(REPORT_B_ID, "beta.png");

    const listBody: ReportListResponse = {
      items: [
        {
          report_id: REPORT_A_ID,
          created_at: reportA.created_at,
          analysis_type: "general",
          backend_used: "mock",
          model_id: "google/medgemma-4b-it",
          filename: "alpha.png",
          image_format: "PNG",
          modality: null,
          is_comparison: false,
          truncated: false,
          summary: "Alpha summary",
        },
        {
          report_id: REPORT_B_ID,
          created_at: reportB.created_at,
          analysis_type: "general",
          backend_used: "mock",
          model_id: "google/medgemma-4b-it",
          filename: "beta.png",
          image_format: "PNG",
          modality: null,
          is_comparison: false,
          truncated: false,
          summary: "Beta summary",
        },
      ],
      total: 2,
      local_storage_only: true,
      retention_notice: "Local only",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = (init?.method ?? "GET").toUpperCase();

        if (url.includes("/api/v1/reports?limit=")) {
          return new Response(JSON.stringify(listBody), { status: 200 });
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_A_ID}/chat`) && method === "GET") {
          const body: ChatHistoryResponse = {
            report_id: REPORT_A_ID,
            backend_used: "mock",
            messages: [
              {
                turn_id: "a1",
                role: "assistant",
                content: "Alpha-only chat reply",
                created_at: "2026-12-11T12:01:00Z",
                backend_used: "mock",
              },
            ],
            disclaimer: "Educational use only.",
          };
          return new Response(JSON.stringify(body), { status: 200 });
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_A_ID}/chat`) && method === "POST") {
          const reply: ChatMessageResponse = {
            report_id: REPORT_A_ID,
            backend_used: "mock",
            user_message: {
              turn_id: "u2",
              role: "user",
              content: "Follow up?",
              created_at: "2026-12-11T12:02:00Z",
              backend_used: null,
            },
            assistant_message: {
              turn_id: "a2",
              role: "assistant",
              content: "Follow up answer for A",
              created_at: "2026-12-11T12:02:01Z",
              backend_used: "mock",
            },
            messages: [
              {
                turn_id: "a1",
                role: "assistant",
                content: "Alpha-only chat reply",
                created_at: "2026-12-11T12:01:00Z",
                backend_used: "mock",
              },
              {
                turn_id: "a2",
                role: "assistant",
                content: "Follow up answer for A",
                created_at: "2026-12-11T12:02:01Z",
                backend_used: "mock",
              },
            ],
            truncated: false,
            warnings: [],
            disclaimer: "Educational use only.",
          };
          return new Response(JSON.stringify(reply), { status: 200 });
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_B_ID}/chat`)) {
          return new Response(
            JSON.stringify({
              report_id: REPORT_B_ID,
              backend_used: "mock",
              messages: [],
              disclaimer: "Educational use only.",
            } satisfies ChatHistoryResponse),
            { status: 200 }
          );
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_A_ID}/export?format=pdf`)) {
          return new Response(new Blob(["%PDF-1.4"], { type: "application/pdf" }), {
            status: 200,
            headers: { "content-disposition": 'attachment; filename="medvision_alpha.pdf"' },
          });
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_A_ID}`) && method === "DELETE") {
          return new Response(JSON.stringify({ deleted: true, report_id: REPORT_A_ID }), {
            status: 200,
          });
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_A_ID}`)) {
          return new Response(
            JSON.stringify({
              report: reportA,
              available_exports: ["md", "pdf"],
            } satisfies ReportDetailResponse),
            { status: 200 }
          );
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_B_ID}`)) {
          return new Response(
            JSON.stringify({
              report: reportB,
              available_exports: ["md", "pdf"],
            } satisfies ReportDetailResponse),
            { status: 200 }
          );
        }
        return new Response("Not Found", { status: 404 });
      })
    );

    const { result } = renderHook(() => useAnalysisWorkspace());
    await waitFor(() => expect(result.current.history).toHaveLength(2));

    await act(async () => {
      await result.current.loadReportFromHistory(listBody.items[0]);
    });
    expect(result.current.report?.report_id).toBe(REPORT_A_ID);
    expect(result.current.chatMessages).toHaveLength(1);
    expect(result.current.chatMessages[0].content).toBe("Alpha-only chat reply");

    await act(async () => {
      await result.current.sendFollowUpMessage("Follow up?");
    });
    expect(result.current.chatMessages).toHaveLength(2);

    await act(async () => {
      await result.current.exportReport("pdf");
      await result.current.copyMarkdown();
    });
    expect(revokeSpy).toHaveBeenCalledWith("blob:export-url");
    expect(writeTextMock).toHaveBeenCalledWith(reportA.markdown);

    await act(async () => {
      await result.current.loadReportFromHistory(listBody.items[1]);
    });
    expect(result.current.report?.report_id).toBe(REPORT_B_ID);
    expect(result.current.chatMessages).toEqual([]);

    await act(async () => {
      await result.current.deleteSavedReport(REPORT_B_ID);
    });
    expect(result.current.report).toBeNull();
    expect(result.current.status).toBe("idle");
    expect(result.current.history).toHaveLength(1);
  });

  it("resets clinical context when loading a context-free report after a populated report", async () => {
    const reportWithContext: AnalysisResult = {
      ...makeStoredResult(REPORT_A_ID, "with_ctx.png"),
      clinical_context: {
        age: 62,
        sex: "male",
        symptoms: "Persistent cough",
        clinical_history: "Prior smoking history",
        examination_notes: "Mild wheeze",
      },
    };
    const reportWithoutContext: AnalysisResult = {
      ...makeStoredResult(REPORT_B_ID, "no_ctx.png"),
      clinical_context: null,
    };

    const listBody: ReportListResponse = {
      items: [
        {
          report_id: REPORT_A_ID,
          created_at: reportWithContext.created_at,
          analysis_type: "general",
          backend_used: "mock",
          model_id: "google/medgemma-4b-it",
          filename: "with_ctx.png",
          image_format: "PNG",
          modality: null,
          is_comparison: false,
          truncated: false,
          summary: "With context",
        },
        {
          report_id: REPORT_B_ID,
          created_at: reportWithoutContext.created_at,
          analysis_type: "general",
          backend_used: "mock",
          model_id: "google/medgemma-4b-it",
          filename: "no_ctx.png",
          image_format: "PNG",
          modality: null,
          is_comparison: false,
          truncated: false,
          summary: "No context",
        },
      ],
      total: 2,
      local_storage_only: true,
      retention_notice: "Local only",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/v1/reports?limit=")) {
          return new Response(JSON.stringify(listBody), { status: 200 });
        }
        if (url.endsWith(`/chat`)) {
          return new Response(
            JSON.stringify({
              report_id: REPORT_A_ID,
              messages: [],
              backend_used: "mock",
              disclaimer: "Educational use only.",
            } satisfies ChatHistoryResponse),
            { status: 200 }
          );
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_A_ID}`)) {
          return new Response(
            JSON.stringify({
              report: reportWithContext,
              available_exports: ["md", "pdf"],
            } satisfies ReportDetailResponse),
            { status: 200 }
          );
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_B_ID}`)) {
          return new Response(
            JSON.stringify({
              report: reportWithoutContext,
              available_exports: ["md", "pdf"],
            } satisfies ReportDetailResponse),
            { status: 200 }
          );
        }
        return new Response("Not Found", { status: 404 });
      })
    );

    const { result } = renderHook(() => useAnalysisWorkspace());
    await waitFor(() => expect(result.current.history).toHaveLength(2));

    await act(async () => {
      await result.current.loadReportFromHistory(listBody.items[0]);
    });
    expect(result.current.clinicalContext.age).toBe(62);
    expect(result.current.clinicalContext.symptoms).toBe("Persistent cough");

    await act(async () => {
      await result.current.loadReportFromHistory(listBody.items[1]);
    });
    expect(result.current.report?.report_id).toBe(REPORT_B_ID);
    expect(result.current.clinicalContext).toEqual({
      age: null,
      sex: null,
      symptoms: "",
      clinical_history: "",
      examination_notes: "",
    });
  });

  it("ignores out-of-order history load responses and keeps the latest selection", async () => {
    const reportA = makeStoredResult(REPORT_A_ID, "slow_alpha.png");
    const reportB = makeStoredResult(REPORT_B_ID, "fast_beta.png");

    let resolveA!: (value: Response) => void;
    let resolveB!: (value: Response) => void;
    let resolveChatA!: (value: Response) => void;
    let resolveChatB!: (value: Response) => void;

    const listBody: ReportListResponse = {
      items: [
        {
          report_id: REPORT_A_ID,
          created_at: reportA.created_at,
          analysis_type: "general",
          backend_used: "mock",
          model_id: "google/medgemma-4b-it",
          filename: "slow_alpha.png",
          image_format: "PNG",
          modality: null,
          is_comparison: false,
          truncated: false,
          summary: "Alpha",
        },
        {
          report_id: REPORT_B_ID,
          created_at: reportB.created_at,
          analysis_type: "general",
          backend_used: "mock",
          model_id: "google/medgemma-4b-it",
          filename: "fast_beta.png",
          image_format: "PNG",
          modality: null,
          is_comparison: false,
          truncated: false,
          summary: "Beta",
        },
      ],
      total: 2,
      local_storage_only: true,
      retention_notice: "Local only",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/v1/reports?limit=")) {
          return Promise.resolve(new Response(JSON.stringify(listBody), { status: 200 }));
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_A_ID}/chat`)) {
          return new Promise<Response>((resolve) => {
            resolveChatA = resolve;
          });
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_B_ID}/chat`)) {
          return new Promise<Response>((resolve) => {
            resolveChatB = resolve;
          });
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_A_ID}`)) {
          return new Promise<Response>((resolve) => {
            resolveA = resolve;
          });
        }
        if (url.endsWith(`/api/v1/reports/${REPORT_B_ID}`)) {
          return new Promise<Response>((resolve) => {
            resolveB = resolve;
          });
        }
        return Promise.resolve(new Response("Not Found", { status: 404 }));
      })
    );

    const { result } = renderHook(() => useAnalysisWorkspace());
    await waitFor(() => expect(result.current.history).toHaveLength(2));

    let loadAPromise!: Promise<void>;
    let loadBPromise!: Promise<void>;
    act(() => {
      loadAPromise = result.current.loadReportFromHistory(listBody.items[0]);
      loadBPromise = result.current.loadReportFromHistory(listBody.items[1]);
    });

    await act(async () => {
      resolveB(
        new Response(
          JSON.stringify({
            report: reportB,
            available_exports: ["md", "pdf"],
          } satisfies ReportDetailResponse),
          { status: 200 }
        )
      );
      resolveChatB(
        new Response(
          JSON.stringify({
            report_id: REPORT_B_ID,
            messages: [],
            backend_used: "mock",
            disclaimer: "Educational use only.",
          } satisfies ChatHistoryResponse),
          { status: 200 }
        )
      );
      await loadBPromise;
    });
    expect(result.current.report?.report_id).toBe(REPORT_B_ID);

    // Late resolution of report A must NOT overwrite report B.
    await act(async () => {
      resolveA(
        new Response(
          JSON.stringify({
            report: reportA,
            available_exports: ["md", "pdf"],
          } satisfies ReportDetailResponse),
          { status: 200 }
        )
      );
      resolveChatA(
        new Response(
          JSON.stringify({
            report_id: REPORT_A_ID,
            messages: [],
            backend_used: "mock",
            disclaimer: "Educational use only.",
          } satisfies ChatHistoryResponse),
          { status: 200 }
        )
      );
      await loadAPromise;
    });
    expect(result.current.report?.report_id).toBe(REPORT_B_ID);
    expect(result.current.query).toBe("Query for fast_beta.png");
    expect(result.current.status).toBe("done");
  });
});
