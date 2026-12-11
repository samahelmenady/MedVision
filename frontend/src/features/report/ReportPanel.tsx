import { useState } from "react";
import { Check, Copy, Download, FileDown, X } from "lucide-react";

import type {
  AnalysisResult,
  ChatTurn,
  ExportFormat,
  StoredReport,
  WorkspaceStatus,
} from "../../types/api";
import { FollowUpChat } from "../chat/FollowUpChat";
import { ReportSections } from "./ReportSections";

interface ReportPanelProps {
  status: WorkspaceStatus;
  statusText?: string;
  errorMessage: string | null;
  report: AnalysisResult | StoredReport | null;
  exportingFormat: ExportFormat | null;
  chatMessages: ChatTurn[];
  chatLoading: boolean;
  chatError: string | null;
  onDismissError: () => void;
  onCopyMarkdown: () => void;
  onExport: (format: ExportFormat) => void;
  onSendChatMessage: (message: string) => Promise<void>;
}

type ReportTab = "report" | "chat" | "markdown";

export function ReportPanel({
  status,
  statusText,
  errorMessage,
  report,
  exportingFormat,
  chatMessages,
  chatLoading,
  chatError,
  onDismissError,
  onCopyMarkdown,
  onExport,
  onSendChatMessage,
}: ReportPanelProps) {
  const [activeTab, setActiveTab] = useState<ReportTab>("report");
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    onCopyMarkdown();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (status === "running") {
    return (
      <div
        id="report"
        aria-live="polite"
        className="medvision-scroll flex-1 overflow-y-auto p-6 min-h-[220px]"
      >
        <div className="max-w-[42ch] text-mute">
          <strong className="mb-1.5 block font-serif text-[28px] font-light leading-[1.15] text-ink">
            Analyzing the image
          </strong>
          <span>{statusText || "Processing image and generating report."}</span>
          <div className="medvision-scan mt-[18px]" />
        </div>
      </div>
    );
  }

  if (errorMessage && !report) {
    return (
      <div
        id="report"
        aria-live="polite"
        className="medvision-scroll flex-1 overflow-y-auto p-6 min-h-[220px]"
      >
        <div
          role="alert"
          className="rounded-xl border border-statusOff/30 bg-[#FAF2F2] p-4 text-sm text-ink"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <strong className="block font-serif text-[24px] font-light text-ink">
                Analysis did not finish
              </strong>
              <p className="mt-1 text-mute">{errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss error"
              className="rounded-full p-1 text-mute hover:bg-white hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div
        id="report"
        aria-live="polite"
        className="medvision-scroll flex-1 overflow-y-auto p-6 min-h-[220px]"
      >
        <div className="max-w-[42ch] text-mute">
          <strong className="mb-1.5 block font-serif text-[28px] font-light leading-[1.15] text-ink">
            Your report appears here
          </strong>
          <span>Add an image, choose a mode, then select Analyze image.</span>
        </div>
      </div>
    );
  }

  const isComparison = Boolean(report.comparison_metadata) || report.analysis_type === "comparison";

  return (
    <div
      id="report"
      aria-live="polite"
      className="medvision-scroll flex-1 overflow-y-auto p-6 min-h-[220px] space-y-4"
    >
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-statusOff/30 bg-[#FAF2F2] px-4 py-3 text-xs text-ink"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="text-mute hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-[28px] font-light leading-none text-plum">
              {isComparison ? "Comparison report" : "Structured report"}
            </h2>
            {report.backend_used === "mock" && (
              <span className="rounded-full bg-lav px-2.5 py-0.5 text-[11px] font-semibold text-plum">
                Mock · Non-diagnostic
              </span>
            )}
            {report.truncated && (
              <span className="rounded-full border border-statusOff/40 bg-[#FAF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-statusOff">
                Output truncated before completion
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-mute">
            Report ID: <span className="font-mono">{report.report_id.slice(0, 8)}</span> · Model:{" "}
            {report.model_id}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="medvision-btn-ghost px-3 py-1.5 text-xs"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            onClick={() => onExport("pdf")}
            disabled={exportingFormat !== null}
            className="medvision-btn-ghost px-3 py-1.5 text-xs"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{exportingFormat === "pdf" ? "Exporting..." : "Export PDF"}</span>
          </button>
          <button
            type="button"
            onClick={() => onExport("md")}
            disabled={exportingFormat !== null}
            className="medvision-btn-ghost px-3 py-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportingFormat === "md" ? "Exporting..." : "Export Markdown"}</span>
          </button>
        </div>
      </div>

      {report.clinical_context && (
        <div className="flex flex-wrap gap-1.5">
          {report.clinical_context.age != null && (
            <span className="rounded-full border border-line bg-ivory px-2.5 py-0.5 text-xs text-ink">
              Age: {report.clinical_context.age}
            </span>
          )}
          {report.clinical_context.sex && (
            <span className="rounded-full border border-line bg-ivory px-2.5 py-0.5 text-xs text-ink">
              Sex: {report.clinical_context.sex}
            </span>
          )}
          {report.clinical_context.symptoms && (
            <span className="rounded-full border border-line bg-ivory px-2.5 py-0.5 text-xs text-ink">
              Symptoms: {report.clinical_context.symptoms}
            </span>
          )}
          {report.clinical_context.clinical_history && (
            <span className="rounded-full border border-line bg-ivory px-2.5 py-0.5 text-xs text-ink">
              History: {report.clinical_context.clinical_history}
            </span>
          )}
          {report.clinical_context.examination_notes && (
            <span className="rounded-full border border-line bg-ivory px-2.5 py-0.5 text-xs text-ink">
              Notes: {report.clinical_context.examination_notes}
            </span>
          )}
        </div>
      )}

      <div
        role="tablist"
        aria-label="Report views"
        className="flex flex-wrap gap-1.5 border-b border-line pb-3"
      >
        {(
          [
            { id: "report", label: "Report" },
            {
              id: "chat",
              label:
                chatMessages.length > 0
                  ? `Follow-up chat (${chatMessages.length})`
                  : "Follow-up chat",
            },
            { id: "markdown", label: "Markdown" },
          ] as const
        ).map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                isSelected
                  ? "bg-plum text-white"
                  : "bg-ivory text-ink hover:bg-lav"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "report" && <ReportSections report={report} />}

      {activeTab === "chat" && (
        <FollowUpChat
          reportId={report.report_id}
          backendUsed={report.backend_used}
          messages={chatMessages}
          loading={chatLoading}
          error={chatError}
          onSendMessage={onSendChatMessage}
        />
      )}

      {activeTab === "markdown" && (
        <pre className="medvision-scroll overflow-x-auto rounded-xl border border-line bg-ivory p-4 font-mono text-xs leading-relaxed text-ink whitespace-pre-wrap">
          {report.markdown}
        </pre>
      )}
    </div>
  );
}
