import { FileCode2, FileText, RefreshCw, ShieldAlert, Trash2, X } from "lucide-react";

import type { ReportSummary } from "../../types/api";

interface HistoryDrawerProps {
  open: boolean;
  items: ReportSummary[];
  loading: boolean;
  retentionNotice: string;
  onClose: () => void;
  onRefresh: () => void;
  onSelect: (item: ReportSummary) => void;
  onDelete: (reportId: string) => void;
}

export function HistoryDrawer({
  open,
  items,
  loading,
  retentionNotice,
  onClose,
  onRefresh,
  onSelect,
  onDelete,
}: HistoryDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-ink/25"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Persisted report history"
    >
      <aside
        className="w-full max-w-sm bg-cream h-full p-6 overflow-y-auto aethra-scroll shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Report history</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh history"
              title="Refresh history"
              className="p-2 rounded-xl hover:bg-lilac transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="p-2 rounded-xl hover:bg-lilac transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="mb-4 rounded-xl bg-white border border-line px-3 py-2.5 text-[11px] text-mute flex items-start gap-2">
          <ShieldAlert className="w-3.5 h-3.5 text-plum shrink-0 mt-0.5" />
          <span className="leading-relaxed">{retentionNotice}</span>
        </div>

        {items.length === 0 ? (
          <p className="text-sm text-mute leading-relaxed">
            No persisted reports found. Completed analyses and comparisons are stored locally and
            listed here.
          </p>
        ) : (
          <ul className="space-y-3 flex-1">
            {items.map((item) => (
              <li
                key={item.report_id}
                className="bg-white border border-line rounded-2xl p-3 flex items-start gap-3 hover:border-soft transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className="flex-1 min-w-0 text-left flex gap-3"
                >
                  <div className="w-11 h-12 rounded-lg bg-[#1B1719] text-peach flex items-center justify-center shrink-0">
                    {item.image_format === "DICOM" ? (
                      <FileCode2 className="w-5 h-5" />
                    ) : (
                      <FileText className="w-5 h-5" />
                    )}
                  </div>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium truncate">{item.filename}</span>
                    <span className="block text-[11px] text-mute mt-0.5 capitalize">
                      {item.is_comparison
                        ? "Two-image comparison"
                        : item.analysis_type.replace("_", " ")}{" "}
                      · {item.image_format}
                      {item.modality ? ` (${item.modality})` : ""}
                    </span>
                    <span className="block text-[11px] text-mute mt-0.5">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                    <span className="block text-xs text-ink/80 mt-1 line-clamp-2">
                      {item.summary}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete report ${item.report_id.slice(0, 8)}`}
                  title="Delete report"
                  onClick={() => onDelete(item.report_id)}
                  className="p-2 rounded-xl text-mute hover:text-plum hover:bg-lilac transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
