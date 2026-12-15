import { useCallback, useEffect, useRef, useState } from "react";

import { getModeOption } from "./analysisModes";
import { useReportChat } from "../chat/useReportChat";
import { useReportHistory } from "../history/useReportHistory";
import { copyTextToClipboard, triggerBlobDownload } from "../report/reportExport";
import { useImageSlots } from "../viewer/useImageSlots";
import {
  ApiClientError,
  downloadReportExport,
  fetchReport,
  submitAnalysis,
  submitComparison,
} from "../../services/apiClient";
import type {
  AnalysisResult,
  AnalysisType,
  ClinicalContext,
  ExportFormat,
  ReportSummary,
  StoredReport,
  WorkspaceStatus,
} from "../../types/api";

export type { WorkspaceStatus };

const EMPTY_CLINICAL_CONTEXT: ClinicalContext = {
  age: null,
  sex: null,
  symptoms: "",
  clinical_history: "",
  examination_notes: "",
};

export function useAnalysisWorkspace() {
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
  const [toast, setToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const historyAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    return () => {
      requestSeqRef.current += 1;
      abortRef.current?.abort();
      historyAbortRef.current?.abort();
    };
  }, []);

  const { history, historyLoading, retentionNotice, refreshHistory, removeHistoryReport } =
    useReportHistory();
  const {
    chatMessages,
    chatLoading,
    chatError,
    resetChatState,
    hydrateChatForReport,
    bindReportChat,
    sendFollowUpMessage: dispatchFollowUp,
  } = useReportChat();

  const {
    loadedImage,
    priorImage,
    loadFile,
    loadPriorFile,
    loadSyntheticSample,
    swapComparisonImages,
    removeImage,
    removePriorImage,
    clearImageSlots,
  } = useImageSlots({
    onBeforeSlotChange: () => {
      requestSeqRef.current += 1;
      abortRef.current?.abort();
      historyAbortRef.current?.abort();
      setErrorMessage(null);
      setReport(null);
      setStatus("idle");
      setStatusText("");
      resetChatState();
    },
    onValidationError: (message) => {
      setErrorMessage(message);
      showToast(message);
    },
    onSlotCleared: () => {
      requestSeqRef.current += 1;
      abortRef.current?.abort();
      historyAbortRef.current?.abort();
      setReport(null);
      setErrorMessage(null);
      setStatus("idle");
      setStatusText("");
      resetChatState();
    },
  });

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

  const clearAll = useCallback(() => {
    clearImageSlots();
    setAnalysisType("general");
    setQuery(getModeOption("general").defaultQuery);
    setQueryEdited(false);
    setClinicalContext(EMPTY_CLINICAL_CONTEXT);
  }, [clearImageSlots]);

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

    const requestId = ++requestSeqRef.current;
    abortRef.current?.abort();
    historyAbortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus("running");
    setStatusText(
      isTwoImageMode ? "Comparing Current vs Prior..." : "Uploading image to MedVision..."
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

      if (requestSeqRef.current !== requestId) return;
      setReport(result);
      bindReportChat(result.report_id, []);
      setStatus("done");
      setStatusText("");
      await refreshHistory();
      if (requestSeqRef.current !== requestId) return;
      showToast(isTwoImageMode ? "Comparison completed" : "Analysis completed");
    } catch (err: unknown) {
      if (requestSeqRef.current !== requestId) return;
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
    bindReportChat,
    clinicalContext,
    loadedImage,
    priorImage,
    query,
    refreshHistory,
    resetChatState,
    showToast,
  ]);

  const loadReportFromHistory = useCallback(
    async (item: ReportSummary) => {
      const requestId = ++requestSeqRef.current;
      abortRef.current?.abort();
      historyAbortRef.current?.abort();
      const controller = new AbortController();
      historyAbortRef.current = controller;

      setStatus("running");
      setStatusText("Loading saved report...");
      setErrorMessage(null);
      resetChatState();
      try {
        const [detail] = await Promise.all([
          fetchReport(item.report_id, controller.signal),
          hydrateChatForReport(item.report_id),
        ]);
        if (requestSeqRef.current !== requestId) return;
        setReport(detail.report);
        setAnalysisType(detail.report.analysis_type);
        setQuery(detail.report.query);
        setQueryEdited(true);
        setClinicalContext(
          detail.report.clinical_context
            ? {
                ...EMPTY_CLINICAL_CONTEXT,
                ...detail.report.clinical_context,
              }
            : { ...EMPTY_CLINICAL_CONTEXT }
        );
        setStatus("done");
        setStatusText("");
      } catch (err: unknown) {
        if (requestSeqRef.current !== requestId) return;
        if (err instanceof DOMException && err.name === "AbortError") {
          setStatus("idle");
          setStatusText("");
          return;
        }
        const msg = err instanceof Error ? err.message : "Could not load saved report.";
        setErrorMessage(msg);
        setStatus("error");
        setStatusText("");
      }
    },
    [hydrateChatForReport, resetChatState]
  );

  const deleteSavedReport = useCallback(
    async (reportId: string) => {
      try {
        await removeHistoryReport(reportId);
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
    [removeHistoryReport, report?.report_id, resetChatState, showToast]
  );

  const sendFollowUpMessage = useCallback(
    async (message: string) => dispatchFollowUp(report?.report_id, message),
    [dispatchFollowUp, report?.report_id]
  );

  const exportReport = useCallback(
    async (format: ExportFormat) => {
      if (!report) return;
      setExportingFormat(format);
      try {
        const { blob, filename } = await downloadReportExport(report.report_id, format);
        triggerBlobDownload(blob, filename);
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
    const copied = await copyTextToClipboard(report.markdown);
    showToast(copied ? "Markdown report copied" : "Clipboard permission blocked by browser");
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
