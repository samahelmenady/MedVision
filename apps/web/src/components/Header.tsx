import type { HealthResponse } from "../types/api";

interface HeaderProps {
  health: HealthResponse | null;
  healthLoading: boolean;
  healthError: string | null;
  historyCount: number;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onGoHome?: () => void;
}

export function Header({
  health,
  healthLoading,
  healthError,
  historyCount,
  onOpenHistory,
  onOpenSettings,
  onGoHome,
}: HeaderProps) {
  const isReachable = health !== null && !healthError;
  const backendType = health?.backend.type;
  const isMock = backendType === "mock";

  let dotClass = "bg-mauve";
  let statusLabel = "Checking backend";

  if (healthLoading && !health) {
    dotClass = "bg-mauve";
    statusLabel = "Checking backend";
  } else if (!isReachable) {
    dotClass = "bg-statusOff";
    statusLabel = "Backend unreachable";
  } else if (!health.backend.ready) {
    dotClass = "bg-statusOff";
    statusLabel = `Backend unavailable (${backendType})`;
  } else if (isMock) {
    dotClass = "bg-statusOn";
    statusLabel = "Mock backend · Demo only";
  } else {
    dotClass = "bg-statusOn";
    statusLabel = "Model connected";
  }

  return (
    <header className="shrink-0 border-b border-[#523048]/10 bg-white/70 backdrop-blur-md">
      <div className="mx-auto flex min-h-[58px] max-w-[1240px] flex-wrap items-center justify-between gap-3 px-5 py-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <a
            className="flex items-center gap-2.5 font-serif text-[22px] font-normal tracking-[-0.01em] text-plum"
            href="#top"
            onClick={(event) => {
              if (onGoHome) {
                event.preventDefault();
                onGoHome();
              }
            }}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-rose/85 bg-gradient-to-br from-white via-ivory to-lav p-1 shadow-sm">
              <img
                src="/medvision-logo.png"
                alt="MedVision logo"
                className="medvision-mark h-full w-full rounded-full object-contain"
              />
            </span>
            <span>MedVision</span>
          </a>
          <small className="text-[12px] font-medium text-mute">
            Medical Image Analysis Workspace
          </small>
        </div>

        <nav
          className="flex flex-wrap items-center gap-3 sm:gap-5"
          aria-label="Workspace controls"
        >
          <span
            className="inline-flex items-center gap-2 rounded-full border border-line/90 bg-white/80 px-3 py-1 text-[12px] font-medium text-mute"
            aria-live="polite"
            title={
              health
                ? `Backend: ${health.backend.type} (${health.backend.model_id})${health.backend.detail ? ` — ${health.backend.detail}` : ""}`
                : healthError ?? "Checking backend health"
            }
          >
            <i className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
            <span>{statusLabel}</span>
          </span>

          <button
            type="button"
            onClick={onOpenHistory}
            className="text-[13px] font-medium text-ink/85 transition-colors hover:text-plum hover:underline hover:underline-offset-[6px]"
          >
            History{historyCount > 0 ? ` (${historyCount})` : ""}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="text-[13px] font-medium text-ink/85 transition-colors hover:text-plum hover:underline hover:underline-offset-[6px]"
          >
            Settings
          </button>

          <a
            href="#top"
            onClick={(event) => {
              if (onGoHome) {
                event.preventDefault();
                onGoHome();
              }
            }}
            className="medvision-btn-ghost px-3.5 py-1.5 text-[12.5px]"
          >
            Home
          </a>
        </nav>
      </div>
    </header>
  );
}
