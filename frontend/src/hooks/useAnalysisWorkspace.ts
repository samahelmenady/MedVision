import { useCallback, useEffect, useRef, useState } from "react";

import { getModeOption } from "../constants/analysisModes";
import {
  ApiClientError,
  deleteReport as apiDeleteReport,
  downloadReportExport,
  fetchReport,
  fetchReportChat,
  fetchReports,
  sendReportChat,
  submitAnalysis,
  submitComparison,
} from "../services/apiClient";
import type {
  AnalysisResult,
  AnalysisType,
  ChatTurn,
  ClinicalContext,
  ExportFormat,
  LoadedImageFile,
  ReportSummary,
  StoredReport,
} from "../types/api";
import { validateMedicalUpload } from "../utils/fileValidation";
import { dataUrlToFile, type SyntheticSampleSpec } from "../utils/syntheticSamples";

export type WorkspaceStatus = "idle" | "running" | "done" | "error";

const EMPTY_CLINICAL_CONTEXT: ClinicalContext = {
  age: null,
  sex: null,
  symptoms: "",
  clinical_history: "",
  examination_notes: "",
};

export function useAnalysisWorkspace() {
  const [loadedImage, setLoadedImage] = useState<LoadedImageFile | null>(null);
  const [priorImage, setPriorImage] = useState<LoadedImageFile | null>(null);
  const [analysisType, setAnalysisType] = useState<AnalysisType>("general");
  const [query, setQuery] = useState<string>(getModeOption("general").defaultQuery);
  const [queryEdited, setQueryEdited] = useState<boolean>(false);
  const [clinicalContext, setClinicalContext] =
    useState<ClinicalContext>(EMPTY_CLINICAL_CONTEXT);

  const [status, setStatus] = useState<WorkspaceStatus>("idle");
  const [statusText, setStatusText] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [report, setReport] = useState<AnalysisResult | StoredReport | null>(null);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);

  // Persistent report history from FastAPI
  const [history, setHistory] = useState<ReportSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [retentionNotice, setRetentionNotice] = useState<string>(
    "Local storage only (no authentication)."
  );

  // Follow-up chat strictly scoped to active report_id
  const [chatMessages, setChatMessages] = useState<ChatTurn[]>([]);
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const currentUrlRef = useRef<string | null>(null);
  const priorUrlRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetchReports();
      setHistory(res.items);
      setRetentionNotice(res.retention_notice);
    } catch {
      // Keep quiet if backend is offline; header already indicates API offline
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory]);

  useEffect(() => {
    return () => {
      if (currentUrlRef.current) URL.revokeObjectURL(currentUrlRef.current);
      if (priorUrlRef.current) URL.revokeObjectURL(priorUrlRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const revokeSlotUrl = (slot: "current" | "prior") => {
    if (slot === "current" && currentUrlRef.current) {
      URL.revokeObjectURL(currentUrlRef.current);
      currentUrlRef.current = null;
    }
    if (slot === "prior" && priorUrlRef.current) {
      URL.revokeObjectURL(priorUrlRef.current);
      priorUrlRef.current = null;
    }
  };

  const resetChatState = useCallback(() => {
    setChatMessages([]);
    setChatError(null);
    setChatLoading(false);
  }, []);

  const selectAnalysisType = useCallback(
    (mode: AnalysisType) => {
      setAnalysisType(mode);
      if (!queryEdited || !query.trim()) {
        setQuery(getModeOption(mode).defaultQuery);
        setQueryEdited(false);
      }
    },
    [queryEdited, query]
  );

  const updateQuery = useCallback((value: string) => {
    setQuery(value);
    setQueryEdited(true);
  }, []);

  const resetQueryToModeDefault = useCallback(() => {
    setQuery(getModeOption(analysisType).defaultQuery);
    setQueryEdited(false);
  }, [analysisType]);

  const loadFileIntoSlot = useCallback(
    (file: File, slot: "current" | "prior") => {
      const check = validateMedicalUpload(file);
      if (!check.valid) {
        setErrorMessage(check.error);
        showToast(check.error);
        return;
      }

      setErrorMessage(null);
      setReport(null);
      setStatus("idle");
      resetChatState();

      const assignSlot = (nextImage: LoadedImageFile) => {
        if (slot === "current") setLoadedImage(nextImage);
        else setPriorImage(nextImage);
      };

      if (check.isDicom) {
        revokeSlotUrl(slot);
        assignSlot({
          file,
          name: file.name,
          sizeBytes: file.size,
          extension: check.ext,
          isDicom: true,
          previewUrl: null,
          naturalWidth: null,
          naturalHeight: null,
        });
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const probe = new Image();
      probe.onload = () => {
        revokeSlotUrl(slot);
        if (slot === "current") currentUrlRef.current = objectUrl;
        else priorUrlRef.current = objectUrl;

        assignSlot({
          file,
          name: file.name,
          sizeBytes: file.size,
          extension: check.ext,
          isDicom: false,
          previewUrl: objectUrl,
          naturalWidth: probe.naturalWidth,
          naturalHeight: probe.naturalHeight,
        });
      };
      probe.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        const msg = `Browser could not decode "${file.name}" as a valid JPEG/PNG image.`;
        setErrorMessage(msg);
        showToast(msg);
      };
      probe.src = objectUrl;
    },
    [resetChatState, showToast]
  );

  const loadFile = useCallback(
    (file: File) => loadFileIntoSlot(file, "current"),
    [loadFileIntoSlot]
  );

  const loadPriorFile = useCallback(
    (file: File) => loadFileIntoSlot(file, "prior"),
    [loadFileIntoSlot]
  );

  const loadSyntheticSample = useCallback(
    async (spec: SyntheticSampleSpec, dataUrl: string, slot: "current" | "prior" = "current") => {
      if (!dataUrl) return;
      try {
        const file = await dataUrlToFile(dataUrl, spec.filename);
        revokeSlotUrl(slot);
        const objectUrl = URL.createObjectURL(file);
        if (slot === "current") currentUrlRef.current = objectUrl;
        else priorUrlRef.current = objectUrl;

        setErrorMessage(null);
        setReport(null);
        setStatus("idle");
        resetChatState();

        const loaded: LoadedImageFile = {
          file,
          name: spec.filename,
          sizeBytes: file.size,
          extension: ".jpg",
          isDicom: false,
          previewUrl: objectUrl,
          naturalWidth: 600,
          naturalHeight: 700,
          isSyntheticSample: true,
        };
        if (slot === "current") setLoadedImage(loaded);
        else setPriorImage(loaded);
      } catch {
        setErrorMessage("Failed to prepare synthetic sample image.");
      }
    },
    [resetChatState]
  );

  const swapComparisonImages = useCallback(() => {
    const tempImg = loadedImage;
    const tempUrl = currentUrlRef.current;
    currentUrlRef.current = priorUrlRef.current;
    priorUrlRef.current = tempUrl;
    setLoadedImage(priorImage);
    setPriorImage(tempImg);
    setReport(null);
    resetChatState();
  }, [loadedImage, priorImage, resetChatState]);

  const removeImage = useCallback(() => {
    abortRef.current?.abort();
    revokeSlotUrl("current");
    setLoadedImage(null);
    setReport(null);
    setErrorMessage(null);
    setStatus("idle");
    setStatusText("");
    resetChatState();
  }, [resetChatState]);

  const removePriorImage = useCallback(() => {
    abortRef.current?.abort();
    revokeSlotUrl("prior");
    setPriorImage(null);
    setReport(null);
    setErrorMessage(null);
    setStatus("idle");
    setStatusText("");
    resetChatState();
  }, [resetChatState]);

  const clearAll = useCallback(() => {
    abortRef.current?.abort();
    revokeSlotUrl("current");
    revokeSlotUrl("prior");
    setLoadedImage(null);
    setPriorImage(null);
    setAnalysisType("general");
    setQuery(getModeOption("general").defaultQuery);
    setQueryEdited(false);
    setClinicalContext(EMPTY_CLINICAL_CONTEXT);
    setReport(null);
    setErrorMessage(null);
    setStatus("idle");
    setStatusText("");
    resetChatState();
  }, [resetChatState]);

  const runAnalysis = useCallback(async () => {
    const isTwoImageMode = analysisType === "comparison";
    if (!loadedImage) {
      setErrorMessage("Please upload an image or load a synthetic sample first.");
      return;
    }
    if (isTwoImageMode && !priorImage) {
      setErrorMessage("Please upload both Current and Prior images for side-by-side comparison.");
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) {
      setErrorMessage("Please enter a clinical query before running analysis.");
      return;
    }
    if (trimmed.length > 4000) {
      setErrorMessage("Clinical query exceeds the 4000-character limit.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus("running");
    setStatusText(
      isTwoImageMode ? "Comparing Current vs Prior..." : "Uploading image to AETHRA API..."
    );
    setErrorMessage(null);
    setReport(null);
    resetChatState();

    try {
      const result =
        isTwoImageMode && priorImage
          ? await submitComparison({
              currentFile: loadedImage.file,
              priorFile: priorImage.file,
              query: trimmed,
              clinicalContext,
              signal: controller.signal,
            })
          : await submitAnalysis({
              file: loadedImage.file,
              analysisType,
              query: trimmed,
              clinicalContext,
              signal: controller.signal,
            });

      setReport(result);
      setStatus("done");
      setStatusText("");
      await refreshHistory();
      showToast(isTwoImageMode ? "Comparison completed" : "Analysis completed");
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setStatus("idle");
        setStatusText("");
        return;
      }
      const msg =
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : err instanceof Error
            ? err.message
            : "Analysis request failed.";
      setErrorMessage(msg);
      setStatus("error");
      setStatusText("");
    }
  }, [
    analysisType,
    loadedImage,
    priorImage,
    query,
    clinicalContext,
    resetChatState,
    refreshHistory,
    showToast,
  ]);

  const loadReportFromHistory = useCallback(
    async (item: ReportSummary) => {
      setStatus("running");
      setStatusText("Loading saved report...");
      setErrorMessage(null);
      resetChatState();
      try {
        const [detail, chat] = await Promise.all([
          fetchReport(item.report_id),
          fetchReportChat(item.report_id),
        ]);
        setReport(detail.report);
        setAnalysisType(detail.report.analysis_type);
        setQuery(detail.report.query);
        setQueryEdited(true);
        if (detail.report.clinical_context) {
          setClinicalContext({
            ...EMPTY_CLINICAL_CONTEXT,
            ...detail.report.clinical_context,
          });
        }
        setChatMessages(chat.messages);
        setStatus("done");
        setStatusText("");
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Could not load saved report.";
        setErrorMessage(msg);
        setStatus("error");
        setStatusText("");
      }
    },
    [resetChatState]
  );

  const deleteSavedReport = useCallback(
    async (reportId: string) => {
      try {
        await apiDeleteReport(reportId);
        setHistory((prev) => prev.filter((item) => item.report_id !== reportId));
        if (report?.report_id === reportId) {
          setReport(null);
          setStatus("idle");
          resetChatState();
        }
        showToast("Report deleted");
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to delete report.";
        setErrorMessage(msg);
        showToast(msg);
      }
    },
    [report?.report_id, resetChatState, showToast]
  );

  const sendFollowUpMessage = useCallback(
    async (message: string) => {
      if (!report) return;
      const cleaned = message.trim();
      if (!cleaned) return;
      setChatLoading(true);
      setChatError(null);
      try {
        const res = await sendReportChat(report.report_id, cleaned);
        setChatMessages(res.messages);
      } catch (err: unknown) {
        const msg =
          err instanceof ApiClientError
            ? `${err.message} (${err.code})`
            : err instanceof Error
              ? err.message
              : "Failed to send follow-up question.";
        setChatError(msg);
      } finally {
        setChatLoading(false);
      }
    },
    [report]
  );

  const exportReport = useCallback(
    async (format: ExportFormat) => {
      if (!report) return;
      setExportingFormat(format);
      try {
        const { blob, filename } = await downloadReportExport(report.report_id, format);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        showToast(format === "pdf" ? "PDF exported" : "Markdown exported");
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()} report.`;
        setErrorMessage(msg);
        showToast(msg);
      } finally {
        setExportingFormat(null);
      }
    },
    [report, showToast]
  );

  const copyMarkdown = useCallback(async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.markdown);
      showToast("Markdown report copied");
    } catch {
      showToast("Clipboard permission blocked by browser");
    }
  }, [report, showToast]);

  return {
    loadedImage,
    priorImage,
    analysisType,
    query,
    queryEdited,
    clinicalContext,
    setClinicalContext,
    status,
    statusText,
    errorMessage,
    report,
    exportingFormat,
    history,
    historyLoading,
    retentionNotice,
    chatMessages,
    chatLoading,
    chatError,
    toast,
    selectAnalysisType,
    updateQuery,
    resetQueryToModeDefault,
    loadFile,
    loadPriorFile,
    loadSyntheticSample,
    swapComparisonImages,
    removeImage,
    removePriorImage,
    clearAll,
    runAnalysis,
    refreshHistory,
    loadReportFromHistory,
    deleteSavedReport,
    sendFollowUpMessage,
    exportReport,
    copyMarkdown,
    dismissError: () => setErrorMessage(null),
  };
}
