import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Trash2, Upload } from "lucide-react";

import type { AnalysisType, ComparisonMetadata, ImageMetadata, LoadedImageFile } from "../../types/api";
import { formatFileSize } from "./fileValidation";
import { ImageCanvasSlot } from "./ImageCanvasSlot";
import { ViewerHud } from "./ViewerHud";
import {
  renderSyntheticSampleDataUrl,
  SYNTHETIC_SAMPLES,
  type SyntheticSampleSpec,
} from "./syntheticSamples";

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
    const anyPreview =
      (loadedImage && !loadedImage.isDicom) || (isComparison && priorImage && !priorImage.isDicom);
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

        {showHud && (
          <ViewerHud
            zoom={zoom}
            panEnabled={panEnabled}
            brightness={brightness}
            contrast={contrast}
            activeSlider={activeSlider}
            onZoomOut={() => setZoom((z) => Math.max(0.4, z - 0.2))}
            onZoomIn={() => setZoom((z) => Math.min(6, z + 0.2))}
            onTogglePan={() => setPanEnabled((v) => !v)}
            onToggleSlider={(slider) =>
              setActiveSlider((prev) => (prev === slider ? null : slider))
            }
            onChangeBrightness={setBrightness}
            onChangeContrast={setContrast}
            onResetView={resetView}
          />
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
