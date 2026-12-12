import { useCallback, useRef, useState } from "react";
import { ArrowLeftRight } from "lucide-react";

import type { AnalysisType, LoadedImageFile } from "../../types/api";
import { formatFileSize } from "./fileValidation";
import { ImageCanvasSlot } from "./ImageCanvasSlot";
import type { SyntheticSampleSpec } from "./syntheticSamples";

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
      className="medvision-viewer flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-[16px] border border-[#2C2429] text-[#DDD3DA] shadow-[0_14px_34px_rgba(42,21,37,0.2)] max-[900px]:min-h-[340px]"
    >
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[#2C2429] bg-[#191517]/80 px-4 py-2.5 text-xs">
        <span className="font-semibold uppercase tracking-[0.12em] text-mauve">
          {isComparison ? "Comparative Study Viewer" : "Medical Image Viewer"}
        </span>
        {isComparison ? (
          <button
            type="button"
            onClick={onSwapImages}
            disabled={!loadedImage && !priorImage}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#564850] px-3 py-1 text-xs font-medium text-[#EFE7EC] transition-colors hover:border-mauve hover:bg-white/10 disabled:opacity-45"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Swap</span>
          </button>
        ) : (
          <span className="text-[11px] text-mauve/80">
            JPEG · PNG · DICOM
          </span>
        )}
      </div>

      <div
        className={`flex min-h-0 flex-1 ${isComparison ? "grid grid-cols-1 gap-2.5 p-2.5 md:grid-cols-2" : "flex-col p-2"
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

      <div
        id="info"
        className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-[#2C2429] bg-[#120F11]/85 px-4 py-2 text-xs text-mauve"
      >
        <span className="min-w-0 truncate">{infoText}</span>
        {hasAnyImage && (
          <button
            type="button"
            onClick={() => currentInputRef.current?.click()}
            className="shrink-0 rounded-full border border-[#EFE7EC] bg-[#EFE7EC] px-3.5 py-1 text-[12px] font-semibold text-plum transition-colors hover:bg-white"
          >
            Change image
          </button>
        )}
      </div>
    </section>
  );
}
