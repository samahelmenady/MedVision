"""DICOM medical pixel decoding with Modality LUT, Windowing, RGB, Multi-frame, and MONOCHROME1."""

from __future__ import annotations

from io import BytesIO

import numpy as np
import pydicom
from PIL import Image
from pydicom.errors import InvalidDicomError
from pydicom.pixels import convert_color_space

from medvision.core.exceptions import ImageProcessingError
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


def decode_dicom(data: bytes, filename: str) -> tuple[Image.Image, dict]:
    """Decode a DICOM file with modality rescale, windowing, RGB, and MONOCHROME1 handling."""
    try:
        ds = pydicom.dcmread(BytesIO(data), force=False)
    except InvalidDicomError as exc:
        raise ImageProcessingError(
            f"Invalid DICOM file '{filename}': {exc}",
            details={"filename": filename},
        ) from exc
    except Exception as exc:  # noqa: BLE001
        raise ImageProcessingError(
            f"Failed to read DICOM file '{filename}': {exc}",
            details={"filename": filename},
        ) from exc

    if not hasattr(ds, "PixelData"):
        raise ImageProcessingError(
            f"DICOM file '{filename}' does not contain pixel data.",
            details={"filename": filename},
        )

    try:
        pixel_array = ds.pixel_array
    except Exception as exc:  # noqa: BLE001
        raise ImageProcessingError(
            f"Failed to extract DICOM pixel array from '{filename}': {exc}",
            details={"filename": filename},
        ) from exc

    samples_per_pixel = int(getattr(ds, "SamplesPerPixel", 1) or 1)
    photometric = str(getattr(ds, "PhotometricInterpretation", "") or "").upper()
    modality = getattr(ds, "Modality", None)
    num_frames_attr = int(getattr(ds, "NumberOfFrames", 1) or 1)

    if photometric not in SUPPORTED_DICOM_PHOTOMETRIC:
        raise ImageProcessingError(
            f"Unsupported DICOM PhotometricInterpretation '{photometric}' in '{filename}'.",
            details={"filename": filename, "photometric_interpretation": photometric},
        )

    frame_array, detected_frames = extract_first_frame(
        pixel_array=pixel_array,
        samples_per_pixel=samples_per_pixel,
        num_frames_attr=num_frames_attr,
        filename=filename,
    )

    if samples_per_pixel == 3 and photometric.startswith("YBR"):
        try:
            frame_array = convert_color_space(frame_array, photometric, "RGB")
            photometric = "RGB"
        except Exception as exc:  # noqa: BLE001
            logger.warning("Failed YBR->RGB conversion for '%s': %s", filename, exc)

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
                logger.warning(
                    "Ignoring invalid DICOM WindowWidth=%s for '%s'.",
                    window_width,
                    filename,
                )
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
