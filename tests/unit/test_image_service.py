"""Unit tests for JPEG, PNG, and DICOM image validation & decoding."""

from __future__ import annotations

import numpy as np
import pytest

from medvision.core.exceptions import (
    ImageProcessingError,
    PayloadTooLargeError,
    UnsupportedMediaTypeError,
)
from medvision.services.image_service import ImageService
from tests.conftest import (
    make_compressed_unsupported_dicom_bytes,
    make_jpeg_bytes,
    make_png_bytes,
    make_synthetic_dicom_bytes,
)


def test_png_rgb_and_rgba_and_palette_conversion(tmp_settings) -> None:
    svc = ImageService(tmp_settings)

    for mode in ("RGB", "RGBA", "P", "L"):
        res = svc.process_bytes(make_png_bytes(32, 24, mode=mode), f"sample_{mode}.png")
        assert res.image.mode == "RGB"
        assert res.image.size == (32, 24)
        assert res.metadata.format == "PNG"


def test_jpeg_and_aspect_ratio_resize(tmp_settings) -> None:
    svc = ImageService(tmp_settings)
    # max_image_dimension in tmp_settings is 256
    res = svc.process_bytes(make_jpeg_bytes(512, 256), "wide.jpg")
    assert res.image.mode == "RGB"
    assert res.metadata.original_width == 512
    assert res.metadata.original_height == 256
    assert res.image.size == (256, 128)


def test_reject_unsupported_extension_empty_corrupt_and_mismatch(tmp_settings) -> None:
    svc = ImageService(tmp_settings)

    with pytest.raises(UnsupportedMediaTypeError):
        svc.process_bytes(b"hello", "notes.txt")

    with pytest.raises(ImageProcessingError):
        svc.process_bytes(b"", "empty.png")

    with pytest.raises(ImageProcessingError):
        svc.process_bytes(b"not-a-valid-png-payload", "broken.png")

    # PNG bytes disguised with .jpg extension must fail validation
    with pytest.raises(ImageProcessingError):
        svc.process_bytes(make_png_bytes(), "disguised.jpg")


def test_reject_below_min_dimensions_and_oversized_payload(tmp_settings) -> None:
    svc = ImageService(tmp_settings)

    with pytest.raises(ImageProcessingError):
        svc.process_bytes(make_png_bytes(width=4, height=4), "tiny.png")

    oversized = b"0" * (tmp_settings.max_image_size_bytes + 1)
    with pytest.raises(PayloadTooLargeError):
        svc.process_bytes(oversized, "huge.png")


def test_dicom_monochrome1_inversion_versus_monochrome2(tmp_settings) -> None:
    svc = ImageService(tmp_settings)
    # Left half low (100), right half high (900)
    arr = np.zeros((20, 20), dtype=np.uint16)
    arr[:, :10] = 100
    arr[:, 10:] = 900

    mono2 = make_synthetic_dicom_bytes(arr, photometric="MONOCHROME2")
    mono1 = make_synthetic_dicom_bytes(arr, photometric="MONOCHROME1")

    res2 = svc.process_bytes(mono2, "m2.dcm")
    res1 = svc.process_bytes(mono1, "m1.dcm")

    arr2 = np.asarray(res2.image)
    arr1 = np.asarray(res1.image)

    assert res2.metadata.monochrome1_inverted is False
    assert res1.metadata.monochrome1_inverted is True
    # In MONOCHROME2 left is dark (< right); in MONOCHROME1 inverted left becomes bright (> right)
    assert arr2[:, :10].mean() < arr2[:, 10:].mean()
    assert arr1[:, :10].mean() > arr1[:, 10:].mean()


def test_dicom_rgb_preserves_full_dimensions_and_channels(tmp_settings) -> None:
    svc = ImageService(tmp_settings)
    arr = np.zeros((24, 36, 3), dtype=np.uint8)
    arr[:, :, 0] = 220  # Red channel dominant
    arr[:, :, 1] = 20
    arr[:, :, 2] = 10

    dcm_bytes = make_synthetic_dicom_bytes(
        arr,
        photometric="RGB",
        samples_per_pixel=3,
        modality="US",
    )
    res = svc.process_bytes(dcm_bytes, "color_us.dcm")
    assert res.image.size == (36, 24)
    assert res.metadata.samples_per_pixel == 3
    assert res.metadata.num_frames == 1
    out = np.asarray(res.image)
    assert out.shape == (24, 36, 3)
    assert out[:, :, 0].mean() > 200
    assert out[:, :, 1].mean() < 30


def test_dicom_multiframe_grayscale_and_color(tmp_settings) -> None:
    svc = ImageService(tmp_settings)

    gray_frames = np.zeros((3, 20, 30), dtype=np.uint8)
    gray_frames[0] = 180
    gray_frames[1] = 20
    gray_frames[2] = 250
    res_gray = svc.process_bytes(
        make_synthetic_dicom_bytes(gray_frames, num_frames=3),
        "cine_gray.dcm",
    )
    assert res_gray.image.size == (30, 20)
    assert res_gray.metadata.num_frames == 3

    color_frames = np.zeros((2, 16, 22, 3), dtype=np.uint8)
    color_frames[0, :, :, 2] = 210
    res_color = svc.process_bytes(
        make_synthetic_dicom_bytes(
            color_frames,
            photometric="RGB",
            samples_per_pixel=3,
            num_frames=2,
        ),
        "cine_color.dcm",
    )
    assert res_color.image.size == (22, 16)
    assert res_color.metadata.num_frames == 2
    assert np.asarray(res_color.image)[:, :, 2].mean() > 200


def test_dicom_rescale_applied_without_window_and_with_window(tmp_settings) -> None:
    svc = ImageService(tmp_settings)
    arr = np.array([[0, 500], [1000, 2000]], dtype=np.uint16)
    # Upscale spatial size to >= 10x10
    arr_big = np.repeat(np.repeat(arr, 10, axis=0), 10, axis=1)

    no_win = make_synthetic_dicom_bytes(
        arr_big,
        modality="CT",
        rescale_slope=1.0,
        rescale_intercept=-1024.0,
    )
    res_no_win = svc.process_bytes(no_win, "ct_no_win.dcm")
    assert res_no_win.metadata.rescale_applied is True
    assert res_no_win.metadata.window_center is None

    with_win = make_synthetic_dicom_bytes(
        arr_big,
        modality="CT",
        rescale_slope=1.0,
        rescale_intercept=-1024.0,
        window_center=[-400.0, 40.0],
        window_width=[1500.0, 400.0],
    )
    res_with_win = svc.process_bytes(with_win, "ct_win.dcm")
    assert res_with_win.metadata.rescale_applied is True
    assert res_with_win.metadata.window_center == -400.0
    assert res_with_win.metadata.window_width == 1500.0


def test_dicom_corrupt_or_missing_pixel_data(tmp_settings) -> None:
    svc = ImageService(tmp_settings)

    with pytest.raises(ImageProcessingError):
        svc.process_bytes(b"NOT_A_DICOM_STREAM", "corrupt.dcm")

    no_pixels = make_synthetic_dicom_bytes(
        np.zeros((16, 16), dtype=np.uint8),
        include_pixel_data=False,
    )
    with pytest.raises(ImageProcessingError):
        svc.process_bytes(no_pixels, "nopixels.dcm")


def test_dicom_signed_int16_constant_array_and_invalid_window(tmp_settings) -> None:
    svc = ImageService(tmp_settings)

    signed_arr = np.full((16, 16), -500, dtype=np.int16)
    signed_arr[:, 8:] = 500
    signed_dcm = make_synthetic_dicom_bytes(
        signed_arr,
        modality="CT",
        pixel_representation=1,
        window_center=0.0,
        window_width=-100.0,  # Invalid non-positive width must be ignored safely
    )
    res_signed = svc.process_bytes(signed_dcm, "signed_ct.dcm")
    assert res_signed.metadata.window_width is None
    out = np.asarray(res_signed.image)
    assert out[:, :8].mean() < out[:, 8:].mean()

    constant_dcm = make_synthetic_dicom_bytes(np.full((16, 16), 255, dtype=np.uint16))
    res_const = svc.process_bytes(constant_dcm, "constant.dcm")
    assert np.asarray(res_const.image).shape == (16, 16, 3)


def test_dicom_unsupported_photometric_and_compressed_transfer_syntax(tmp_settings) -> None:
    svc = ImageService(tmp_settings)

    palette_dcm = make_synthetic_dicom_bytes(
        np.zeros((16, 16), dtype=np.uint8),
        photometric="PALETTE COLOR",
    )
    with pytest.raises(ImageProcessingError, match="PhotometricInterpretation"):
        svc.process_bytes(palette_dcm, "palette.dcm")

    compressed_dcm = make_compressed_unsupported_dicom_bytes()
    with pytest.raises(ImageProcessingError):
        svc.process_bytes(compressed_dcm, "jpeg2000.dcm")
