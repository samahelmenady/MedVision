"""Shared pytest fixtures and synthetic (non-patient) image generators."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

import numpy as np
import pytest
from PIL import Image
from pydicom.dataset import FileDataset, FileMetaDataset
from pydicom.encaps import encapsulate
from pydicom.uid import (
    ExplicitVRLittleEndian,
    JPEG2000Lossless,
    SecondaryCaptureImageStorage,
    generate_uid,
)

from medvision.core.config import MedVisionSettings


@pytest.fixture()
def tmp_settings(tmp_path: Path) -> MedVisionSettings:
    """Isolated settings writing reports to pytest tmp_path."""
    return MedVisionSettings(
        _env_file=None,
        inference_backend="mock",
        report_dir=tmp_path / "reports",
        max_image_size_mb=1.0,
        max_image_dimension=256,
        min_image_dimension=10,
        log_level="WARNING",
    )


def make_png_bytes(width: int = 32, height: int = 24, mode: str = "RGB") -> bytes:
    """Generate a synthetic PNG image in memory."""
    if mode == "RGBA":
        img = Image.new("RGBA", (width, height), (20, 40, 60, 128))
    elif mode == "P":
        base = Image.new("RGB", (width, height), (120, 180, 220))
        img = base.convert("P")
    elif mode == "L":
        img = Image.new("L", (width, height), 140)
    else:
        arr = np.zeros((height, width, 3), dtype=np.uint8)
        arr[:, : width // 2] = [30, 60, 90]
        arr[:, width // 2 :] = [200, 150, 100]
        img = Image.fromarray(arr, mode="RGB")

    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def make_jpeg_bytes(width: int = 40, height: int = 30) -> bytes:
    """Generate a synthetic JPEG image in memory."""
    arr = np.linspace(0, 255, width * height, dtype=np.uint8).reshape(height, width)
    img = Image.fromarray(arr, mode="L").convert("RGB")
    buf = BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def make_synthetic_dicom_bytes(
    pixel_array: np.ndarray,
    *,
    photometric: str = "MONOCHROME2",
    samples_per_pixel: int = 1,
    modality: str = "CR",
    rescale_slope: float | None = None,
    rescale_intercept: float | None = None,
    window_center: float | list[float] | None = None,
    window_width: float | list[float] | None = None,
    num_frames: int | None = None,
    include_pixel_data: bool = True,
    transfer_syntax_uid=ExplicitVRLittleEndian,
    pixel_representation: int | None = None,
) -> bytes:
    """Build a minimal valid synthetic DICOM file in memory (no real patient data)."""
    file_meta = FileMetaDataset()
    file_meta.MediaStorageSOPClassUID = SecondaryCaptureImageStorage
    file_meta.MediaStorageSOPInstanceUID = generate_uid()
    file_meta.ImplementationClassUID = generate_uid()
    file_meta.TransferSyntaxUID = transfer_syntax_uid

    ds = FileDataset("synthetic.dcm", {}, file_meta=file_meta, preamble=b"\x00" * 128)
    ds.SOPClassUID = file_meta.MediaStorageSOPClassUID
    ds.SOPInstanceUID = file_meta.MediaStorageSOPInstanceUID
    ds.Modality = modality
    ds.PhotometricInterpretation = photometric
    ds.SamplesPerPixel = samples_per_pixel

    if samples_per_pixel == 3:
        ds.PlanarConfiguration = 0

    if pixel_array.ndim == 2:
        rows, cols = pixel_array.shape
    elif pixel_array.ndim == 3 and samples_per_pixel == 3:
        rows, cols, _ = pixel_array.shape
    elif pixel_array.ndim == 3:
        frames, rows, cols = pixel_array.shape
        ds.NumberOfFrames = str(num_frames or frames)
    elif pixel_array.ndim == 4:
        frames, rows, cols, _ = pixel_array.shape
        ds.NumberOfFrames = str(num_frames or frames)
    else:
        raise ValueError("Unexpected synthetic pixel_array shape")

    ds.Rows = rows
    ds.Columns = cols
    if pixel_array.dtype in (np.uint16, np.int16):
        ds.BitsAllocated = 16
    else:
        ds.BitsAllocated = 8
    ds.BitsStored = ds.BitsAllocated
    ds.HighBit = ds.BitsAllocated - 1
    if pixel_representation is not None:
        ds.PixelRepresentation = pixel_representation
    else:
        ds.PixelRepresentation = 1 if pixel_array.dtype == np.int16 else 0

    if rescale_slope is not None:
        ds.RescaleSlope = rescale_slope
    if rescale_intercept is not None:
        ds.RescaleIntercept = rescale_intercept
    if window_center is not None:
        ds.WindowCenter = window_center
    if window_width is not None:
        ds.WindowWidth = window_width

    if include_pixel_data:
        ds.PixelData = pixel_array.tobytes()

    buf = BytesIO()
    ds.save_as(buf, enforce_file_format=True)
    return buf.getvalue()


def make_compressed_unsupported_dicom_bytes() -> bytes:
    """Create a synthetic compressed DICOM (JPEG2000) without installed codec."""
    file_meta = FileMetaDataset()
    file_meta.MediaStorageSOPClassUID = SecondaryCaptureImageStorage
    file_meta.MediaStorageSOPInstanceUID = generate_uid()
    file_meta.ImplementationClassUID = generate_uid()
    file_meta.TransferSyntaxUID = JPEG2000Lossless

    ds = FileDataset("compressed.dcm", {}, file_meta=file_meta, preamble=b"\x00" * 128)
    ds.SOPClassUID = file_meta.MediaStorageSOPClassUID
    ds.SOPInstanceUID = file_meta.MediaStorageSOPInstanceUID
    ds.Modality = "CR"
    ds.PhotometricInterpretation = "MONOCHROME2"
    ds.SamplesPerPixel = 1
    ds.Rows = 16
    ds.Columns = 16
    ds.BitsAllocated = 8
    ds.BitsStored = 8
    ds.HighBit = 7
    ds.PixelRepresentation = 0
    # Encapsulated pixel data placeholder bytes
    ds.PixelData = encapsulate([b"\xff\x4f\xff\x51\x00\x00"])

    buf = BytesIO()
    ds.save_as(buf, enforce_file_format=True)
    return buf.getvalue()
