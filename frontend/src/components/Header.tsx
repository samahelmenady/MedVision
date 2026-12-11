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
    statusLabel = `Backend connected (${backendType})`;
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-white px-6 py-3 shrink-0">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
        <a
          className="flex items-center gap-2.5 font-serif text-[25px] font-normal text-plum"
          href="#top"
          onClick={(event) => {
            if (onGoHome) {
              event.preventDefault();
              onGoHome();
            }
          }}
        >
          <img
            src="/medvision-logo.png"
            alt=""
            className="h-[42px] w-auto mix-blend-multiply"
          />
          <span>MedVision</span>
        </a>
        <small className="text-xs font-medium text-mute">
          Medical Image Analysis Workspace
        </small>
      </div>

      <nav className="flex flex-wrap items-center gap-4 sm:gap-6" aria-label="Workspace controls">
        <span
          className="flex items-center gap-2 text-[13px] text-mute"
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
          className="text-sm font-medium text-ink transition-colors hover:text-plum hover:underline hover:underline-offset-[6px]"
        >
          History{historyCount > 0 ? ` (${historyCount})` : ""}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="text-sm font-medium text-ink transition-colors hover:text-plum hover:underline hover:underline-offset-[6px]"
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
          className="medvision-btn-ghost px-4 py-2 text-[13px]"
        >
          Home
        </a>
      </nav>
    </header>
  );
}
