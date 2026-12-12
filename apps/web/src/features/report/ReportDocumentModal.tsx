import { useEffect } from "react";
import { Check, Copy, Download, FileDown, Printer, X } from "lucide-react";
import type { AnalysisResult, ExportFormat, StoredReport } from "../../types/api";
import { ReportDocumentView } from "./ReportDocumentView";

interface ReportDocumentModalProps {
  open: boolean;
  report: AnalysisResult | StoredReport;
  copied: boolean;
  exportingFormat: ExportFormat | null;
  onClose: () => void;
  onCopyMarkdown: () => void;
  onExport: (format: ExportFormat) => void;
}

export function ReportDocumentModal({
  open,
  report,
  copied,
  exportingFormat,
  onClose,
  onCopyMarkdown,
  onExport,
}: ReportDocumentModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full medical imaging report"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-3 backdrop-blur-sm sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex h-[90vh] w-full max-w-[860px] flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-2xl">
        {/* Sticky Top Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-white/95 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-plum" aria-hidden="true" />
            <span className="font-sans text-sm font-bold text-ink">
              Medical Imaging Report
            </span>
            <span className="hidden rounded-full bg-lav px-2.5 py-0.5 font-mono text-[11px] font-semibold text-plum sm:inline-block">
              MV-{report.report_id.slice(0, 8).toUpperCase()}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCopyMarkdown}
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
              <span>{exportingFormat === "pdf" ? "Exporting..." : "Download PDF"}</span>
            </button>
            <button
              type="button"
              onClick={() => onExport("md")}
              disabled={exportingFormat !== null}
              className="medvision-btn-ghost px-3 py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exportingFormat === "md" ? "Exporting..." : "Markdown"}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="medvision-btn-ghost hidden px-3 py-1.5 text-xs sm:inline-flex"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report view"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-ivory text-ink transition-colors hover:bg-lav hover:text-plum"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Centered Scrollable Document Body */}
        <div className="medvision-scroll flex-1 overflow-y-auto bg-[#F3EFF3]/70 p-4 sm:p-8">
          <ReportDocumentView report={report} />
        </div>
      </div>
    </div>
  );
}
