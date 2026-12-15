import { useCallback, useEffect, useRef, useState } from "react";

import type { LoadedImageFile } from "../../types/api";
import { validateMedicalUpload } from "./fileValidation";
import { dataUrlToFile, type SyntheticSampleSpec } from "./syntheticSamples";

interface UseImageSlotsOptions {
  onBeforeSlotChange?: () => void;
  onValidationError?: (message: string) => void;
  onSlotCleared?: (slot: "current" | "prior" | "all") => void;
}

export function useImageSlots(options: UseImageSlotsOptions = {}) {
  const [loadedImage, setLoadedImage] = useState<LoadedImageFile | null>(null);
  const [priorImage, setPriorImage] = useState<LoadedImageFile | null>(null);

  const currentUrlRef = useRef<string | null>(null);
  const priorUrlRef = useRef<string | null>(null);
  const slotGenerationRef = useRef<{ current: number; prior: number }>({ current: 0, prior: 0 });
  const mountedRef = useRef<boolean>(true);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const revokeSlotUrl = useCallback((slot: "current" | "prior") => {
    if (slot === "current" && currentUrlRef.current) {
      URL.revokeObjectURL(currentUrlRef.current);
      currentUrlRef.current = null;
    }
    if (slot === "prior" && priorUrlRef.current) {
      URL.revokeObjectURL(priorUrlRef.current);
      priorUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      slotGenerationRef.current.current += 1;
      slotGenerationRef.current.prior += 1;
      if (currentUrlRef.current) {
        URL.revokeObjectURL(currentUrlRef.current);
        currentUrlRef.current = null;
      }
      if (priorUrlRef.current) {
        URL.revokeObjectURL(priorUrlRef.current);
        priorUrlRef.current = null;
      }
    };
  }, []);

  const loadFileIntoSlot = useCallback(
    (file: File, slot: "current" | "prior") => {
      const check = validateMedicalUpload(file);
      if (!check.valid) {
        optionsRef.current.onValidationError?.(check.error);
        return;
      }

      const generation = ++slotGenerationRef.current[slot];
      optionsRef.current.onBeforeSlotChange?.();

      const assignSlot = (nextImage: LoadedImageFile) => {
        if (slot === "current") setLoadedImage(nextImage);
        else setPriorImage(nextImage);
      };

      if (check.isDicom) {
        revokeSlotUrl(slot);
        assignSlot({
          file,
          name: file.name,
          sizeBytes: file.size,
          extension: check.ext,
          isDicom: true,
          previewUrl: null,
          naturalWidth: null,
          naturalHeight: null,
        });
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const probe = new Image();
      probe.onload = () => {
        if (!mountedRef.current || slotGenerationRef.current[slot] !== generation) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        revokeSlotUrl(slot);
        if (slot === "current") currentUrlRef.current = objectUrl;
        else priorUrlRef.current = objectUrl;

        assignSlot({
          file,
          name: file.name,
          sizeBytes: file.size,
          extension: check.ext,
          isDicom: false,
          previewUrl: objectUrl,
          naturalWidth: probe.naturalWidth,
          naturalHeight: probe.naturalHeight,
        });
      };
      probe.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        if (!mountedRef.current || slotGenerationRef.current[slot] !== generation) {
          return;
        }
        optionsRef.current.onValidationError?.(
          `Browser could not decode "${file.name}" as a valid JPEG/PNG image.`
        );
      };
      probe.src = objectUrl;
    },
    [revokeSlotUrl]
  );

  const loadFile = useCallback(
    (file: File) => loadFileIntoSlot(file, "current"),
    [loadFileIntoSlot]
  );

  const loadPriorFile = useCallback(
    (file: File) => loadFileIntoSlot(file, "prior"),
    [loadFileIntoSlot]
  );

  const loadSyntheticSample = useCallback(
    async (spec: SyntheticSampleSpec, dataUrl: string, slot: "current" | "prior" = "current") => {
      if (!dataUrl) return;
      const generation = ++slotGenerationRef.current[slot];
      try {
        const file = await dataUrlToFile(dataUrl, spec.filename);
        if (!mountedRef.current || slotGenerationRef.current[slot] !== generation) {
          return;
        }
        revokeSlotUrl(slot);
        const objectUrl = URL.createObjectURL(file);
        if (slot === "current") currentUrlRef.current = objectUrl;
        else priorUrlRef.current = objectUrl;

        optionsRef.current.onBeforeSlotChange?.();

        const loaded: LoadedImageFile = {
          file,
          name: spec.filename,
          sizeBytes: file.size,
          extension: ".jpg",
          isDicom: false,
          previewUrl: objectUrl,
          naturalWidth: 600,
          naturalHeight: 700,
          isSyntheticSample: true,
        };
        if (slot === "current") setLoadedImage(loaded);
        else setPriorImage(loaded);
      } catch {
        if (!mountedRef.current || slotGenerationRef.current[slot] !== generation) {
          return;
        }
        optionsRef.current.onValidationError?.("Failed to prepare synthetic sample image.");
      }
    },
    [revokeSlotUrl]
  );

  const swapComparisonImages = useCallback(() => {
    slotGenerationRef.current.current += 1;
    slotGenerationRef.current.prior += 1;
    const prevCurrent = loadedImage;
    const prevPrior = priorImage;
    const tempUrl = currentUrlRef.current;
    currentUrlRef.current = priorUrlRef.current;
    priorUrlRef.current = tempUrl;
    setLoadedImage(prevPrior);
    setPriorImage(prevCurrent);
    optionsRef.current.onBeforeSlotChange?.();
  }, [loadedImage, priorImage]);

  const removeImage = useCallback(() => {
    slotGenerationRef.current.current += 1;
    revokeSlotUrl("current");
    setLoadedImage(null);
    optionsRef.current.onSlotCleared?.("current");
  }, [revokeSlotUrl]);

  const removePriorImage = useCallback(() => {
    slotGenerationRef.current.prior += 1;
    revokeSlotUrl("prior");
    setPriorImage(null);
    optionsRef.current.onSlotCleared?.("prior");
  }, [revokeSlotUrl]);

  const clearImageSlots = useCallback(() => {
    slotGenerationRef.current.current += 1;
    slotGenerationRef.current.prior += 1;
    revokeSlotUrl("current");
    revokeSlotUrl("prior");
    setLoadedImage(null);
    setPriorImage(null);
    optionsRef.current.onSlotCleared?.("all");
  }, [revokeSlotUrl]);

  return {
    loadedImage,
    priorImage,
    loadFile,
    loadPriorFile,
    loadSyntheticSample,
    swapComparisonImages,
    removeImage,
    removePriorImage,
    clearImageSlots,
  };
}
