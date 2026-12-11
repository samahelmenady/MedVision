import { useRef, useState } from "react";
import { FileCode2, Trash2, Upload } from "lucide-react";

import type { ImageMetadata, LoadedImageFile } from "../../types/api";
import { formatFileSize } from "./fileValidation";
import { SYNTHETIC_SAMPLES, type SyntheticSampleSpec } from "./syntheticSamples";

export interface ImageCanvasSlotProps {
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

export function ImageCanvasSlot({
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
