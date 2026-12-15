"""Unit tests for modular DICOM decoder and compatibility image_service shim."""

from __future__ import annotations

from io import BytesIO

import numpy as np
import pytest
from pydicom.dataset import FileDataset, FileMetaDataset
from pydicom.pixels import convert_color_space
from pydicom.uid import ExplicitVRLittleEndian, SecondaryCaptureImageStorage, generate_uid

from medvision.core.exceptions import ImageProcessingError
from medvision.services.image_service import ImageService as CompatImageService
from medvision.services.image_service import ProcessedImage as CompatProcessedImage
from medvision.services.image_service import decode_dicom as compat_decode_dicom
from medvision.services.imaging import ImageService, ProcessedImage, decode_dicom
from medvision.services.imaging.dicom_decoder import extract_first_frame, normalize_to_uint8
from tests.conftest import make_synthetic_dicom_bytes


def _make_raw_ybr_dicom(photometric: str, raw_bytes: bytes, *, num_frames: int = 1) -> bytes:
    file_meta = FileMetaDataset()
    file_meta.MediaStorageSOPClassUID = SecondaryCaptureImageStorage
    file_meta.MediaStorageSOPInstanceUID = generate_uid()
    file_meta.ImplementationClassUID = generate_uid()
    file_meta.TransferSyntaxUID = ExplicitVRLittleEndian

    ds = FileDataset("ybr.dcm", {}, file_meta=file_meta, preamble=b"\x00" * 128)
    ds.SOPClassUID = file_meta.MediaStorageSOPClassUID
    ds.SOPInstanceUID = file_meta.MediaStorageSOPInstanceUID
    ds.Modality = "US"
    ds.PhotometricInterpretation = photometric
    ds.SamplesPerPixel = 3
    ds.PlanarConfiguration = 0
    ds.Rows = 16
    ds.Columns = 16
    ds.BitsAllocated = 8
    ds.BitsStored = 8
    ds.HighBit = 7
    ds.PixelRepresentation = 0
    if num_frames > 1:
        ds.NumberOfFrames = str(num_frames)
    ds.PixelData = raw_bytes

    buf = BytesIO()
    ds.save_as(buf, enforce_file_format=True)
    return buf.getvalue()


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


def test_dicom_ybr_full_and_422_single_conversion_matches_golden_rgb() -> None:
    ybr_pixel = np.array([76, 85, 255], dtype=np.uint8)
    expected_rgb = convert_color_space(ybr_pixel.reshape(1, 1, 3), "YBR_FULL", "RGB")[0, 0]

    ybr_full = np.tile(ybr_pixel, (16, 16, 1))
    img_full, meta_full = decode_dicom(
        _make_raw_ybr_dicom("YBR_FULL", ybr_full.tobytes()),
        "ybr_full.dcm",
    )
    assert img_full.mode == "RGB"
    assert meta_full["photometric_interpretation"] == "RGB"
    np.testing.assert_allclose(np.asarray(img_full)[0, 0], expected_rgb, atol=1)

    # 4:2:2 packed pairs: [Y1, Y2, Cb, Cr]
    pair = np.array([76, 76, 85, 255], dtype=np.uint8)
    ybr_422_bytes = np.tile(pair, 16 * 8).tobytes()
    img_422, meta_422 = decode_dicom(
        _make_raw_ybr_dicom("YBR_FULL_422", ybr_422_bytes),
        "ybr_422.dcm",
    )
    assert img_422.mode == "RGB"
    assert meta_422["photometric_interpretation"] == "RGB"
    np.testing.assert_allclose(np.asarray(img_422)[0, 0], expected_rgb, atol=1)

    # Unsupported uncompressed YBR_ICT/YBR_RCT conversions must fail explicitly, not swallow errors.
    for photo in ("YBR_ICT", "YBR_RCT"):
        with pytest.raises(ImageProcessingError, match=photo):
            decode_dicom(_make_raw_ybr_dicom(photo, ybr_full.tobytes()), f"{photo.lower()}.dcm")


def test_dicom_multiframe_ybr_selects_first_frame_and_converts_once() -> None:
    frame0 = np.full((16, 16, 3), [76, 85, 255], dtype=np.uint8)
    frame1 = np.full((16, 16, 3), [29, 255, 107], dtype=np.uint8)
    expected_rgb = convert_color_space(frame0, "YBR_FULL", "RGB")[0, 0]

    stacked = np.stack([frame0, frame1], axis=0)
    img, meta = decode_dicom(
        _make_raw_ybr_dicom("YBR_FULL", stacked.tobytes(), num_frames=2),
        "ybr_mf.dcm",
    )
    assert meta["num_frames"] == 2
    assert meta["photometric_interpretation"] == "RGB"
    np.testing.assert_allclose(np.asarray(img)[0, 0], expected_rgb, atol=1)


def test_dicom_rescale_window_and_monochrome1_golden_pixels() -> None:
    # Values [0, 500, 1000, 2000] with slope=1, intercept=-1024 -> [-1024, -524, -24, 976]
    # Window center=-400, width=1000 -> clip to [-900, 100] -> scale to [0, 255]
    row = np.array([[0, 500, 1000, 2000]], dtype=np.uint16)
    arr = np.repeat(np.repeat(row, 16, axis=0), 4, axis=1)

    dcm_m2 = make_synthetic_dicom_bytes(
        arr,
        photometric="MONOCHROME2",
        rescale_slope=1.0,
        rescale_intercept=-1024.0,
        window_center=-400.0,
        window_width=1000.0,
    )
    img_m2, _ = decode_dicom(dcm_m2, "golden_m2.dcm")
    out_m2 = np.asarray(img_m2)
    expected_m2 = np.array(
        [
            0,
            int((-524.0 - (-900.0)) / 1000.0 * 255.0),
            int((-24.0 - (-900.0)) / 1000.0 * 255.0),
            255,
        ],
        dtype=np.uint8,
    )
    np.testing.assert_array_equal(out_m2[0, [0, 4, 8, 12]], expected_m2)

    dcm_m1 = make_synthetic_dicom_bytes(
        arr,
        photometric="MONOCHROME1",
        rescale_slope=1.0,
        rescale_intercept=-1024.0,
        window_center=-400.0,
        window_width=1000.0,
    )
    img_m1, meta_m1 = decode_dicom(dcm_m1, "golden_m1.dcm")
    assert meta_m1["monochrome1_inverted"] is True
    out_m1 = np.asarray(img_m1)
    expected_m1 = np.array(
        [
            255,
            int((100.0 - (-524.0)) / 1000.0 * 255.0),
            int((100.0 - (-24.0)) / 1000.0 * 255.0),
            0,
        ],
        dtype=np.uint8,
    )
    np.testing.assert_array_equal(out_m1[0, [0, 4, 8, 12]], expected_m1)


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
