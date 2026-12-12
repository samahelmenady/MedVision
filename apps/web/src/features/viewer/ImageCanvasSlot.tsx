import { useRef, useState, type DragEvent, type MouseEvent } from "react";
import { FileCode2, RefreshCw, ScanEye, Upload, X } from "lucide-react";

import type { LoadedImageFile } from "../../types/api";
import { formatFileSize } from "./fileValidation";
import {
  renderSyntheticSampleDataUrl,
  SYNTHETIC_SAMPLES,
  type SyntheticSampleSpec,
} from "./syntheticSamples";

interface ImageCanvasSlotProps {
  slotKind: "current" | "prior";
  label?: string;
  image: LoadedImageFile | null;
  zoom: number;
  pan: { x: number; y: number };
  brightness: number;
  contrast: number;
  invert: boolean;
  isComparison: boolean;
  onSelectFile: (file: File) => void;
  onLoadSample?: (
    spec: SyntheticSampleSpec,
    dataUrl: string,
    slot?: "current" | "prior"
  ) => void;
  onRemove: () => void;
  onPanChange: (next: { x: number; y: number }) => void;
  onWheelZoom: (deltaY: number) => void;
  fileInputRef?: React.RefObject<HTMLInputElement>;
}

export function ImageCanvasSlot({
  slotKind,
  label,
  image,
  zoom,
  pan,
  brightness,
  contrast,
  invert,
  isComparison,
  onSelectFile,
  onLoadSample,
  onRemove,
  onPanChange,
  onWheelZoom,
  fileInputRef,
}: ImageCanvasSlotProps) {
  const localInputRef = useRef<HTMLInputElement>(null);
  const inputRef = fileInputRef ?? localInputRef;
  const [draggingOver, setDraggingOver] = useState(false);
  const [panning, setPanning] = useState(false);
  const panOriginRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const triggerSample = (sampleId: SyntheticSampleSpec["id"]) => {
    if (!onLoadSample) return;
    const spec =
      SYNTHETIC_SAMPLES.find((item) => item.id === sampleId) ?? SYNTHETIC_SAMPLES[0];
    const dataUrl = renderSyntheticSampleDataUrl(spec.id);
    onLoadSample(spec, dataUrl, slotKind);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDraggingOver(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) onSelectFile(dropped);
  };

  const handleMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (!image?.previewUrl || image.isDicom) return;
    setPanning(true);
    panOriginRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (!panning || !panOriginRef.current) return;
    onPanChange({
      x: panOriginRef.current.origX + (event.clientX - panOriginRef.current.startX),
      y: panOriginRef.current.origY + (event.clientY - panOriginRef.current.startY),
    });
  };

  const stopPanning = () => {
    setPanning(false);
    panOriginRef.current = null;
  };

  const filterStyle = `brightness(${brightness}%) contrast(${contrast}%) invert(${invert ? 1 : 0})`;

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDraggingOver(true);
      }}
      onDragLeave={() => setDraggingOver(false)}
      onDrop={handleDrop}
      onWheel={(event) => {
        if (image?.previewUrl) {
          event.preventDefault();
          onWheelZoom(event.deltaY);
        }
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={stopPanning}
      onMouseLeave={stopPanning}
      className={`relative flex min-h-0 flex-1 flex-col items-center justify-center rounded-[12px] transition-all duration-200 ${
        !image ? "medvision-scroll overflow-y-auto" : "overflow-hidden"
      } ${
        isComparison ? "border border-[#2F272B] bg-black/30" : ""
      } ${draggingOver ? "bg-[#211A1E] shadow-[inset_0_0_0_2px_#B6A1AE]" : ""}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.dcm,.dicom,image/jpeg,image/png,application/dicom"
        className="sr-only"
        aria-label={label ? `Upload ${label} image` : "Upload medical image"}
        onChange={(event) => {
          const picked = event.target.files?.[0];
          if (picked) onSelectFile(picked);
          event.target.value = "";
        }}
      />

      {label && (
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full border border-[#3A3035] bg-[#191517]/90 px-3 py-1 text-[11px] font-semibold text-[#EFE7EC] backdrop-blur-sm">
          <span>{label}</span>
          {image && (
            <>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  inputRef.current?.click();
                }}
                aria-label={`Replace ${label.toLowerCase()} image`}
                className="ml-1 text-mauve transition-colors hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onRemove();
                }}
                aria-label={`Remove ${label.toLowerCase()} image`}
                className="text-mauve transition-colors hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      )}

      {!image && (
        <div
          className={`my-auto mx-auto flex w-full max-w-[420px] flex-col items-center text-center ${
            isComparison ? "px-2.5 pb-2 pt-8" : "px-3 py-2"
          }`}
        >
          <div
            className={`flex items-center justify-center rounded-[9px] border border-[#3A3035] bg-[#211B1F] text-rose shadow-card ${
              isComparison ? "mb-1 h-7 w-7" : "mb-1.5 h-8 w-8"
            }`}
          >
            <Upload className={isComparison ? "h-3 w-3 stroke-[1.5]" : "h-3.5 w-3.5 stroke-[1.5]"} />
          </div>

          <h3
            className={`font-serif font-light leading-[1.1] text-[#EFE7EC] ${
              isComparison ? "mb-0.5 text-[16.5px]" : "mb-0.5 text-[20px]"
            }`}
          >
            {slotKind === "prior" ? "Place prior image here" : "Place an image here"}
          </h3>
          <p
            className={`text-mauve ${
              isComparison ? "mb-2 text-[10.5px] leading-snug" : "mb-2.5 text-[11.5px]"
            }`}
          >
            Drag and drop a JPEG, PNG, or DICOM study file.
          </p>

          <div className={`flex flex-wrap items-center justify-center ${isComparison ? "gap-1.5" : "gap-2"}`}>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className={`inline-flex items-center gap-1 rounded-full border border-[#EFE7EC] bg-[#EFE7EC] font-semibold text-plum transition-all hover:bg-white active:scale-[0.98] ${
                isComparison ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1 text-[12px]"
              }`}
            >
              <Upload className={isComparison ? "h-3 w-3" : "h-3.5 w-3.5"} />
              <span>{slotKind === "prior" ? "Upload prior image" : "Upload image"}</span>
            </button>

            {onLoadSample && (
              <button
                type="button"
                onClick={() => triggerSample("chest")}
                className={`inline-flex items-center gap-1 rounded-full border border-[#564850] bg-transparent font-semibold text-[#EFE7EC] transition-colors hover:border-mauve hover:bg-white/10 ${
                  isComparison ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1 text-[12px]"
                }`}
              >
                <ScanEye className={isComparison ? "h-3 w-3" : "h-3.5 w-3.5"} />
                <span>Load synthetic sample</span>
              </button>
            )}
          </div>
        </div>
      )}

      {image && image.isDicom && (
        <div className="mx-6 max-w-md rounded-[16px] border border-[#3A3035] bg-[#1B1619]/90 p-6 text-center shadow-card">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#3A3035] bg-black/40 text-mauve">
            <FileCode2 className="h-6 w-6 stroke-[1.5]" />
          </div>
          <p className="font-serif text-2xl font-light text-[#EFE7EC]">
            DICOM study staged
          </p>
          <p className="mt-1 font-mono text-xs text-mauve">{image.name}</p>
          <p className="mt-1 text-xs text-mauve">
            {formatFileSize(image.sizeBytes)} · {image.extension.toUpperCase()}
          </p>
          <p className="mt-3 text-xs leading-relaxed text-[#DDD3DA]">
            Raw DICOM pixels cannot be previewed directly in browser; original file
            will be processed by the backend.
          </p>
        </div>
      )}

      {image && !image.isDicom && image.previewUrl && (
        <img
          src={image.previewUrl}
          alt={image.name}
          draggable={false}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom / 100})`,
            filter: filterStyle,
          }}
          className={`absolute inset-4 h-[calc(100%-32px)] w-[calc(100%-32px)] select-none object-contain transition-transform duration-150 ${
            panning ? "cursor-grabbing" : "cursor-grab"
          }`}
        />
      )}
    </div>
  );
}
