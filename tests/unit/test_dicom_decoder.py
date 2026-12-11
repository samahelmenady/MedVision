"""Unit tests for modular DICOM decoder and compatibility image_service shim."""

from __future__ import annotations

import numpy as np

from medvision.services.image_service import ImageService as CompatImageService
from medvision.services.image_service import ProcessedImage as CompatProcessedImage
from medvision.services.image_service import decode_dicom as compat_decode_dicom
from medvision.services.imaging import ImageService, ProcessedImage, decode_dicom
from medvision.services.imaging.dicom_decoder import extract_first_frame, normalize_to_uint8
from tests.conftest import make_synthetic_dicom_bytes


def test_dicom_decoder_handles_monochrome1_and_rescale_directly() -> None:
    arr = np.array([[0, 10], [20, 30]], dtype=np.uint16)
    arr = np.pad(arr, ((0, 14), (0, 14)), mode="edge")
    dcm = make_synthetic_dicom_bytes(
        arr,
        photometric="MONOCHROME1",
        rescale_slope=2.0,
        rescale_intercept=-10.0,
        window_center=20.0,
        window_width=40.0,
    )
    img, meta = decode_dicom(dcm, "direct.dcm")
    assert img.mode == "L"
    assert meta["format"] == "DICOM"
    assert meta["rescale_applied"] is True
    assert meta["monochrome1_inverted"] is True
    assert meta["window_center"] == 20.0
    assert meta["window_width"] == 40.0


def test_extract_first_frame_and_normalize_helpers() -> None:
    gray_frames = np.zeros((3, 16, 16), dtype=np.uint8)
    frame, count = extract_first_frame(
        pixel_array=gray_frames,
        samples_per_pixel=1,
        num_frames_attr=3,
        filename="mf.dcm",
    )
    assert frame.shape == (16, 16)
    assert count == 3

    const_arr = np.full((8, 8), 42.0, dtype=np.float64)
    norm = normalize_to_uint8(const_arr)
    assert norm.dtype == np.uint8
    assert norm.max() == 0


def test_imaging_compatibility_shim_exports_same_objects() -> None:
    assert CompatImageService is ImageService
    assert CompatProcessedImage is ProcessedImage
    assert compat_decode_dicom is decode_dicom
