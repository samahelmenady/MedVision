"""Medical image validation, DICOM decoding, and preprocessing service."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

import numpy as np
import pydicom
from PIL import Image, UnidentifiedImageError
from pydicom.errors import InvalidDicomError
from pydicom.pixels import convert_color_space

from aethra.core.config import AethraSettings
from aethra.core.exceptions import (
    ImageProcessingError,
    PayloadTooLargeError,
    UnsupportedMediaTypeError,
)
from aethra.core.logging import get_logger
from aethra.schemas.analysis import ImageMetadata

logger = get_logger(__name__)


@dataclass(frozen=True)
class ProcessedImage:
    """Result of decoding and preprocessing a medical image."""

    image: Image.Image
    metadata: ImageMetadata


class ImageService:
    """Handles JPEG, PNG, and DICOM decoding, validation, and preprocessing."""

    def __init__(self, settings: AethraSettings) -> None:
        self._settings = settings

    def process_bytes(self, data: bytes, filename: str) -> ProcessedImage:
        """Validate and decode raw uploaded bytes into an RGB PIL Image + metadata."""
        safe_name = Path(filename or "upload").name
        ext = Path(safe_name).suffix.lower()

        if ext not in self._settings.supported_extensions:
            raise UnsupportedMediaTypeError(
                f"Unsupported file extension '{ext or 'none'}'. "
                f"Supported: {', '.join(self._settings.supported_extensions)}.",
                details={"filename": safe_name, "extension": ext},
            )

        if not data:
            raise ImageProcessingError("Uploaded file is empty.", details={"filename": safe_name})

        if len(data) > self._settings.max_image_size_bytes:
            size_mb = len(data) / (1024 * 1024)
            raise PayloadTooLargeError(
                f"File size ({size_mb:.2f} MB) exceeds limit of "
                f"{self._settings.max_image_size_mb:.0f} MB.",
                details={"filename": safe_name, "size_bytes": len(data)},
            )

        if ext in (".dcm", ".dicom"):
            raw_image, metadata_kwargs = self._decode_dicom(data, safe_name)
        else:
            raw_image, metadata_kwargs = self._decode_standard(data, safe_name, ext)

        orig_w, orig_h = raw_image.size
        self._validate_dimensions(orig_w, orig_h, safe_name)

        rgb_image = self._ensure_rgb(raw_image)
        prepared_image = self._resize_if_needed(rgb_image)
        final_w, final_h = prepared_image.size

        metadata = ImageMetadata(
            filename=safe_name,
            width=final_w,
            height=final_h,
            original_width=orig_w,
            original_height=orig_h,
            mode=prepared_image.mode,
            **metadata_kwargs,
        )
        logger.info(
            "Processed image '%s': format=%s orig=%dx%d final=%dx%d",
            safe_name,
            metadata.format,
            orig_w,
            orig_h,
            final_w,
            final_h,
        )
        return ProcessedImage(image=prepared_image, metadata=metadata)

    def _decode_standard(
        self, data: bytes, filename: str, ext: str
    ) -> tuple[Image.Image, dict]:
        """Decode a JPEG or PNG image from memory."""
        try:
            with Image.open(BytesIO(data)) as opened:
                opened.load()
                detected_format = (opened.format or "").upper()
                expected_formats = {".jpg": {"JPEG"}, ".jpeg": {"JPEG"}, ".png": {"PNG"}}
                if detected_format not in expected_formats.get(ext, set()):
                    raise ImageProcessingError(
                        f"File content format '{detected_format or 'unknown'}' does not match "
                        f"extension '{ext}'.",
                        details={"filename": filename, "detected_format": detected_format},
                    )
                image = opened.copy()
        except ImageProcessingError:
            raise
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise ImageProcessingError(
                f"Corrupt or unreadable image '{filename}': {exc}",
                details={"filename": filename},
            ) from exc

        return image, {
            "format": detected_format,
            "samples_per_pixel": len(image.getbands()),
            "num_frames": 1,
        }

    def _decode_dicom(self, data: bytes, filename: str) -> tuple[Image.Image, dict]:
        """Decode a DICOM file with modality rescale, windowing, RGB, and MONOCHROME1 fixes."""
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

        supported_photometric = {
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
        if photometric not in supported_photometric:
            raise ImageProcessingError(
                f"Unsupported DICOM PhotometricInterpretation '{photometric}' in '{filename}'.",
                details={"filename": filename, "photometric_interpretation": photometric},
            )

        frame_array, detected_frames = self._extract_first_frame(
            pixel_array=pixel_array,
            samples_per_pixel=samples_per_pixel,
            num_frames_attr=num_frames_attr,
            filename=filename,
        )

        # Convert YBR color spaces to RGB if applicable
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

            # Always apply Modality LUT (RescaleSlope / RescaleIntercept) if present
            has_slope = hasattr(ds, "RescaleSlope")
            has_intercept = hasattr(ds, "RescaleIntercept")
            if has_slope or has_intercept:
                slope = float(getattr(ds, "RescaleSlope", 1.0))
                intercept = float(getattr(ds, "RescaleIntercept", 0.0))
                float_arr = float_arr * slope + intercept
                rescale_applied = True

            # Optional VOI LUT Windowing
            window_center, window_width = self._extract_window(ds)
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

            # Invert MONOCHROME1 so bright/dark polarity matches MONOCHROME2 radiology standard
            if photometric == "MONOCHROME1":
                arr_min = float_arr.min()
                arr_max = float_arr.max()
                float_arr = (arr_max - float_arr) + arr_min
                monochrome1_inverted = True

            uint8_arr = self._normalize_to_uint8(float_arr)
            pil_image = Image.fromarray(uint8_arr, mode="L")

        elif frame_array.ndim == 3 and frame_array.shape[-1] in (3, 4):
            uint8_arr = (
                frame_array
                if frame_array.dtype == np.uint8
                else self._normalize_to_uint8(frame_array.astype(np.float64))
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

    @staticmethod
    def _extract_first_frame(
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

    @staticmethod
    def _extract_window(ds: object) -> tuple[float | None, float | None]:
        """Extract first scalar WindowCenter and WindowWidth if both are present."""
        wc = getattr(ds, "WindowCenter", None)
        ww = getattr(ds, "WindowWidth", None)
        if wc is None or ww is None:
            return None, None

        wc_val = float(wc[0]) if hasattr(wc, "__iter__") and not isinstance(wc, str) else float(wc)
        ww_val = float(ww[0]) if hasattr(ww, "__iter__") and not isinstance(ww, str) else float(ww)
        return wc_val, ww_val

    @staticmethod
    def _normalize_to_uint8(arr: np.ndarray) -> np.ndarray:
        """Scale an array linearly into [0, 255] uint8."""
        arr_min = float(arr.min())
        arr_max = float(arr.max())
        if arr_max > arr_min:
            scaled = (arr - arr_min) / (arr_max - arr_min) * 255.0
            return np.clip(scaled, 0.0, 255.0).astype(np.uint8)
        return np.zeros(arr.shape, dtype=np.uint8)

    def _validate_dimensions(self, width: int, height: int, filename: str) -> None:
        min_dim = self._settings.min_image_dimension
        if width < min_dim or height < min_dim:
            raise ImageProcessingError(
                f"Image dimensions {width}x{height} are below minimum allowed ({min_dim}px).",
                details={"filename": filename, "width": width, "height": height},
            )

    @staticmethod
    def _ensure_rgb(image: Image.Image) -> Image.Image:
        """Convert PIL Image cleanly into 3-channel RGB."""
        if image.mode == "RGB":
            return image
        if image.mode == "P":
            image = image.convert("RGBA")
        if image.mode in ("RGBA", "LA"):
            rgba = image.convert("RGBA")
            background = Image.new("RGB", rgba.size, (255, 255, 255))
            background.paste(rgba, mask=rgba.split()[3])
            return background
        return image.convert("RGB")

    def _resize_if_needed(self, image: Image.Image) -> Image.Image:
        """Resize preserving aspect ratio only if longest side exceeds max_image_dimension."""
        max_dim = self._settings.max_image_dimension
        width, height = image.size
        longest = max(width, height)
        if longest <= max_dim:
            return image

        scale = max_dim / longest
        new_size = (max(1, int(round(width * scale))), max(1, int(round(height * scale))))
        return image.resize(new_size, resample=Image.Resampling.LANCZOS)
