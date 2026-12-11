import { RefreshCw, X } from "lucide-react";

import type { HealthResponse } from "../types/api";

interface SettingsModalProps {
  open: boolean;
  health: HealthResponse | null;
  healthError: string | null;
  onRefreshHealth: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  health,
  healthError,
  onRefreshHealth,
  onClose,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/25 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="System status and backend info"
    >
      <div
        className="bg-white border border-line rounded-[20px] p-6 w-full max-w-md shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">System & Backend Status</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-xl hover:bg-lilac transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          {healthError || !health ? (
            <div className="rounded-2xl bg-peach/65 border border-plum/20 p-3.5 text-xs text-ink">
              <p className="font-semibold text-plum">Backend Unreachable</p>
              <p className="mt-1">{healthError ?? "Could not fetch /api/v1/health."}</p>
            </div>
          ) : (
            <dl className="space-y-2.5 rounded-2xl bg-cream border border-line p-4 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-mute">Service</dt>
                <dd className="font-medium">
                  {health.service} v{health.version}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-mute">Active Backend</dt>
                <dd className="font-medium">{health.backend.type}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-mute">Backend Ready</dt>
                <dd className="font-medium">{health.backend.ready ? "Yes" : "No"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-mute">Configured Model ID</dt>
                <dd className="font-medium truncate">{health.backend.model_id}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-mute">Storage & Privacy</dt>
                <dd className="font-medium">
                  {health.local_storage_only ? "Local-only (no Auth)" : "Custom"} ·{" "}
                  {health.report_retention_days}d retention
                </dd>
              </div>
              {health.backend.detail && (
                <div className="pt-2 border-t border-line">
                  <dt className="text-mute mb-0.5">Status detail</dt>
                  <dd className="text-ink leading-relaxed">{health.backend.detail}</dd>
                </div>
              )}
            </dl>
          )}

          <p className="text-xs text-mute leading-relaxed pt-1">
            {health?.medical_disclaimer ??
              "Educational and research use only. Not clinically validated or for medical diagnosis."}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 mt-5">
          <button
            type="button"
            onClick={onRefreshHealth}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh health</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-xl text-sm font-medium bg-plum text-white hover:bg-plum2 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
