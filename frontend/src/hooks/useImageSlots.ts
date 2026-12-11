import { useCallback, useEffect, useRef, useState } from "react";

import type { LoadedImageFile } from "../types/api";
import { validateMedicalUpload } from "../utils/fileValidation";
import { dataUrlToFile, type SyntheticSampleSpec } from "../utils/syntheticSamples";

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
    return () => {
      if (currentUrlRef.current) URL.revokeObjectURL(currentUrlRef.current);
      if (priorUrlRef.current) URL.revokeObjectURL(priorUrlRef.current);
    };
  }, []);

  const loadFileIntoSlot = useCallback(
    (file: File, slot: "current" | "prior") => {
      const check = validateMedicalUpload(file);
      if (!check.valid) {
        optionsRef.current.onValidationError?.(check.error);
        return;
      }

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
      try {
        const file = await dataUrlToFile(dataUrl, spec.filename);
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
        optionsRef.current.onValidationError?.("Failed to prepare synthetic sample image.");
      }
    },
    [revokeSlotUrl]
  );

  const swapComparisonImages = useCallback(() => {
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
    revokeSlotUrl("current");
    setLoadedImage(null);
    optionsRef.current.onSlotCleared?.("current");
  }, [revokeSlotUrl]);

  const removePriorImage = useCallback(() => {
    revokeSlotUrl("prior");
    setPriorImage(null);
    optionsRef.current.onSlotCleared?.("prior");
  }, [revokeSlotUrl]);

  const clearImageSlots = useCallback(() => {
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
