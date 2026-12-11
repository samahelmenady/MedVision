import { useRef, useState, type DragEvent, type MouseEvent } from "react";
import { FileCode2, RefreshCw, X } from "lucide-react";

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
  const triggerSample = (sampleId: SyntheticSampleSpec["id"]) => {
    if (!onLoadSample) return;
    const spec =
      SYNTHETIC_SAMPLES.find((item) => item.id === sampleId) ?? SYNTHETIC_SAMPLES[0];
    const dataUrl = renderSyntheticSampleDataUrl(spec.id);
    onLoadSample(spec, dataUrl, slotKind);
  };
  const [draggingOver, setDraggingOver] = useState(false);
  const [panning, setPanning] = useState(false);
  const panOriginRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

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
      className={`relative grid min-h-[280px] flex-1 place-items-center overflow-hidden rounded-xl transition-shadow ${
        isComparison ? "border border-[#332C31] bg-black/30" : ""
      } ${draggingOver ? "shadow-[inset_0_0_0_2px_#B6A1AE]" : ""}`}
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
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-film/85 px-3 py-1 text-[11px] font-semibold text-[#EFE7EC] border border-[#332C31]">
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
                className="ml-1 text-mauve hover:text-white"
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
                className="text-mauve hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      )}

      {!image && (
        <div className="max-w-md px-6 py-8 text-center">
          <h3 className="mb-2 font-serif text-[34px] font-light leading-[1.1] text-[#EFE7EC]">
            {slotKind === "prior" ? "Place prior image here" : "Place an image here"}
          </h3>
          <p className="mb-5 text-sm text-mauve">
            Drag and drop a JPEG, PNG or DICOM file.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="medvision-btn border-[#EFE7EC] bg-[#EFE7EC] text-plum hover:bg-white"
            >
              {slotKind === "prior" ? "Upload prior image" : "Upload image"}
            </button>
            {onLoadSample && (
              <button
                type="button"
                onClick={() => triggerSample("chest")}
                className="medvision-btn-ghost border-[#6B5C66] text-[#EFE7EC] hover:bg-white/10"
              >
                Load synthetic sample
              </button>
            )}
          </div>

          {onLoadSample && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-mauve">
              <span>Synthetic presets:</span>
              {SYNTHETIC_SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => triggerSample(sample.id)}
                  className="rounded-full border border-[#332C31] px-2.5 py-1 text-[11px] text-[#DDD3DA] transition-colors hover:border-mauve hover:text-white"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {image && image.isDicom && (
        <div className="mx-6 max-w-md rounded-xl border border-[#332C31] bg-black/45 p-6 text-center">
          <FileCode2 className="mx-auto mb-3 h-8 w-8 text-mauve" />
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
