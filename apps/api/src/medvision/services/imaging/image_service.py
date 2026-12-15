"""Medical image validation, standard format decoding, RGB conversion, and resizing."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from medvision.core.config import MedVisionSettings
from medvision.core.exceptions import (
    ImageProcessingError,
    PayloadTooLargeError,
    UnsupportedMediaTypeError,
)
from medvision.core.logging import get_logger
from medvision.schemas.analysis import ImageMetadata
from medvision.services.imaging.dicom_decoder import decode_dicom

logger = get_logger(__name__)


@dataclass(frozen=True)
class ProcessedImage:
    """Result of decoding and preprocessing a medical image."""

    image: Image.Image
    metadata: ImageMetadata


class ImageService:
    """Handles JPEG, PNG, and DICOM validation, decoding, and preprocessing."""

    def __init__(self, settings: MedVisionSettings) -> None:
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
            raw_image, metadata_kwargs = decode_dicom(
                data,
                safe_name,
                max_pixels=self._settings.max_image_pixels,
                max_decoded_bytes=self._settings.max_decoded_image_bytes,
            )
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
            "Processed image: format=%s orig=%dx%d final=%dx%d",
            metadata.format,
            orig_w,
            orig_h,
            final_w,
            final_h,
        )
        return ProcessedImage(image=prepared_image, metadata=metadata)

    def _decode_standard(self, data: bytes, filename: str, ext: str) -> tuple[Image.Image, dict]:
        """Validate header budgets and decode a JPEG or PNG image from memory."""
        try:
            with Image.open(BytesIO(data)) as opened:
                detected_format = (opened.format or "").upper()
                expected_formats = {".jpg": {"JPEG"}, ".jpeg": {"JPEG"}, ".png": {"PNG"}}
                if detected_format not in expected_formats.get(ext, set()):
                    raise ImageProcessingError(
                        f"File content format '{detected_format or 'unknown'}' does not match "
                        f"extension '{ext}'.",
                        details={"detected_format": detected_format},
                    )
                width, height = opened.size
                total_pixels = width * height
                if total_pixels > self._settings.max_image_pixels:
                    raise PayloadTooLargeError(
                        f"Image pixel count ({total_pixels}) exceeds limit "
                        f"({self._settings.max_image_pixels}).",
                        details={
                            "width": width,
                            "height": height,
                            "max_pixels": self._settings.max_image_pixels,
                        },
                    )
                estimated_channels = max(1, len(opened.getbands()))
                sample_bits = opened.info.get("bits", 16 if opened.mode.startswith("I;16") else 8)
                sample_bytes = max(1, (int(sample_bits) + 7) // 8)
                decoded_bytes = total_pixels * estimated_channels * sample_bytes
                if decoded_bytes > self._settings.max_decoded_image_bytes:
                    raise PayloadTooLargeError(
                        f"Estimated decoded image size ({decoded_bytes} bytes) exceeds limit "
                        f"({self._settings.max_decoded_image_bytes} bytes).",
                        details={"max_decoded_bytes": self._settings.max_decoded_image_bytes},
                    )
                opened.load()
                image = opened.copy()
        except (ImageProcessingError, PayloadTooLargeError):
            raise
        except Image.DecompressionBombError as exc:
            raise PayloadTooLargeError(
                "Uploaded image exceeds safe decompression pixel limits.",
                details={"max_pixels": self._settings.max_image_pixels},
            ) from exc
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise ImageProcessingError(
                "Corrupt or unreadable image upload.",
                details={"extension": ext},
            ) from exc

        return image, {
            "format": detected_format,
            "samples_per_pixel": len(image.getbands()),
            "num_frames": 1,
        }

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
