import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Contrast,
  FileCode2,
  Move,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import type { AnalysisType, ComparisonMetadata, ImageMetadata, LoadedImageFile } from "../types/api";
import { formatFileSize } from "../utils/fileValidation";
import {
  renderSyntheticSampleDataUrl,
  SYNTHETIC_SAMPLES,
  type SyntheticSampleSpec,
} from "../utils/syntheticSamples";

interface ImageViewerProps {
  analysisType: AnalysisType;
  loadedImage: LoadedImageFile | null;
  priorImage: LoadedImageFile | null;
  serverMetadata: ImageMetadata | null;
  comparisonMetadata: ComparisonMetadata | null;
  onSelectFile: (file: File) => void;
  onSelectPriorFile: (file: File) => void;
  onSelectSample: (spec: SyntheticSampleSpec, dataUrl: string, slot?: "current" | "prior") => void;
  onSwapImages: () => void;
  onRemoveImage: () => void;
  onRemovePriorImage: () => void;
}

interface ImageCanvasSlotProps {
  label?: string;
  image: LoadedImageFile | null;
  metadata: ImageMetadata | null;
  zoom: number;
  pan: { x: number; y: number };
  setPan: (next: { x: number; y: number }) => void;
  panEnabled: boolean;
  brightness: number;
  contrast: number;
  samples: Record<string, string>;
  onDropFile: (file: File) => void;
  onBrowse: () => void;
  onRemove?: () => void;
  onPickSample: (spec: SyntheticSampleSpec, dataUrl: string) => void;
}

function ImageCanvasSlot({
  label,
  image,
  metadata,
  zoom,
  pan,
  setPan,
  panEnabled,
  brightness,
  contrast,
  samples,
  onDropFile,
  onBrowse,
  onRemove,
  onPickSample,
}: ImageCanvasSlotProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const dropped = e.dataTransfer.files?.[0];
        if (dropped) onDropFile(dropped);
      }}
      onPointerDown={(e) => {
        if (!image || image.isDicom || !panEnabled) return;
        dragOriginRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragOriginRef.current) return;
        setPan({
          x: e.clientX - dragOriginRef.current.x,
          y: e.clientY - dragOriginRef.current.y,
        });
      }}
      onPointerUp={() => {
        dragOriginRef.current = null;
      }}
      className={`relative flex-1 min-w-0 min-h-[240px] flex items-center justify-center overflow-hidden bg-[#1B1719] ${
        image && !image.isDicom && panEnabled ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "ring-2 ring-inset ring-soft" : ""}`}
    >
      {label && (
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5">
          <span className="rounded-full bg-black/55 border border-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white">
            {label}
          </span>
          {image && (
            <span className="rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] text-white/80 max-w-[140px] truncate">
              {image.name}
            </span>
          )}
        </div>
      )}

      {image && onRemove && label && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label={`Remove ${label}`}
          title={`Remove ${label}`}
          className="absolute right-3 top-3 z-10 w-8 h-8 rounded-xl bg-black/55 hover:bg-black/75 text-white/85 flex items-center justify-center transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}

      {!image ? (
        <div className="flex flex-col items-center justify-center gap-3 px-4 text-center py-6">
          <span className="w-12 h-12 rounded-2xl bg-white/10 text-white flex items-center justify-center">
            <Upload className="w-5 h-5" />
          </span>
          <div>
            <p className="text-base font-medium text-white">
              {label ? `Drop ${label.toLowerCase()} image` : "Drop a medical image here"}
            </p>
            <p className="text-xs text-white/60 mt-1">
              JPEG, PNG, or DICOM (.dcm, .dicom) · up to 50 MB
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowse}
            className="h-9 rounded-xl bg-white px-4 text-xs font-medium text-ink hover:bg-lilac transition-colors"
          >
            Browse files
          </button>
          <div className="flex flex-wrap justify-center items-center gap-1.5 text-[11px] text-white/60">
            <span>sample:</span>
            {SYNTHETIC_SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onPickSample(sample, samples[sample.id] ?? "")}
                className="rounded-full bg-white/10 px-2.5 py-1 text-white/85 hover:bg-white/20 transition-colors"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>
      ) : image.isDicom ? (
        <div className="max-w-xs px-4 text-center text-white">
          <span className="w-12 h-12 rounded-2xl bg-white/10 text-peach flex items-center justify-center mx-auto mb-3">
            <FileCode2 className="w-6 h-6" />
          </span>
          <p className="text-sm font-semibold truncate">{image.name}</p>
          <p className="text-xs text-white/65 mt-1">
            DICOM staged · {formatFileSize(image.sizeBytes)}
          </p>
          <p className="text-[11px] text-white/75 leading-relaxed mt-2.5 bg-white/10 rounded-xl px-3 py-2.5">
            Raw DICOM pixels cannot be previewed directly in browser. Backend decodes pixels,
            Rescale LUT, Windowing, and MONOCHROME1.
          </p>
          {metadata && (
            <div className="mt-3 grid grid-cols-2 gap-1.5 text-left text-[11px] bg-[#2A2428]/90 border border-white/10 rounded-xl p-2.5">
              <div>
                <span className="text-white/55 block">Modality</span>
                <span>{metadata.modality ?? "N/A"}</span>
              </div>
              <div>
                <span className="text-white/55 block">Size</span>
                <span>
                  {metadata.width} × {metadata.height}
                </span>
              </div>
              <div>
                <span className="text-white/55 block">Photometric</span>
                <span>{metadata.photometric_interpretation ?? "N/A"}</span>
              </div>
              <div>
                <span className="text-white/55 block">Frames</span>
                <span>{metadata.num_frames}</span>
              </div>
            </div>
          )}
        </div>
      ) : (
        <img
          src={image.previewUrl ?? ""}
          alt={image.name}
          draggable={false}
          className="absolute inset-0 w-full h-full object-contain select-none"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            filter: `brightness(${brightness}%) contrast(${contrast}%)`,
          }}
        />
      )}
    </div>
  );
}

export function ImageViewer({
  analysisType,
  loadedImage,
  priorImage,
  serverMetadata,
  comparisonMetadata,
  onSelectFile,
  onSelectPriorFile,
  onSelectSample,
  onSwapImages,
  onRemoveImage,
  onRemovePriorImage,
}: ImageViewerProps) {
  const [samples, setSamples] = useState<Record<string, string>>({});
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [panEnabled, setPanEnabled] = useState<boolean>(true);
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);
  const [activeSlider, setActiveSlider] = useState<"brightness" | "contrast" | null>(null);

  const currentInputRef = useRef<HTMLInputElement | null>(null);
  const priorInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const isComparison = analysisType === "comparison";

  useEffect(() => {
    const generated: Record<string, string> = {};
    for (const sample of SYNTHETIC_SAMPLES) {
      generated[sample.id] = renderSyntheticSampleDataUrl(sample.id);
    }
    setSamples(generated);
  }, []);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setBrightness(100);
    setContrast(100);
    setActiveSlider(null);
  };

  useEffect(() => {
    resetView();
  }, [loadedImage?.name, loadedImage?.sizeBytes, priorImage?.name, priorImage?.sizeBytes]);

  useEffect(() => {
    const el = viewportRef.current;
    const anyPreview = (loadedImage && !loadedImage.isDicom) || (isComparison && priorImage && !priorImage.isDicom);
    if (!el || !anyPreview) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setZoom((prev) => Math.min(6, Math.max(0.4, prev + (event.deltaY < 0 ? 0.12 : -0.12))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [loadedImage, priorImage, isComparison]);

  const formatSlotSummary = (img: LoadedImageFile | null, meta: ImageMetadata | null) => {
    if (!img) return "Empty";
    if (meta) {
      const mod = meta.modality ? `${meta.modality} · ` : "";
      return `${meta.format} · ${mod}${meta.width}×${meta.height} px · ${formatFileSize(img.sizeBytes)}`;
    }
    if (img.isDicom) {
      return `DICOM · ${formatFileSize(img.sizeBytes)}`;
    }
    return `${img.extension.replace(".", "").toUpperCase()} · ${img.naturalWidth ?? "?"}×${img.naturalHeight ?? "?"} px · ${formatFileSize(img.sizeBytes)}`;
  };

  const infoSummary = isComparison
    ? `Current: ${formatSlotSummary(loadedImage, comparisonMetadata?.current_image ?? null)} | Prior: ${formatSlotSummary(priorImage, comparisonMetadata?.prior_image ?? null)}`
    : loadedImage
      ? formatSlotSummary(loadedImage, serverMetadata)
      : "No image loaded";

  const showHud = Boolean(
    (loadedImage && !loadedImage.isDicom) || (isComparison && priorImage && !priorImage.isDicom)
  );

  const hudBtnClass =
    "w-9 h-9 inline-flex items-center justify-center rounded-xl text-white/85 hover:bg-white/10 transition-colors";

  return (
    <section
      aria-label="Image viewer"
      className="bg-white border border-line rounded-[20px] shadow-[0_1px_2px_rgba(37,30,36,.04)] p-4 flex flex-col min-h-0 flex-1"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold leading-tight">
              {isComparison ? "Comparison viewer" : "Image viewer"}
            </h2>
            {loadedImage?.isSyntheticSample && (
              <span className="rounded-full bg-lilac text-plum px-2 py-0.5 text-[11px] font-medium">
                Synthetic sample
              </span>
            )}
            {(loadedImage?.isDicom || (isComparison && priorImage?.isDicom)) && (
              <span className="rounded-full bg-peach text-plum px-2 py-0.5 text-[11px] font-medium">
                DICOM
              </span>
            )}
          </div>
          <p className="text-xs text-mute truncate mt-0.5">
            {isComparison
              ? "Side-by-side Current vs Prior medical images"
              : loadedImage
                ? loadedImage.name
                : "Upload JPEG, PNG, DICOM or try a synthetic sample"}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isComparison ? (
            <>
              <button
                type="button"
                disabled={!loadedImage && !priorImage}
                onClick={onSwapImages}
                title="Swap Current and Prior"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors disabled:opacity-40"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Swap</span>
              </button>
              <button
                type="button"
                onClick={() => currentInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{loadedImage ? "Replace Current" : "Current"}</span>
              </button>
              <button
                type="button"
                onClick={() => priorInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{priorImage ? "Replace Prior" : "Prior"}</span>
              </button>
            </>
          ) : (
            <>
              {loadedImage && (
                <button
                  type="button"
                  onClick={onRemoveImage}
                  title="Remove image"
                  aria-label="Remove image"
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-sm font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Remove</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => currentInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-sm font-medium bg-white border border-line text-ink hover:bg-lilac transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>{loadedImage ? "Replace" : "Upload"}</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`relative flex-1 min-h-[360px] rounded-2xl overflow-hidden flex ${
          isComparison ? "flex-col md:flex-row gap-px bg-white/15" : "bg-[#1B1719]"
        }`}
      >
        <ImageCanvasSlot
          label={isComparison ? "Current" : undefined}
          image={loadedImage}
          metadata={comparisonMetadata?.current_image ?? serverMetadata}
          zoom={zoom}
          pan={pan}
          setPan={setPan}
          panEnabled={panEnabled}
          brightness={brightness}
          contrast={contrast}
          samples={samples}
          onDropFile={onSelectFile}
          onBrowse={() => currentInputRef.current?.click()}
          onRemove={isComparison ? onRemoveImage : undefined}
          onPickSample={(spec, url) => onSelectSample(spec, url, "current")}
        />

        {isComparison && (
          <ImageCanvasSlot
            label="Prior"
            image={priorImage}
            metadata={comparisonMetadata?.prior_image ?? null}
            zoom={zoom}
            pan={pan}
            setPan={setPan}
            panEnabled={panEnabled}
            brightness={brightness}
            contrast={contrast}
            samples={samples}
            onDropFile={onSelectPriorFile}
            onBrowse={() => priorInputRef.current?.click()}
            onRemove={onRemovePriorImage}
            onPickSample={(spec, url) => onSelectSample(spec, url, "prior")}
          />
        )}

        {showHud && activeSlider && (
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
                if (activeSlider === "brightness") setBrightness(next);
                else setContrast(next);
              }}
            />
          </div>
        )}

        {showHud && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-0.5 rounded-2xl bg-[#2A2428]/90 border border-white/10 px-1.5 py-1.5 z-20">
            <button
              type="button"
              title="Zoom out"
              aria-label="Zoom out"
              className={hudBtnClass}
              onClick={() => setZoom((z) => Math.max(0.4, z - 0.2))}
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
              onClick={() => setZoom((z) => Math.min(6, z + 0.2))}
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="w-px h-5 bg-white/15 mx-1" />
            <button
              type="button"
              title="Toggle drag pan"
              aria-label="Toggle drag pan"
              className={`${hudBtnClass} ${panEnabled ? "bg-white/15" : ""}`}
              onClick={() => setPanEnabled((v) => !v)}
            >
              <Move className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Brightness"
              aria-label="Brightness"
              className={`${hudBtnClass} ${activeSlider === "brightness" ? "bg-white/15" : ""}`}
              onClick={() =>
                setActiveSlider((prev) => (prev === "brightness" ? null : "brightness"))
              }
            >
              <Sun className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Contrast"
              aria-label="Contrast"
              className={`${hudBtnClass} ${activeSlider === "contrast" ? "bg-white/15" : ""}`}
              onClick={() =>
                setActiveSlider((prev) => (prev === "contrast" ? null : "contrast"))
              }
            >
              <Contrast className="w-4 h-4" />
            </button>
            <span className="w-px h-5 bg-white/15 mx-1" />
            <button
              type="button"
              title="Reset zoom and adjustments"
              aria-label="Reset zoom"
              className={hudBtnClass}
              onClick={resetView}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <input
        ref={currentInputRef}
        type="file"
        aria-label="Upload primary or current medical image"
        accept=".jpg,.jpeg,.png,.dcm,.dicom,image/jpeg,image/png,application/dicom"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) onSelectFile(picked);
          e.target.value = "";
        }}
      />

      <input
        ref={priorInputRef}
        type="file"
        aria-label="Upload prior medical image"
        accept=".jpg,.jpeg,.png,.dcm,.dicom,image/jpeg,image/png,application/dicom"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) onSelectPriorFile(picked);
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-3">
        <div className="flex items-center gap-2">
          {SYNTHETIC_SAMPLES.map((sample) => {
            const active = loadedImage?.name === sample.filename;
            return (
              <button
                key={sample.id}
                type="button"
                title={`Load synthetic sample: ${sample.label}`}
                aria-label={`Load synthetic sample: ${sample.label}`}
                onClick={() =>
                  onSelectSample(
                    sample,
                    samples[sample.id] ?? "",
                    isComparison && loadedImage && !priorImage ? "prior" : "current"
                  )
                }
                className={`w-11 h-12 rounded-lg overflow-hidden bg-black border-2 transition-colors ${
                  active ? "border-plum" : "border-transparent hover:border-soft"
                }`}
              >
                {samples[sample.id] && (
                  <img src={samples[sample.id]} alt="" className="w-full h-full object-cover" />
                )}
              </button>
            );
          })}
          <span className="text-xs text-mute ml-1">Synthetic samples</span>
        </div>

        <p className="text-xs text-mute truncate max-w-full">{infoSummary}</p>
      </div>
    </section>
  );
}
