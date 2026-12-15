import { useEffect } from "react";
import { RefreshCw, X } from "lucide-react";
import type { HealthResponse } from "../types/api";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  health: HealthResponse | null;
  healthLoading: boolean;
  healthError: string | null;
  retentionNotice: string | null;
  onRefreshHealth: () => void;
}

export function SettingsModal({
  open,
  onClose,
  health,
  healthLoading,
  healthError,
  retentionNotice,
  onRefreshHealth,
}: SettingsModalProps) {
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
      aria-labelledby="settings-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[460px] rounded-[20px] border border-line bg-white p-7 shadow-shell">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h3
              id="settings-modal-title"
              className="font-serif text-[30px] font-light leading-none text-plum"
            >
              Settings
            </h3>
            <p className="mt-1.5 text-xs text-mute">
              Backend runtime, privacy posture, and workspace status
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-full p-1.5 text-mute transition-colors hover:bg-lav hover:text-plum"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-lg border border-line bg-ivory p-4 text-sm space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-mute">API Status</span>
              <span className="font-semibold text-ink">
                {health ? `${health.service} · ${health.status}` : healthError ?? "Unavailable"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-mute">API Endpoint</span>
              <span className="font-mono text-xs text-ink">/api/v1</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-mute">Active Backend</span>
              <span className="font-semibold text-ink">
                {health
                  ? `${health.backend.type} (${health.backend.ready ? "ready" : "not ready"})`
                  : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-mute">Model ID</span>
              <span className="font-mono text-xs text-ink">
                {health?.backend.model_id ?? "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-mute">Local Storage Policy</span>
              <span className="font-semibold text-ink">
                {health
                  ? `${health.local_storage_only ? "Local only" : "External"} · ${health.auto_cleanup_reports ? `cleanup on (${health.report_retention_days ?? "configured"}d / ${health.max_stored_reports ?? "configured"} reports)` : "cleanup off"}`
                  : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-mute">API Version</span>
              <span className="font-semibold text-ink">
                {health?.version ?? "—"}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-lav/65 p-4 text-xs leading-relaxed text-ink">
            <p className="font-semibold text-plum">Non-diagnostic assistance notice</p>
            <p className="mt-1 text-mute">
              {health?.backend.type === "mock"
                ? "MockBackend is active. Returned reports and follow-up chat responses are synthetic demonstration data only."
                : health?.medical_disclaimer ??
                  retentionNotice ??
                  "Reports and follow-up sessions remain strictly local during development. Do not upload real patient data."}
            </p>
            {retentionNotice && health?.backend.type === "mock" && (
              <p className="mt-2 text-mute">{retentionNotice}</p>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onRefreshHealth}
            disabled={healthLoading}
            className="medvision-btn"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? "animate-spin" : ""}`} />
            Refresh health
          </button>
          <button type="button" onClick={onClose} className="medvision-btn-ghost">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
