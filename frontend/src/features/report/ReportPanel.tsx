import { useEffect, useState } from "react";
import { AlertTriangle, Copy, Download, FileText } from "lucide-react";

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

export function ReportPanel({
  status,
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
  const [viewMode, setViewMode] = useState<"structured" | "chat" | "markdown">("structured");

  // Reset back to structured view when switching reports
  useEffect(() => {
    setViewMode("structured");
  }, [report?.report_id]);

  if (status === "running") {
    return (
      <section
        aria-label="Analysis results"
        aria-busy="true"
        className="bg-white border border-line rounded-[20px] shadow-[0_1px_2px_rgba(37,30,36,.04)] p-5 flex-1 min-h-[400px] lg:min-h-0 flex flex-col"
      >
        <div className="flex-1 space-y-6">
          <div className="h-6 w-2/5 rounded-lg bg-lilac animate-pulse" />
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="space-y-2.5">
              <div className="h-4 w-1/4 rounded bg-lilac animate-pulse" />
              <div className="h-3.5 w-full rounded bg-cream animate-pulse" />
              <div className="h-3.5 w-5/6 rounded bg-cream animate-pulse" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Analysis results"
      className="bg-white border border-line rounded-[20px] shadow-[0_1px_2px_rgba(37,30,36,.04)] p-5 flex-1 min-h-[400px] lg:min-h-0 flex flex-col"
    >
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 rounded-2xl bg-peach/65 border border-plum/20 p-3.5 text-sm text-ink flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-plum shrink-0 mt-0.5" />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="text-xs font-medium text-plum hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {!report ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
          <span className="w-12 h-12 rounded-2xl bg-lilac text-plum flex items-center justify-center mb-4">
            <FileText className="w-5 h-5" />
          </span>
          <p className="text-[15px] font-semibold">No report yet</p>
          <p className="text-sm text-mute mt-1 max-w-xs">
            Load a JPEG, PNG, or DICOM image and click Analyze image to generate a structured report.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div
              role="tablist"
              aria-label="Report view format"
              className="inline-flex gap-1 p-1 bg-lilac rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "structured"}
                onClick={() => setViewMode("structured")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === "structured"
                    ? "bg-white text-plum shadow-[0_1px_2px_rgba(37,30,36,.14)]"
                    : "text-mute hover:text-ink"
                }`}
              >
                Report
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "chat"}
                onClick={() => setViewMode("chat")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === "chat"
                    ? "bg-white text-plum shadow-[0_1px_2px_rgba(37,30,36,.14)]"
                    : "text-mute hover:text-ink"
                }`}
              >
                Follow-up chat{chatMessages.length > 0 ? ` (${chatMessages.length})` : ""}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "markdown"}
                onClick={() => setViewMode("markdown")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === "markdown"
                    ? "bg-white text-plum shadow-[0_1px_2px_rgba(37,30,36,.14)]"
                    : "text-mute hover:text-ink"
                }`}
              >
                Markdown
              </button>
            </div>

            <span className="text-[11px] text-mute tabular-nums truncate">
              ID: {report.report_id.slice(0, 8)}
            </span>
          </div>

          {viewMode === "chat" ? (
            <FollowUpChat
              reportId={report.report_id}
              backendUsed={report.backend_used}
              messages={chatMessages}
              loading={chatLoading}
              error={chatError}
              onSendMessage={onSendChatMessage}
            />
          ) : (
            <>
              <div className="aethra-scroll flex-1 min-h-0 overflow-y-auto pr-2">
                {viewMode === "markdown" ? (
                  <pre className="text-xs leading-relaxed bg-cream border border-line rounded-2xl p-4 whitespace-pre-wrap font-mono text-ink">
                    {report.markdown}
                  </pre>
                ) : (
                  <ReportSections report={report} />
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-4 mt-4 border-t border-line">
                <button
                  type="button"
                  onClick={onCopyMarkdown}
                  className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-xl text-sm font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy report</span>
                </button>
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => onExport("pdf")}
                  className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-xl text-sm font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors disabled:opacity-40"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{exportingFormat === "pdf" ? "Exporting PDF…" : "Export PDF"}</span>
                </button>
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => onExport("md")}
                  className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-xl text-sm font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingFormat === "md" ? "Exporting…" : "Export Markdown"}</span>
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
