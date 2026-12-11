"""Backward-compatibility re-exports for `aethra.services.imaging`."""

from __future__ import annotations

from aethra.services.imaging.dicom_decoder import decode_dicom
from aethra.services.imaging.image_service import ImageService, ProcessedImage

__all__ = ["ImageService", "ProcessedImage", "decode_dicom"]
