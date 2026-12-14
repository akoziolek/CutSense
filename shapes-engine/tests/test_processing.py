import cv2
import numpy as np
import pytest

from utils.aruco_calibration import (
    ArucoCalibrationResult,
    finalize_calibrated_result,
    is_contour_inside_masked_polygons,
)
from utils.prepare_pixels import (
    _decode_and_validate_image,
    _resize_image_for_analysis,
)
from utils.process_contours import (
    _clean_mask_morphology,
    _extract_largest_contour,
    _is_simple_polygon,
    _normalize_points_to_pct,
    _simplify_contour,
)
from segmentation.boundary_detection_fabric import _segment_fabric_grabcut


def test_decode_rejects_plain_text():
    with pytest.raises(ValueError, match="Can't read from file"):
        _decode_and_validate_image(b"not an image")


def test_resize_preserves_small_image_and_limits_large_image():
    small = np.zeros((40, 60, 3), dtype=np.uint8)
    assert _resize_image_for_analysis(small).shape == (40, 60, 3)

    large = np.zeros((1000, 2000, 3), dtype=np.uint8)
    resized = _resize_image_for_analysis(large)
    assert resized.shape == (256, 512, 3)


def test_mask_contour_is_simplified_and_normalized():
    contour = np.array(
        [[[0, 0]], [[0, 99]], [[99, 99]], [[99, 0]]],
        dtype=np.int32,
    )
    points = _simplify_contour(contour, frame_size=(100, 100), max_points=20)
    normalized = _normalize_points_to_pct(points, width=100, height=100)

    assert len(normalized) == 4
    assert all(set(point) == {"pctX", "pctY"} for point in normalized)
    assert all(0 <= point["pctX"] <= 100 for point in normalized)
    assert all(0 <= point["pctY"] <= 100 for point in normalized)


def test_normalize_uses_safe_dimensions_and_rounding():
    points = np.array([[0, 0], [1, 1], [99, 99]], dtype=np.int32)
    result = _normalize_points_to_pct(points, width=1, height=1)
    assert result == [
        {"pctX": 0.0, "pctY": 0.0},
        {"pctX": 100.0, "pctY": 100.0},
        {"pctX": 100.0, "pctY": 100.0},
    ]


@pytest.mark.parametrize(
    "points",
    [
        np.array([[10, 10]], dtype=np.float32),
        np.array([[10, 10], [11, 11]], dtype=np.float32),
        np.array([[10, 10], [10, 10], [10, 10]], dtype=np.float32),
    ],
)
def test_simplify_rejects_degenerate_contours(points):
    with pytest.raises(ValueError):
        _simplify_contour(points.astype(np.int32), frame_size=(100, 100))


def test_simple_polygon_rejects_noise_and_self_intersection():
    noise = np.array([[10, 10], [11, 10], [10, 11]], dtype=np.float32)
    bowtie = np.array([[0, 0], [20, 20], [0, 20], [20, 0]], dtype=np.float32)
    square = np.array([[0, 0], [20, 0], [20, 20], [0, 20]], dtype=np.float32)

    assert _is_simple_polygon(noise) is False
    assert _is_simple_polygon(bowtie) is False
    assert _is_simple_polygon(square) is True


def test_grayscale_and_rgba_images_decode_to_three_channels(grayscale_image_bytes, rgba_image_bytes):
    grayscale = _decode_and_validate_image(grayscale_image_bytes)
    rgba = _decode_and_validate_image(rgba_image_bytes)

    assert grayscale.shape == (100, 100, 3)
    assert rgba.shape == (100, 100, 3)


def test_tiny_and_extreme_aspect_images_are_decoded():
    tiny = np.zeros((1, 1, 3), dtype=np.uint8)
    extreme = np.zeros((1, 2000, 3), dtype=np.uint8)

    assert _resize_image_for_analysis(tiny).shape == (1, 1, 3)
    assert _resize_image_for_analysis(extreme).shape == (1, 512, 3)


def test_grabcut_guard_returns_empty_mask_for_tiny_or_extreme_images():
    tiny_mask = _segment_fabric_grabcut(np.zeros((1, 1, 3), dtype=np.uint8))
    extreme_mask = _segment_fabric_grabcut(np.zeros((1, 2000, 3), dtype=np.uint8))

    assert tiny_mask.shape == (1, 1)
    assert int(tiny_mask.max()) == 0
    assert extreme_mask.shape == (1, 2000)
    assert int(extreme_mask.max()) == 0


def test_morphology_filters_noise_and_keeps_mask_shape():
    mask = np.zeros((40, 40), dtype=np.uint8)
    cv2.rectangle(mask, (10, 10), (29, 29), 255, -1)
    mask[5, 5] = 255

    cleaned = _clean_mask_morphology(mask, kernel_size=5)
    assert cleaned.dtype == np.uint8
    assert int(cleaned.max()) == 255
    assert cleaned[20, 20] == 255


def test_extract_largest_contour_raises_for_empty_mask():
    with pytest.raises(ValueError, match="Failed to determine fabric outline"):
        _extract_largest_contour(np.zeros((20, 20), dtype=np.uint8))


def test_simplify_contour_rejects_too_few_points():
    contour = np.array([[[10, 10]], [[11, 10]], [[10, 10]]], dtype=np.int32)
    with pytest.raises(ValueError):
        _simplify_contour(contour, frame_size=(20, 20))


def test_empty_detections_produce_empty_shapes():
    calibration = ArucoCalibrationResult(
        detected=False,
        rectified_image=np.zeros((30, 40, 3), dtype=np.uint8),
        detection_image=np.zeros((30, 40, 3), dtype=np.uint8),
        px_per_mm=None,
        masked_polygons=[],
        rectified_image_base64=None,
    )
    result = finalize_calibrated_result(calibration, [])

    assert result["shapes"] == []
    assert result["imageWidth"] == 40
    assert result["imageHeight"] == 30
    assert result["arucoDetected"] is False


def test_masked_polygon_filter_rejects_empty_contour():
    assert is_contour_inside_masked_polygons(np.empty((0, 2)), []) is False
