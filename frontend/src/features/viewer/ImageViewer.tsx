import { useCallback, useRef, useState } from "react";
import { ArrowLeftRight } from "lucide-react";

import type { AnalysisType, LoadedImageFile } from "../../types/api";
import { formatFileSize } from "./fileValidation";
import { ImageCanvasSlot } from "./ImageCanvasSlot";
import type { SyntheticSampleSpec } from "./syntheticSamples";
import { ViewerHud } from "./ViewerHud";

interface ImageViewerProps {
  analysisType: AnalysisType;
  loadedImage: LoadedImageFile | null;
  priorImage: LoadedImageFile | null;
  onSelectFile: (file: File) => void;
  onSelectPriorFile: (file: File) => void;
  onLoadSyntheticSample: (
    spec: SyntheticSampleSpec,
    dataUrl: string,
    slot?: "current" | "prior"
  ) => void;
  onSwapImages: () => void;
  onRemoveImage: () => void;
  onRemovePriorImage: () => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function describeSlot(image: LoadedImageFile): string {
  const base = `${image.name}, ${formatFileSize(image.sizeBytes)}`;
  if (image.isDicom) {
    return `${base} · DICOM staged for backend decoding`;
  }
  if (image.naturalWidth && image.naturalHeight) {
    return `${base}, ${image.naturalWidth} × ${image.naturalHeight} px`;
  }
  return base;
}

export function ImageViewer({
  analysisType,
  loadedImage,
  priorImage,
  onSelectFile,
  onSelectPriorFile,
  onLoadSyntheticSample,
  onSwapImages,
  onRemoveImage,
  onRemovePriorImage,
}: ImageViewerProps) {
  const isComparison = analysisType === "comparison";
  const currentInputRef = useRef<HTMLInputElement>(null);

  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [invert, setInvert] = useState(false);

  const resetView = useCallback(() => {
    setZoom(100);
    setPan({ x: 0, y: 0 });
    setBrightness(100);
    setContrast(100);
    setInvert(false);
  }, []);

  const handleZoomStep = useCallback((delta: number) => {
    setZoom((prev) => clamp(prev + delta, 50, 300));
  }, []);

  const handleWheelZoom = useCallback((deltaY: number) => {
    setZoom((prev) => clamp(prev + (deltaY < 0 ? 10 : -10), 50, 300));
  }, []);

  const hasAnyImage = loadedImage !== null || (isComparison && priorImage !== null);

  let infoText = "No image selected";
  if (isComparison) {
    if (loadedImage && priorImage) {
      infoText = `Current: ${describeSlot(loadedImage)} | Prior: ${describeSlot(priorImage)}`;
    } else if (loadedImage) {
      infoText = `Current: ${describeSlot(loadedImage)} · Add Prior image to compare`;
    } else if (priorImage) {
      infoText = `Prior: ${describeSlot(priorImage)} · Add Current image to compare`;
    } else {
      infoText = "Comparative mode: upload Current and Prior images side-by-side";
    }
  } else if (loadedImage) {
    infoText = describeSlot(loadedImage);
  }

  return (
    <section
      aria-label="Medical image viewer"
      className="medvision-viewer m-[14px] flex min-h-0 flex-col overflow-hidden rounded-[12px] text-[#DDD3DA] max-[900px]:order-[-1] max-[900px]:h-[70vh]"
    >
      {isComparison && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C31] px-[18px] py-2.5 text-xs shrink-0">
          <span className="font-medium text-mauve">
            Side-by-side Current & Prior study slots
          </span>
          <button
            type="button"
            onClick={onSwapImages}
            disabled={!loadedImage && !priorImage}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#6B5C66] px-3 py-1 text-xs font-medium text-[#EFE7EC] transition-colors hover:bg-white/10 disabled:opacity-45"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Swap</span>
          </button>
        </div>
      )}

      <div
        className={`flex min-h-[300px] flex-1 ${
          isComparison ? "grid grid-cols-1 gap-3 p-3 md:grid-cols-2" : "flex-col"
        }`}
      >
        <ImageCanvasSlot
          slotKind="current"
          label={isComparison ? "Current" : undefined}
          image={loadedImage}
          zoom={zoom}
          pan={pan}
          brightness={brightness}
          contrast={contrast}
          invert={invert}
          isComparison={isComparison}
          fileInputRef={currentInputRef}
          onSelectFile={(file) => {
            resetView();
            onSelectFile(file);
          }}
          onLoadSample={(spec, dataUrl, slot) => {
            resetView();
            onLoadSyntheticSample(spec, dataUrl, slot);
          }}
          onRemove={() => {
            resetView();
            onRemoveImage();
          }}
          onPanChange={setPan}
          onWheelZoom={handleWheelZoom}
        />

        {isComparison && (
          <ImageCanvasSlot
            slotKind="prior"
            label="Prior"
            image={priorImage}
            zoom={zoom}
            pan={pan}
            brightness={brightness}
            contrast={contrast}
            invert={invert}
            isComparison={isComparison}
            onSelectFile={(file) => {
              resetView();
              onSelectPriorFile(file);
            }}
            onRemove={() => {
              resetView();
              onRemovePriorImage();
            }}
            onPanChange={setPan}
            onWheelZoom={handleWheelZoom}
          />
        )}
      </div>

      {hasAnyImage && (
        <ViewerHud
          zoom={zoom}
          brightness={brightness}
          contrast={contrast}
          invert={invert}
          onZoomChange={(val) => setZoom(clamp(val, 50, 300))}
          onZoomStep={handleZoomStep}
          onBrightnessChange={(val) => setBrightness(clamp(val, 40, 180))}
          onContrastChange={(val) => setContrast(clamp(val, 40, 220))}
          onInvertChange={setInvert}
          onResetView={resetView}
          onReplaceImage={() => currentInputRef.current?.click()}
          onRemoveImage={() => {
            resetView();
            onRemoveImage();
            if (isComparison && priorImage) onRemovePriorImage();
          }}
        />
      )}

      <div
        id="info"
        className="border-t border-[#332C31]/70 px-[18px] py-2.5 text-xs text-mauve break-words shrink-0"
      >
        {infoText}
      </div>
    </section>
  );
}
