import base64
import math
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

from shape_types import PointPCT, ShapeAnalysisResult
from utils.prepare_pixels import estimate_border_median_bgr

# A4 calibration sheet geometry (matches backend calibration PDF)
A4_WIDTH_MM = 210.0
A4_HEIGHT_MM = 297.0
BOARD_MARGIN_MM = 15.0
BOARD_MARKER_SIZE_MM = 40.0
MAX_RECTIFIED_DIM = 2048

# Physical corner coordinates (in mm, top-left origin of A4) for IDs 0..3
BOARD_CORNERS_MM: Dict[int, np.ndarray] = {
    0: np.array(
        [
            [BOARD_MARGIN_MM, BOARD_MARGIN_MM],
            [BOARD_MARGIN_MM + BOARD_MARKER_SIZE_MM, BOARD_MARGIN_MM],
            [BOARD_MARGIN_MM + BOARD_MARKER_SIZE_MM, BOARD_MARGIN_MM + BOARD_MARKER_SIZE_MM],
            [BOARD_MARGIN_MM, BOARD_MARGIN_MM + BOARD_MARKER_SIZE_MM],
        ],
        dtype=np.float32,
    ),
    1: np.array(
        [
            [A4_WIDTH_MM - BOARD_MARGIN_MM - BOARD_MARKER_SIZE_MM, BOARD_MARGIN_MM],
            [A4_WIDTH_MM - BOARD_MARGIN_MM, BOARD_MARGIN_MM],
            [A4_WIDTH_MM - BOARD_MARGIN_MM, BOARD_MARGIN_MM + BOARD_MARKER_SIZE_MM],
            [A4_WIDTH_MM - BOARD_MARGIN_MM - BOARD_MARKER_SIZE_MM, BOARD_MARGIN_MM + BOARD_MARKER_SIZE_MM],
        ],
        dtype=np.float32,
    ),
    2: np.array(
        [
            [
                A4_WIDTH_MM - BOARD_MARGIN_MM - BOARD_MARKER_SIZE_MM,
                A4_HEIGHT_MM - BOARD_MARGIN_MM - BOARD_MARKER_SIZE_MM,
            ],
            [A4_WIDTH_MM - BOARD_MARGIN_MM, A4_HEIGHT_MM - BOARD_MARGIN_MM - BOARD_MARKER_SIZE_MM],
            [A4_WIDTH_MM - BOARD_MARGIN_MM, A4_HEIGHT_MM - BOARD_MARGIN_MM],
            [
                A4_WIDTH_MM - BOARD_MARGIN_MM - BOARD_MARKER_SIZE_MM,
                A4_HEIGHT_MM - BOARD_MARGIN_MM,
            ],
        ],
        dtype=np.float32,
    ),
    3: np.array(
        [
            [BOARD_MARGIN_MM, A4_HEIGHT_MM - BOARD_MARGIN_MM - BOARD_MARKER_SIZE_MM],
            [
                BOARD_MARGIN_MM + BOARD_MARKER_SIZE_MM,
                A4_HEIGHT_MM - BOARD_MARGIN_MM - BOARD_MARKER_SIZE_MM,
            ],
            [BOARD_MARGIN_MM + BOARD_MARKER_SIZE_MM, A4_HEIGHT_MM - BOARD_MARGIN_MM],
            [BOARD_MARGIN_MM, A4_HEIGHT_MM - BOARD_MARGIN_MM],
        ],
        dtype=np.float32,
    ),
}


@dataclass
class ArucoCalibrationResult:
    detected: bool
    rectified_image: np.ndarray
    detection_image: np.ndarray
    px_per_mm: Optional[float]
    masked_polygons: List[np.ndarray]
    rectified_image_base64: Optional[str]
    valid_photo_polygon: Optional[np.ndarray] = None


def _uncalibrated_result(image: np.ndarray) -> ArucoCalibrationResult:
    return ArucoCalibrationResult(
        detected=False,
        rectified_image=image,
        detection_image=image,
        px_per_mm=None,
        masked_polygons=[],
        rectified_image_base64=None,
    )


def _detect_board_markers(image: np.ndarray) -> List[Tuple[int, np.ndarray]]:
    # aruco detector works on black-white contrast
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    detector = cv2.aruco.ArucoDetector(aruco_dict, cv2.aruco.DetectorParameters())
    corners, ids, _ = detector.detectMarkers(gray)
    if ids is None or len(corners) == 0:
        return []
    return [
        (int(marker_id), c.reshape(4, 2).astype(np.float32))
        for marker_id, c in zip(ids.flatten(), corners)
        if int(marker_id) in BOARD_CORNERS_MM
    ]


def _compute_board_homography(
    board_markers: List[Tuple[int, np.ndarray]],
    avg_side_px: float,
) -> Tuple[Optional[np.ndarray], float]:
    px_per_mm = avg_side_px / BOARD_MARKER_SIZE_MM
    src_pts = np.concatenate([c for _, c in board_markers], axis=0)
    dst_pts = np.concatenate(
        [BOARD_CORNERS_MM[mid] * px_per_mm for mid, _ in board_markers],
        axis=0,
    )

    # how to translate source (image) surface into flat surface
    homography, _ = cv2.findHomography(src_pts, dst_pts, method=cv2.RANSAC, ransacReprojThreshold=3.0)
    return homography, px_per_mm


def _align_homography_to_image_orientation(
    homography: np.ndarray,
    image_width: int,
) -> Tuple[np.ndarray, np.ndarray]:
    # Rotates the plane so the original image's top edge stays horizontal
    top_edge = np.array([[[0.0, 0.0]], [[float(image_width), 0.0]]], dtype=np.float32)
    warped_edge = cv2.perspectiveTransform(top_edge, homography).reshape(2, 2)
    dx = float(warped_edge[1, 0] - warped_edge[0, 0])
    dy = float(warped_edge[1, 1] - warped_edge[0, 1])
    angle = math.atan2(dy, dx)

    c = math.cos(-angle)
    s = math.sin(-angle)
    rot = np.array([[c, -s, 0.0], [s, c, 0.0], [0.0, 0.0, 1.0]], dtype=np.float64)
    return rot @ homography, rot


def _warp_rectified_image(
    image: np.ndarray,
    homography: np.ndarray,
    px_per_mm: float,
    bg_color: Tuple[int, int, int],
) -> Tuple[np.ndarray, float, np.ndarray, np.ndarray]:
    h, w = image.shape[:2]
    aligned_h, rot = _align_homography_to_image_orientation(homography, w)

    img_corners = np.array(
        [[[0.0, 0.0]], [[float(w), 0.0]], [[float(w), float(h)]], [[0.0, float(h)]]],
        dtype=np.float32,
    )
    # check where corners will be after homograph transformation (they might be < 0)
    warped_corners = cv2.perspectiveTransform(img_corners, aligned_h).reshape(-1, 2)
    min_x = float(np.min(warped_corners[:, 0]))
    min_y = float(np.min(warped_corners[:, 1]))
    raw_out_w = max(1.0, float(np.max(warped_corners[:, 0])) - min_x)
    raw_out_h = max(1.0, float(np.max(warped_corners[:, 1])) - min_y)

    # if image is big (from close) set scale to < 1
    scale = min(1.0, float(MAX_RECTIFIED_DIM) / max(raw_out_w, raw_out_h))
    out_w = max(1, int(round(raw_out_w * scale)))
    out_h = max(1, int(round(raw_out_h * scale)))

    shift_and_scale = np.array(
        [
            [scale, 0.0, -min_x * scale],
            [0.0, scale, -min_y * scale],
            [0.0, 0.0, 1.0],
        ],
        dtype=np.float64,
    )
    # first homography then shift and scale

    board_to_rectified = shift_and_scale @ rot
    final_h = shift_and_scale @ aligned_h

    # transform picture, fill blank spaces after transformation with bg_color
    rectified = cv2.warpPerspective(
        image,
        final_h,
        (out_w, out_h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=bg_color,
    )
    final_corners = cv2.perspectiveTransform(img_corners, final_h).reshape(-1, 2)
    valid_photo_poly = final_corners.astype(np.int32)
    return rectified, px_per_mm * scale, board_to_rectified, valid_photo_poly


def _mask_a4_sheet(
    rectified: np.ndarray,
    px_per_mm: float,
    board_to_rectified: np.ndarray,
    bg_color: Tuple[int, int, int],
) -> Tuple[np.ndarray, List[np.ndarray]]:
    """Masks the entire A4 sheet so paper is not detected as a shape."""
    detection_img = rectified.copy()
    # -2mm = safe detection margin
    sheet_mm = np.array(
        [
            [-2.0, -2.0],
            [A4_WIDTH_MM + 2.0, -2.0],
            [A4_WIDTH_MM + 2.0, A4_HEIGHT_MM + 2.0],
            [-2.0, A4_HEIGHT_MM + 2.0],
        ],
        dtype=np.float32,
    )
    sheet_pts = (sheet_mm * px_per_mm).reshape(-1, 1, 2)
    sheet_px = cv2.perspectiveTransform(sheet_pts, board_to_rectified).reshape(-1, 2)
    sheet_poly = sheet_px.astype(np.int32)
    cv2.fillPoly(detection_img, [sheet_poly], bg_color)
    return detection_img, [sheet_poly]


def _encode_jpeg_data_url(image: np.ndarray, quality: int = 92) -> Optional[str]:
    ok, encoded = cv2.imencode(".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        return None
    return f"data:image/jpeg;base64,{base64.b64encode(encoded.tobytes()).decode('ascii')}"


def calibrate_and_rectify_with_aruco(image: np.ndarray) -> ArucoCalibrationResult:
    board_markers = _detect_board_markers(image)
    # min 8 points are needed to properly read the size and scale
    if len(board_markers) < 2:
        return _uncalibrated_result(image)

    # check if paper is too far marker side < 10px
    avg_sides = [sum(float(np.linalg.norm(c[(i + 1) % 4] - c[i])) for i in range(4)) / 4.0 for _, c in board_markers]
    avg_side_px = float(np.mean(avg_sides))
    if avg_side_px < 10.0:
        return _uncalibrated_result(image)

    homography, px_per_mm = _compute_board_homography(board_markers, avg_side_px)
    if homography is None:
        return _uncalibrated_result(image)

    bg_color = estimate_border_median_bgr(image)
    rectified, final_px_per_mm, board_to_rectified, valid_photo_poly = _warp_rectified_image(
        image, homography, px_per_mm, bg_color
    )
    detection_img, masked_polygons = _mask_a4_sheet(rectified, px_per_mm, board_to_rectified, bg_color)

    return ArucoCalibrationResult(
        detected=True,
        rectified_image=rectified,
        detection_image=detection_img,
        px_per_mm=round(float(final_px_per_mm), 6),
        masked_polygons=masked_polygons,
        rectified_image_base64=_encode_jpeg_data_url(rectified),
        valid_photo_polygon=valid_photo_poly,
    )


def is_contour_inside_masked_polygons(contour_pts: np.ndarray, masked_polygons: List[np.ndarray]) -> bool:
    if not masked_polygons or len(contour_pts) == 0:
        return False
    cx = float(np.mean(contour_pts[:, 0]))
    cy = float(np.mean(contour_pts[:, 1]))
    for poly in masked_polygons:
        if cv2.pointPolygonTest(poly, (cx, cy), False) >= 0:
            return True
    return False


def is_contour_outside_valid_photo(contour_pts: np.ndarray, valid_photo_polygon: Optional[np.ndarray]) -> bool:
    if valid_photo_polygon is None or len(contour_pts) == 0:
        return False
    cx = float(np.mean(contour_pts[:, 0]))
    cy = float(np.mean(contour_pts[:, 1]))
    return cv2.pointPolygonTest(valid_photo_polygon, (cx, cy), False) < 0


def finalize_calibrated_result(
    calibration: ArucoCalibrationResult,
    shapes: List[List[PointPCT]],
    padding_ratio: float = 0.15,
    min_padding_px: int = 40,
) -> ShapeAnalysisResult:
    # crops the rectified image around detected shapes with editor padding
    img_h, img_w = calibration.rectified_image.shape[:2]
    all_pts = [pt for shape in shapes if len(shape) >= 3 for pt in shape]

    if not calibration.detected or not all_pts or img_w <= 0 or img_h <= 0:
        return {
            "imageWidth": img_w,
            "imageHeight": img_h,
            "shapes": shapes,
            "pxPerMm": calibration.px_per_mm,
            "arucoDetected": calibration.detected,
            "rectifiedImageBase64": calibration.rectified_image_base64,
        }

    xs = [(pt["pctX"] / 100.0) * img_w for pt in all_pts]
    ys = [(pt["pctY"] / 100.0) * img_h for pt in all_pts]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)

    box_w = max(1.0, max_x - min_x)
    box_h = max(1.0, max_y - min_y)
    pad = max(min_padding_px, int(round(max(box_w, box_h) * padding_ratio)))

    shape_x1 = max(0, int(math.floor(min_x)))
    shape_y1 = max(0, int(math.floor(min_y)))
    shape_x2 = min(img_w, int(math.ceil(max_x)))
    shape_y2 = min(img_h, int(math.ceil(max_y)))

    crop_x1 = max(0, shape_x1 - pad)
    crop_y1 = max(0, shape_y1 - pad)
    crop_x2 = min(img_w, shape_x2 + pad)
    crop_y2 = min(img_h, shape_y2 + pad)

    crop_w = max(1, crop_x2 - crop_x1)
    crop_h = max(1, crop_y2 - crop_y1)

    cropped_img = calibration.rectified_image[crop_y1:crop_y2, crop_x1:crop_x2].copy()
    if calibration.valid_photo_polygon is not None:
        shifted_poly = calibration.valid_photo_polygon - np.array([crop_x1, crop_y1], dtype=np.int32)
        outside_mask = np.full((crop_h, crop_w), 255, dtype=np.uint8)
        cv2.fillPoly(outside_mask, [shifted_poly], 0)
        if np.any(outside_mask):
            # Dilate 1px so the seam along the warped edge blends smoothly
            outside_mask = cv2.dilate(outside_mask, np.ones((3, 3), dtype=np.uint8), iterations=1)
            cropped_img = cv2.inpaint(cropped_img, outside_mask, 5, cv2.INPAINT_TELEA)

    remapped_shapes: List[List[PointPCT]] = []
    for shape in shapes:
        remapped_shapes.append(
            [
                {
                    "pctX": round((((pt["pctX"] / 100.0) * img_w - crop_x1) / crop_w) * 100.0, 2),
                    "pctY": round((((pt["pctY"] / 100.0) * img_h - crop_y1) / crop_h) * 100.0, 2),
                }
                for pt in shape
            ]
        )

    return {
        "imageWidth": crop_w,
        "imageHeight": crop_h,
        "shapes": remapped_shapes,
        "pxPerMm": calibration.px_per_mm,
        "arucoDetected": calibration.detected,
        "rectifiedImageBase64": _encode_jpeg_data_url(cropped_img),
    }
