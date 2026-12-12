import { describe, expect, it } from "vitest";

import { formatFileSize, validateMedicalUpload } from "./fileValidation";

describe("fileValidation", () => {
  it("accepts JPEG, PNG, and DICOM files within limits", () => {
    expect(validateMedicalUpload(new File(["abc"], "scan.jpg", { type: "image/jpeg" }))).toEqual({
      valid: true,
      ext: ".jpg",
      isDicom: false,
    });
    expect(validateMedicalUpload(new File(["abc"], "scan.PNG", { type: "image/png" }))).toEqual({
      valid: true,
      ext: ".png",
      isDicom: false,
    });
    expect(
      validateMedicalUpload(new File(["DICM"], "study.dcm", { type: "application/dicom" }))
    ).toEqual({
      valid: true,
      ext: ".dcm",
      isDicom: true,
    });
  });

  it("rejects empty files and unsupported extensions cleanly", () => {
    const empty = validateMedicalUpload(new File([], "empty.png", { type: "image/png" }));
    expect(empty.valid).toBe(false);

    const unsupported = validateMedicalUpload(new File(["hello"], "doc.pdf", { type: "application/pdf" }));
    expect(unsupported.valid).toBe(false);
    expect(formatFileSize(1536)).toBe("1.5 KB");
  });
});
