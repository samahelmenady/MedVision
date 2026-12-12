export const SUPPORTED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".dcm", ".dicom"] as const;
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // Matches MedVisionSettings.max_image_size_mb = 50

export function getFileExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx).toLowerCase() : "";
}

export function isDicomExtension(ext: string): boolean {
  return ext === ".dcm" || ext === ".dicom";
}

export function validateMedicalUpload(
  file: File
): { valid: true; ext: string; isDicom: boolean } | { valid: false; error: string } {
  const ext = getFileExtension(file.name);
  if (!SUPPORTED_EXTENSIONS.includes(ext as (typeof SUPPORTED_EXTENSIONS)[number])) {
    return {
      valid: false,
      error: `Unsupported format "${ext || "unknown"}". Accepted formats: JPEG, PNG, and DICOM (.dcm, .dicom).`,
    };
  }
  if (file.size === 0) {
    return {
      valid: false,
      error: `File "${file.name}" is empty (0 bytes).`,
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: `File "${file.name}" (${formatFileSize(file.size)}) exceeds the 50 MB upload limit.`,
    };
  }
  return { valid: true, ext, isDicom: isDicomExtension(ext) };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
