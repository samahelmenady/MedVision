import { Contrast, Move, RotateCcw, Sun, ZoomIn, ZoomOut } from "lucide-react";

interface ViewerHudProps {
  zoom: number;
  panEnabled: boolean;
  brightness: number;
  contrast: number;
  activeSlider: "brightness" | "contrast" | null;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onTogglePan: () => void;
  onToggleSlider: (slider: "brightness" | "contrast") => void;
  onChangeBrightness: (value: number) => void;
  onChangeContrast: (value: number) => void;
  onResetView: () => void;
}

export function ViewerHud({
  zoom,
  panEnabled,
  brightness,
  contrast,
  activeSlider,
  onZoomOut,
  onZoomIn,
  onTogglePan,
  onToggleSlider,
  onChangeBrightness,
  onChangeContrast,
  onResetView,
}: ViewerHudProps) {
  const hudBtnClass =
    "w-9 h-9 inline-flex items-center justify-center rounded-xl text-white/85 hover:bg-white/10 transition-colors";

  return (
    <>
      {activeSlider && (
        <div className="absolute bottom-[68px] left-1/2 -translate-x-1/2 w-60 rounded-2xl bg-[#2A2428]/95 border border-white/10 p-4 text-xs text-white z-20 shadow-lg">
          <div className="flex justify-between mb-2">
            <span>{activeSlider === "brightness" ? "Brightness" : "Contrast"}</span>
            <span className="text-white/60">
              {activeSlider === "brightness" ? brightness : contrast}%
            </span>
          </div>
          <input
            aria-label={activeSlider === "brightness" ? "Brightness" : "Contrast"}
            type="range"
            style={{ accentColor: "#F5D8C9" }}
            min={50}
            max={activeSlider === "brightness" ? 170 : 200}
            value={activeSlider === "brightness" ? brightness : contrast}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (activeSlider === "brightness") onChangeBrightness(next);
              else onChangeContrast(next);
            }}
          />
        </div>
      )}

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-0.5 rounded-2xl bg-[#2A2428]/90 border border-white/10 px-1.5 py-1.5 z-20">
        <button
          type="button"
          title="Zoom out"
          aria-label="Zoom out"
          className={hudBtnClass}
          onClick={onZoomOut}
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="text-xs text-white/80 w-11 text-center tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          title="Zoom in"
          aria-label="Zoom in"
          className={hudBtnClass}
          onClick={onZoomIn}
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <span className="w-px h-5 bg-white/15 mx-1" />
        <button
          type="button"
          title="Toggle drag pan"
          aria-label="Toggle drag pan"
          className={`${hudBtnClass} ${panEnabled ? "bg-white/15" : ""}`}
          onClick={onTogglePan}
        >
          <Move className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Brightness"
          aria-label="Brightness"
          className={`${hudBtnClass} ${activeSlider === "brightness" ? "bg-white/15" : ""}`}
          onClick={() => onToggleSlider("brightness")}
        >
          <Sun className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Contrast"
          aria-label="Contrast"
          className={`${hudBtnClass} ${activeSlider === "contrast" ? "bg-white/15" : ""}`}
          onClick={() => onToggleSlider("contrast")}
        >
          <Contrast className="w-4 h-4" />
        </button>
        <span className="w-px h-5 bg-white/15 mx-1" />
        <button
          type="button"
          title="Reset zoom and adjustments"
          aria-label="Reset zoom"
          className={hudBtnClass}
          onClick={onResetView}
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </>
  );
}
