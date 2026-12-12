import { useEffect } from "react";
import { Trash2, X } from "lucide-react";

import type { ReportSummary } from "../../types/api";

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  items: ReportSummary[];
  loading: boolean;
  retentionNotice: string | null;
  activeReportId: string | null;
  onSelectReport: (item: ReportSummary) => void;
  onDeleteReport: (reportId: string) => void;
}

export function HistoryDrawer({
  open,
  onClose,
  items,
  loading,
  retentionNotice,
  activeReportId,
  onSelectReport,
  onDeleteReport,
}: HistoryDrawerProps) {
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c191b]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-[520px] flex-col rounded-[20px] border border-line bg-white p-7 shadow-shell">
        <div className="mb-4 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h3
              id="history-modal-title"
              className="font-serif text-[30px] font-light leading-none text-plum"
            >
              History
            </h3>
            <p className="mt-1.5 text-xs text-mute">
              {retentionNotice ?? "Local session reports stored only on this workstation."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="rounded-full p-1.5 text-mute transition-colors hover:bg-lav hover:text-plum"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="medvision-scroll flex-1 overflow-y-auto">
          {loading ? (
            <p className="py-6 text-sm text-mute">Loading saved reports...</p>
          ) : items.length === 0 ? (
            <p className="py-6 text-sm text-mute">No reports in this session yet.</p>
          ) : (
            <div>
              {items.map((item) => {
                const isActive = activeReportId === item.report_id;
                const shortId = item.report_id.slice(0, 8);
                return (
                  <div
                    key={item.report_id}
                    className={`flex items-start justify-between gap-3 border-t border-line py-3 transition-colors ${
                      isActive ? "bg-lav/45 px-2 -mx-2 rounded-lg" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectReport(item);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-plum">
                        <span className="capitalize">
                          {item.analysis_type.replace("_", " ")}
                        </span>
                        <span className="text-mute font-normal">·</span>
                        <span className="truncate font-mono text-ink">
                          {item.filename}
                        </span>
                        <span className="rounded-full bg-ivory px-2 py-0.5 text-[10px] font-medium text-mute">
                          {item.image_format}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-mute">
                        {item.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-mute/80">
                        {new Date(item.created_at).toLocaleString()} · ID {shortId}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteReport(item.report_id)}
                      aria-label={`Delete report ${shortId}`}
                      title={`Delete report ${shortId}`}
                      className="shrink-0 rounded-full p-2 text-mute transition-colors hover:bg-[#FAF2F2] hover:text-statusOff"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end border-t border-line pt-4 shrink-0">
          <button type="button" onClick={onClose} className="medvision-btn-ghost">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
