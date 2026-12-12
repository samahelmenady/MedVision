import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileText,
  Maximize2,
  Minus,
  Plus,
  X,
} from "lucide-react";

import type {
  AnalysisResult,
  ChatTurn,
  ExportFormat,
  StoredReport,
  WorkspaceStatus,
} from "../../types/api";
import { FollowUpChat } from "../chat/FollowUpChat";
import { ReportDocumentModal } from "./ReportDocumentModal";
import { ReportDocumentView } from "./ReportDocumentView";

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
  const [fullReportOpen, setFullReportOpen] = useState(false);
  const [docZoom, setDocZoom] = useState(100);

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
        className="medvision-scroll flex flex-1 min-h-[260px] items-center justify-center overflow-y-auto bg-[#f4eff2] p-6"
      >
        <div className="w-full max-w-[360px] rounded-[16px] border border-line bg-white p-7 text-center text-mute shadow-card">
          <strong className="mb-1.5 block font-serif text-[24px] font-light leading-[1.15] text-plum">
            Analyzing the image
          </strong>
          <span className="text-[13px]">
            {statusText || "Processing image and generating structured report."}
          </span>
          <div className="medvision-scan mt-5" />
        </div>
      </div>
    );
  }

  if (errorMessage && !report) {
    return (
      <div
        id="report"
        aria-live="polite"
        className="medvision-scroll flex-1 min-h-[260px] overflow-y-auto bg-[#f4eff2] p-6"
      >
        <div
          role="alert"
          className="mx-auto max-w-[540px] rounded-[16px] border border-statusOff/30 bg-[#FAF2F2] p-5 text-[13px] text-ink shadow-card"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <strong className="block font-serif text-[22px] font-light text-ink">
                Analysis did not finish
              </strong>
              <p className="mt-1.5 text-mute">{errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss error"
              className="rounded-full p-1.5 text-mute transition-colors hover:bg-white hover:text-ink"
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
        className="medvision-scroll flex flex-1 min-h-[260px] items-center justify-center overflow-y-auto bg-white p-6"
      >
        <div className="max-w-[36ch] text-center text-mute">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-rose/80 bg-[#f8f5f6] text-plum shadow-sm">
            <FileText className="h-5 w-5 stroke-[1.5]" />
          </div>
          <strong className="mb-1.5 block font-serif text-[24px] font-light leading-[1.15] text-plum">
            Your report appears here
          </strong>
          <span className="text-[13px] leading-relaxed">
            Add an image in the viewer, choose an analysis mode, and select Analyze
            image.
          </span>
        </div>
      </div>
    );
  }

  const shortId = report.report_id.slice(0, 8);

  return (
    <div id="report" aria-live="polite" className="flex flex-1 min-h-0 flex-col">
      {/* Compact Single-Header Toolbar */}
      <div className="shrink-0 border-b border-line bg-white px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="pl-1 font-mono text-[12.5px] font-semibold text-ink">
              MedVision-report-{shortId}.pdf
            </span>
            {report.backend_used === "mock" && (
              <span className="rounded-full border border-rose/80 bg-lav px-2 py-0.5 text-[10.5px] font-semibold text-plum">
                Mock · Non-diagnostic
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeTab === "report" && (
              <div className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setDocZoom((z) => Math.max(70, z - 10))}
                  aria-label="Zoom out report"
                  className="rounded-[8px] border border-line bg-white px-2.5 py-1 text-plum transition-colors hover:bg-[#ede5eb]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="min-w-[38px] text-center text-[11.5px] font-medium text-mute">
                  {docZoom}%
                </span>
                <button
                  type="button"
                  onClick={() => setDocZoom((z) => Math.min(140, z + 10))}
                  aria-label="Zoom in report"
                  className="rounded-[8px] border border-line bg-white px-2.5 py-1 text-plum transition-colors hover:bg-[#ede5eb]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => onExport("pdf")}
              disabled={exportingFormat !== null}
              aria-label="Export PDF"
              className="ml-1 rounded-[8px] border border-plum bg-plum px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-plum2 disabled:opacity-45"
            >
              {exportingFormat === "pdf" ? "Exporting..." : "Save as PDF"}
            </button>
          </div>
        </div>

        {/* Compact View Tabs + Secondary Actions */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-line/50 pt-1.5">
          <div role="tablist" aria-label="Report views" className="flex flex-wrap gap-1">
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
                  className={`rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                    isSelected
                      ? "bg-plum text-white"
                      : "border border-line bg-white text-plum hover:bg-[#ede5eb]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-white px-2.5 py-1 text-[11.5px] font-medium text-plum transition-colors hover:bg-[#ede5eb]"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={() => onExport("md")}
              disabled={exportingFormat !== null}
              className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-white px-2.5 py-1 text-[11.5px] font-medium text-plum transition-colors hover:bg-[#ede5eb] disabled:opacity-45"
            >
              <Download className="h-3 w-3" />
              <span>{exportingFormat === "md" ? "Exporting..." : "Export Markdown"}</span>
            </button>
            <button
              type="button"
              onClick={() => setFullReportOpen(true)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-white px-2.5 py-1 text-[11.5px] font-medium text-plum transition-colors hover:bg-[#ede5eb]"
            >
              <Maximize2 className="h-3 w-3" />
              <span>Open Full Report</span>
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Paper Area */}
      <div className="medvision-scroll flex-1 min-h-0 overflow-y-auto bg-[#f4eff2] p-4 sm:p-5">
        {errorMessage && (
          <div
            role="alert"
            className="mb-3 flex items-start justify-between gap-3 rounded-[12px] border border-statusOff/30 bg-[#FAF2F2] px-4 py-2.5 text-xs text-ink"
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

        {activeTab === "report" && (
          <div
            style={{
              transform: `scale(${docZoom / 100})`,
              transformOrigin: "top center",
            }}
            className="transition-transform duration-150"
          >
            <ReportDocumentView report={report} />
          </div>
        )}

        {activeTab === "chat" && (
          <div className="mx-auto max-w-[640px] rounded-[12px] border border-line bg-white p-5 shadow-card">
            <FollowUpChat
              reportId={report.report_id}
              backendUsed={report.backend_used}
              messages={chatMessages}
              loading={chatLoading}
              error={chatError}
              onSendMessage={onSendChatMessage}
            />
          </div>
        )}

        {activeTab === "markdown" && (
          <pre className="medvision-scroll mx-auto max-w-[640px] overflow-x-auto rounded-[12px] border border-line bg-white p-5 font-mono text-xs leading-relaxed text-ink whitespace-pre-wrap shadow-card">
            {report.markdown}
          </pre>
        )}
      </div>

      <ReportDocumentModal
        open={fullReportOpen}
        report={report}
        copied={copied}
        exportingFormat={exportingFormat}
        onClose={() => setFullReportOpen(false)}
        onCopyMarkdown={handleCopy}
        onExport={onExport}
      />
    </div>
  );
}
