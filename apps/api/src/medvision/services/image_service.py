"""Backward-compatibility re-exports for `medvision.services.imaging`."""

from __future__ import annotations

from medvision.services.imaging.dicom_decoder import decode_dicom
from medvision.services.imaging.image_service import ImageService, ProcessedImage

__all__ = ["ImageService", "ProcessedImage", "decode_dicom"]
