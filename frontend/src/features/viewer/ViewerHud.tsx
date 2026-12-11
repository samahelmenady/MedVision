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
    <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2.5 border-t border-[#332C31] px-[18px] py-3 text-xs text-[#DDD3DA] shrink-0">
      <div className="flex items-center gap-2">
        <label htmlFor="viewer-zoom" className="flex items-center gap-2 font-normal">
          <span>Zoom</span>
          <input
            id="viewer-zoom"
            type="range"
            aria-label="Zoom"
            min={50}
            max={300}
            value={zoom}
            onChange={(event) => onZoomChange(Number(event.target.value))}
            className="w-[90px] accent-mauve"
          />
        </label>
        <button
          type="button"
          onClick={() => onZoomStep(-20)}
          aria-label="Zoom out"
          className="px-1 text-mauve hover:text-white"
        >
          −
        </button>
        <span className="min-w-[38px] text-center tabular-nums text-mauve">
          {zoom}%
        </span>
        <button
          type="button"
          onClick={() => onZoomStep(20)}
          aria-label="Zoom in"
          className="px-1 text-mauve hover:text-white"
        >
          +
        </button>
      </div>

      <label
        htmlFor="viewer-brightness"
        className="flex items-center gap-2 font-normal"
      >
        <span>Brightness</span>
        <input
          id="viewer-brightness"
          type="range"
          aria-label="Brightness"
          min={40}
          max={180}
          value={brightness}
          onChange={(event) => onBrightnessChange(Number(event.target.value))}
          className="w-[90px] accent-mauve"
        />
      </label>

      <label
        htmlFor="viewer-contrast"
        className="flex items-center gap-2 font-normal"
      >
        <span>Contrast</span>
        <input
          id="viewer-contrast"
          type="range"
          aria-label="Contrast"
          min={40}
          max={220}
          value={contrast}
          onChange={(event) => onContrastChange(Number(event.target.value))}
          className="w-[90px] accent-mauve"
        />
      </label>

      <label className="flex cursor-pointer items-center gap-1.5 font-normal">
        <input
          type="checkbox"
          aria-label="Invert"
          checked={invert}
          onChange={(event) => onInvertChange(event.target.checked)}
          className="accent-mauve"
        />
        <span>Invert</span>
      </label>

      <div className="ml-auto flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={onResetView}
          className="cursor-pointer border-0 bg-transparent text-inherit underline underline-offset-4 hover:text-white"
        >
          Reset view
        </button>
        <button
          type="button"
          onClick={onReplaceImage}
          className="cursor-pointer border-0 bg-transparent text-inherit underline underline-offset-4 hover:text-white"
        >
          Replace image
        </button>
        <button
          type="button"
          onClick={onRemoveImage}
          className="cursor-pointer border-0 bg-transparent text-mauve underline underline-offset-4 hover:text-white"
        >
          Remove image
        </button>
      </div>
    </div>
  );
}
