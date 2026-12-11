import { History, RefreshCw, Settings } from "lucide-react";

import type { HealthResponse } from "../types/api";

interface HeaderProps {
  health: HealthResponse | null;
  healthLoading: boolean;
  healthError: string | null;
  historyCount: number;
  onRefreshHealth: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
}

export function Header({
  health,
  healthLoading,
  healthError,
  historyCount,
  onRefreshHealth,
  onOpenHistory,
  onOpenSettings,
}: HeaderProps) {
  const renderBackendBadge = () => {
    if (healthLoading) {
      return (
        <span className="hidden sm:inline-flex items-center gap-2 text-sm text-mute mr-3">
          <span className="w-2 h-2 rounded-full bg-soft animate-pulse" />
          Checking backend…
        </span>
      );
    }

    if (healthError || !health) {
      return (
        <button
          type="button"
          onClick={onRefreshHealth}
          title={healthError ?? "Backend unreachable — click to retry"}
          className="hidden sm:inline-flex items-center gap-2 text-sm text-plum bg-peach/60 hover:bg-peach px-3 py-1 rounded-full mr-3 transition-colors"
        >
          <span className="w-2 h-2 rounded-full bg-amber-600" />
          <span>API offline</span>
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      );
    }

    const isMock = health.backend.type === "mock";
    const isReady = health.backend.ready;

    return (
      <span
        className="hidden sm:inline-flex items-center gap-2 text-sm text-mute mr-3"
        title={health.backend.detail ?? undefined}
      >
        <span
          className={`w-2 h-2 rounded-full ${
            !isReady ? "bg-amber-500" : isMock ? "bg-emerald-600" : "bg-emerald-600"
          }`}
        />
        <span>
          {isMock
            ? "Mock backend · Demo only"
            : isReady
              ? `Model ready · ${health.backend.type}`
              : `${health.backend.type} · Not ready`}
        </span>
      </span>
    );
  };

  return (
    <header className="shrink-0 h-16 px-5 lg:px-8 flex items-center justify-between bg-white/80 backdrop-blur-sm border-b border-line">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-10 h-10 rounded-xl bg-plum text-cream flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(37,30,36,.12)]"
          aria-hidden="true"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <circle cx="12" cy="12" r="3.5" stroke="#F5D8C9" strokeWidth="1.8" />
            <path d="M7 12h2M15 12h2" stroke="#F5D8C9" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </div>
        <div className="min-w-0">
          <h1 className="font-serif text-[21px] font-medium tracking-tight truncate leading-none">
            AETHRA
          </h1>
          <p className="text-[11px] text-mute truncate mt-0.5">
            Medical Image Analysis Workspace
          </p>
        </div>
      </div>

      <nav className="flex items-center gap-1" aria-label="Workspace navigation">
        {renderBackendBadge()}
        <button
          type="button"
          onClick={onOpenHistory}
          className="inline-flex items-center gap-2 h-9 rounded-xl px-3 text-sm text-ink hover:bg-lilac transition-colors"
        >
          <History className="w-4 h-4" />
          <span>History</span>
          {historyCount > 0 && (
            <span className="rounded-full bg-lilac text-plum text-xs font-medium px-1.5 py-0.5 leading-none">
              {historyCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-2 h-9 rounded-xl px-3 text-sm text-ink hover:bg-lilac transition-colors"
        >
          <Settings className="w-4 h-4" />
          <span>Settings</span>
        </button>
      </nav>
    </header>
  );
}
