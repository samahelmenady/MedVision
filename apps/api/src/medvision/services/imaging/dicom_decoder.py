"""DICOM pixel decoding (linear rescale, windowing, RGB/YBR, first-frame, MONOCHROME1).

Supported transforms and explicit limits:
- Uses ``pydicom.pixels.pixel_array(ds, raw=True)`` so color-space conversion is
  performed explicitly and exactly once (never double-converted).
- Converts ``YBR_FULL`` and ``YBR_FULL_422`` to ``RGB`` once; fails explicitly if
  conversion fails or for unsupported ``YBR_ICT``/``YBR_RCT`` conversions.
- Grayscale applies linear ``RescaleSlope``/``RescaleIntercept`` and scalar (or
  first-entry) ``WindowCenter``/``WindowWidth`` clipping (ignoring non-positive
  ``WindowWidth``), optional ``MONOCHROME1`` inversion, then observed min/max
  linear scaling to ``uint8``. The decoded-byte budget reserves 32 bytes per
  pixel for temporary transform buffers, in addition to the raw sample estimate.
  ``ModalityLUTSequence`` and ``VOILUTSequence``
  are not implemented.
- Multi-frame DICOMs extract only the first frame (``num_frames`` is reported).
"""

from __future__ import annotations

from io import BytesIO

import numpy as np
import pydicom
from PIL import Image
from pydicom.errors import InvalidDicomError
from pydicom.pixels import convert_color_space
from pydicom.pixels import pixel_array as pydicom_pixel_array

from medvision.core.exceptions import ImageProcessingError, PayloadTooLargeError
from medvision.core.logging import get_logger

logger = get_logger(__name__)

SUPPORTED_DICOM_PHOTOMETRIC: frozenset[str] = frozenset(
    {
        "",
        "MONOCHROME1",
        "MONOCHROME2",
        "RGB",
        "RGBA",
        "YBR_FULL",
        "YBR_FULL_422",
        "YBR_ICT",
        "YBR_RCT",
    }
)


def decode_dicom(
    data: bytes,
    filename: str,
    *,
    max_pixels: int | None = None,
    max_decoded_bytes: int | None = None,
) -> tuple[Image.Image, dict]:
    """Decode a DICOM file with pre-decode pixel budgets and single-pass YBR conversion."""
    try:
        ds = pydicom.dcmread(BytesIO(data), force=False)
    except InvalidDicomError as exc:
        raise ImageProcessingError("Invalid DICOM file.") from exc
    except Exception as exc:  # noqa: BLE001
        raise ImageProcessingError("Failed to read DICOM file.") from exc

    if not hasattr(ds, "PixelData"):
        raise ImageProcessingError("DICOM file does not contain pixel data.")

    samples_per_pixel = int(getattr(ds, "SamplesPerPixel", 1) or 1)
    photometric = str(getattr(ds, "PhotometricInterpretation", "") or "").upper()
    modality = getattr(ds, "Modality", None)
    num_frames_attr = int(getattr(ds, "NumberOfFrames", 1) or 1)

    if photometric not in SUPPORTED_DICOM_PHOTOMETRIC:
        raise ImageProcessingError(
            f"Unsupported DICOM PhotometricInterpretation '{photometric}'.",
            details={"photometric_interpretation": photometric},
        )

    rows = getattr(ds, "Rows", None)
    cols = getattr(ds, "Columns", None)
    if rows is not None and cols is not None:
        rows_i = int(rows)
        cols_i = int(cols)
        frames_i = max(1, num_frames_attr)
        if rows_i <= 0 or cols_i <= 0:
            raise ImageProcessingError("DICOM image dimensions must be positive.")
        total_pixels = rows_i * cols_i * frames_i
        if max_pixels is not None and total_pixels > max_pixels:
            raise PayloadTooLargeError(
                f"DICOM pixel count ({total_pixels}) exceeds limit ({max_pixels}).",
                details={"rows": rows_i, "columns": cols_i, "num_frames": frames_i},
            )
        bits_allocated = int(getattr(ds, "BitsAllocated", 8) or 8)
        bytes_per_sample = max(1, (bits_allocated + 7) // 8)
        raw_sample_bytes = total_pixels * max(1, samples_per_pixel) * bytes_per_sample
        # Grayscale transforms use float64 and normalization temporaries; reserve
        # a conservative working-set allowance before invoking pydicom's decoder.
        estimated_bytes = max(raw_sample_bytes, total_pixels * 32)
        if max_decoded_bytes is not None and estimated_bytes > max_decoded_bytes:
            raise PayloadTooLargeError(
                f"Estimated decoded DICOM buffer ({estimated_bytes} bytes) exceeds limit "
                f"({max_decoded_bytes} bytes).",
                details={"max_decoded_bytes": max_decoded_bytes},
            )

    try:
        # Request raw color space so pydicom does not pre-convert YBR behind our back.
        pixel_array = pydicom_pixel_array(ds, raw=True)
    except Exception as exc:  # noqa: BLE001
        raise ImageProcessingError("Failed to extract DICOM pixel array.") from exc

    frame_array, detected_frames = extract_first_frame(
        pixel_array=pixel_array,
        samples_per_pixel=samples_per_pixel,
        num_frames_attr=num_frames_attr,
        filename=filename,
    )

    if samples_per_pixel == 3 and photometric.startswith("YBR"):
        if photometric not in ("YBR_FULL", "YBR_FULL_422"):
            raise ImageProcessingError(
                f"Unsupported DICOM color conversion from '{photometric}' to RGB in '{filename}'.",
                details={"filename": filename, "photometric_interpretation": photometric},
            )
        try:
            frame_array = convert_color_space(frame_array, photometric, "RGB")
            photometric = "RGB"
        except Exception as exc:  # noqa: BLE001
            raise ImageProcessingError(
                f"Failed YBR->RGB conversion ({photometric}) for '{filename}': {exc}",
                details={"filename": filename, "photometric_interpretation": photometric},
            ) from exc

    window_center: float | None = None
    window_width: float | None = None
    rescale_applied = False
    monochrome1_inverted = False

    if frame_array.ndim == 2:
        float_arr = frame_array.astype(np.float64)

        has_slope = hasattr(ds, "RescaleSlope")
        has_intercept = hasattr(ds, "RescaleIntercept")
        if has_slope or has_intercept:
            slope = float(getattr(ds, "RescaleSlope", 1.0))
            intercept = float(getattr(ds, "RescaleIntercept", 0.0))
            float_arr = float_arr * slope + intercept
            rescale_applied = True

        window_center, window_width = extract_window(ds)
        if window_center is not None and window_width is not None:
            if window_width > 0:
                lower = window_center - window_width / 2.0
                upper = window_center + window_width / 2.0
                float_arr = np.clip(float_arr, lower, upper)
            else:
                logger.warning("Ignoring invalid DICOM WindowWidth=%s.", window_width)
                window_center = None
                window_width = None

        if photometric == "MONOCHROME1":
            arr_min = float_arr.min()
            arr_max = float_arr.max()
            float_arr = (arr_max - float_arr) + arr_min
            monochrome1_inverted = True

        uint8_arr = normalize_to_uint8(float_arr)
        pil_image = Image.fromarray(uint8_arr, mode="L")

    elif frame_array.ndim == 3 and frame_array.shape[-1] in (3, 4):
        uint8_arr = (
            frame_array
            if frame_array.dtype == np.uint8
            else normalize_to_uint8(frame_array.astype(np.float64))
        )
        mode = "RGBA" if uint8_arr.shape[-1] == 4 else "RGB"
        pil_image = Image.fromarray(uint8_arr, mode=mode)
    else:
        raise ImageProcessingError(
            f"Unsupported DICOM pixel array shape {frame_array.shape} in '{filename}'.",
            details={"filename": filename, "shape": list(frame_array.shape)},
        )

    return pil_image, {
        "format": "DICOM",
        "modality": str(modality) if modality is not None else None,
        "photometric_interpretation": photometric or None,
        "samples_per_pixel": samples_per_pixel,
        "num_frames": detected_frames,
        "window_center": window_center,
        "window_width": window_width,
        "rescale_applied": rescale_applied,
        "monochrome1_inverted": monochrome1_inverted,
    }


def extract_first_frame(
    *,
    pixel_array: np.ndarray,
    samples_per_pixel: int,
    num_frames_attr: int,
    filename: str,
) -> tuple[np.ndarray, int]:
    """Distinguish (H, W), (H, W, C) RGB, (N, H, W) multi-frame, and (N, H, W, C)."""
    if pixel_array.ndim == 2:
        return pixel_array, 1

    if pixel_array.ndim == 3:
        is_color = samples_per_pixel in (3, 4) or (
            num_frames_attr == 1 and pixel_array.shape[-1] in (3, 4)
        )
        if is_color:
            return pixel_array, 1
        return pixel_array[0], int(pixel_array.shape[0])

    if pixel_array.ndim == 4 and pixel_array.shape[-1] in (3, 4):
        return pixel_array[0], int(pixel_array.shape[0])

    raise ImageProcessingError(
        f"Unsupported DICOM dimensions (ndim={pixel_array.ndim}, shape={pixel_array.shape}) "
        f"in '{filename}'.",
        details={"filename": filename, "shape": list(pixel_array.shape)},
    )


def extract_window(ds: object) -> tuple[float | None, float | None]:
    """Extract first scalar WindowCenter and WindowWidth if both are present."""
    wc = getattr(ds, "WindowCenter", None)
    ww = getattr(ds, "WindowWidth", None)
    if wc is None or ww is None:
        return None, None

    wc_val = float(wc[0]) if hasattr(wc, "__iter__") and not isinstance(wc, str) else float(wc)
    ww_val = float(ww[0]) if hasattr(ww, "__iter__") and not isinstance(ww, str) else float(ww)
    return wc_val, ww_val


def normalize_to_uint8(arr: np.ndarray) -> np.ndarray:
    """Scale a numeric array linearly into [0, 255] uint8."""
    arr_min = float(arr.min())
    arr_max = float(arr.max())
    if arr_max > arr_min:
        scaled = (arr - arr_min) / (arr_max - arr_min) * 255.0
        return np.clip(scaled, 0.0, 255.0).astype(np.uint8)
    return np.zeros(arr.shape, dtype=np.uint8)
