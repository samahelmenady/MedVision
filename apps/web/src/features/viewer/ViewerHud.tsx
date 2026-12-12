import {
  Contrast,
  ImagePlus,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface ViewerHudProps {
  zoom: number;
  brightness: number;
  contrast: number;
  invert: boolean;
  onZoomChange: (next: number) => void;
  onZoomStep: (delta: number) => void;
  onBrightnessChange: (next: number) => void;
  onContrastChange: (next: number) => void;
  onInvertChange: (next: boolean) => void;
  onResetView: () => void;
  onReplaceImage: () => void;
  onRemoveImage: () => void;
}

export function ViewerHud({
  zoom,
  brightness,
  contrast,
  invert,
  onZoomChange,
  onZoomStep,
  onBrightnessChange,
  onContrastChange,
  onInvertChange,
  onResetView,
  onReplaceImage,
  onRemoveImage,
}: ViewerHudProps) {
  return (
    <div className="shrink-0 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-[#2D2429] bg-[#191517]/95 px-5 py-3 text-xs text-[#DDD3DA]">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onZoomStep(-20)}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#352C31] bg-[#221C20] text-mauve transition-colors hover:border-mauve hover:text-white"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>

        <label htmlFor="viewer-zoom" className="flex items-center gap-2 font-normal">
          <span className="sr-only">Zoom</span>
          <input
            id="viewer-zoom"
            type="range"
            aria-label="Zoom"
            min={50}
            max={300}
            value={zoom}
            onChange={(event) => onZoomChange(Number(event.target.value))}
            className="w-[84px] accent-mauve"
          />
        </label>

        <span className="min-w-[38px] text-center font-medium tabular-nums text-rose">
          {zoom}%
        </span>

        <button
          type="button"
          onClick={() => onZoomStep(20)}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#352C31] bg-[#221C20] text-mauve transition-colors hover:border-mauve hover:text-white"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
      </div>

      <label
        htmlFor="viewer-brightness"
        className="flex items-center gap-2 font-normal text-mauve"
      >
        <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Brightness</span>
        <input
          id="viewer-brightness"
          type="range"
          aria-label="Brightness"
          min={40}
          max={180}
          value={brightness}
          onChange={(event) => onBrightnessChange(Number(event.target.value))}
          className="w-[76px] accent-mauve"
        />
      </label>

      <label
        htmlFor="viewer-contrast"
        className="flex items-center gap-2 font-normal text-mauve"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Contrast</span>
        <input
          id="viewer-contrast"
          type="range"
          aria-label="Contrast"
          min={40}
          max={220}
          value={contrast}
          onChange={(event) => onContrastChange(Number(event.target.value))}
          className="w-[76px] accent-mauve"
        />
      </label>

      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#352C31] bg-[#221C20] px-2.5 py-1 font-medium text-[#DDD3DA] transition-colors hover:border-mauve">
        <input
          type="checkbox"
          aria-label="Invert"
          checked={invert}
          onChange={(event) => onInvertChange(event.target.checked)}
          className="accent-mauve"
        />
        <Contrast className="h-3.5 w-3.5 text-mauve" aria-hidden="true" />
        <span>Invert</span>
      </label>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onResetView}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#352C31] bg-[#221C20] px-2.5 py-1 text-xs font-medium text-[#EFE7EC] transition-colors hover:border-mauve hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset view</span>
        </button>

        <button
          type="button"
          onClick={onReplaceImage}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#352C31] bg-[#221C20] px-2.5 py-1 text-xs font-medium text-[#EFE7EC] transition-colors hover:border-mauve hover:text-white"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          <span>Replace image</span>
        </button>

        <button
          type="button"
          onClick={onRemoveImage}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#352C31] bg-transparent px-2.5 py-1 text-xs font-medium text-mauve transition-colors hover:border-statusOff/60 hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Remove image</span>
        </button>
      </div>
    </div>
  );
}
