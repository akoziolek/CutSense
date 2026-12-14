import cv2
import numpy as np
from typing import Tuple, List
import math
from shape_types import PointPCT

MAX_POINTS = 24


def _clean_mask_morphology(bin_mask: np.ndarray, kernel_size: int = 5) -> np.ndarray:
    # create shape that will be used to fill picture
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (kernel_size, kernel_size))
    # Closing (CLOSE) fills small holes inside the object
    closed = cv2.morphologyEx(bin_mask, cv2.MORPH_CLOSE, kernel)
    # Opening (OPEN) removes small spots outside the object
    opened = cv2.morphologyEx(closed, cv2.MORPH_OPEN, kernel)
    return opened


def _extract_largest_contour(bin_mask: np.ndarray) -> np.ndarray:
    # scan the binary (black/white) mask to find the biggest contour, RETR_EXTERNAL = get only the outer edges
    contours, _ = cv2.findContours(bin_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        raise ValueError("Failed to determine fabric outline.")

    # return contour with the biggest area
    largest_contour = max(contours, key=cv2.contourArea)
    if abs(float(cv2.contourArea(largest_contour))) <= 1.0:
        raise ValueError("Failed to determine fabric outline.")

    return largest_contour


def _simplify_contour(
    contour: np.ndarray, frame_size: Tuple[int, int], max_points: int = MAX_POINTS, epsilon_ratio: float = 0.008
) -> np.ndarray:
    if contour is None or len(contour) < 3:
        raise ValueError("Not enough points to create a shape")
    try:
        contour = np.asarray(contour).reshape(-1, 2).astype(np.int32)
    except (TypeError, ValueError) as error:
        raise ValueError("Not enough points to create a shape") from error
    if len(contour) < 3:
        raise ValueError("Not enough points to create a shape")
    if abs(float(cv2.contourArea(contour.reshape(-1, 1, 2)))) <= 1.0:
        raise ValueError("Contour area is too small")

    height, width = frame_size
    perimeter = cv2.arcLength(contour, True)  # obwód of the contour
    epsilon = epsilon_ratio * perimeter  # acceptance level for connecting two lines
    approx = cv2.approxPolyDP(contour, epsilon, True).reshape(-1, 2)

    # Adaptively increase epsilon if there are too many points > MAX_POINTS
    while len(approx) > max_points and epsilon < 0.05 * math.hypot(width, height):
        epsilon *= 1.25
        approx = cv2.approxPolyDP(contour, epsilon, True).reshape(-1, 2)

    if len(approx) < 3:
        raise ValueError("Not enough points to create a shape")

    return approx


def _normalize_points_to_pct(points: np.ndarray, width: int, height: int) -> List[PointPCT]:
    max_w = max(1, width - 1)
    max_h = max(1, height - 1)

    return [
        {
            "pctX": round(min(100.0, max(0.0, float(pt[0]) / max_w * 100)), 2),
            "pctY": round(min(100.0, max(0.0, float(pt[1]) / max_h * 100)), 2),
        }
        for pt in points
    ]


def _is_simple_polygon(points: np.ndarray) -> bool:
    if points is None or len(points) < 3:
        return False

    try:
        polygon = np.asarray(points).reshape(-1, 2).astype(np.float64)
    except (TypeError, ValueError):
        return False
    if abs(float(cv2.contourArea(polygon.reshape(-1, 1, 2).astype(np.float32)))) <= 1.0:
        return False

    for i in range(len(polygon)):
        a = polygon[i]
        b = polygon[(i + 1) % len(polygon)]
        ab = b - a

        for j in range(i + 1, len(polygon)):
            c = polygon[j]
            d = polygon[(j + 1) % len(polygon)]
            cd = d - c
            if i == j or j == (i + 1) % len(polygon) or i == (j + 1) % len(polygon):
                continue

            cross_ab_c = float(ab[0] * (c[1] - a[1]) - ab[1] * (c[0] - a[0]))
            cross_ab_d = float(ab[0] * (d[1] - a[1]) - ab[1] * (d[0] - a[0]))
            cross_cd_a = float(cd[0] * (a[1] - c[1]) - cd[1] * (a[0] - c[0]))
            cross_cd_b = float(cd[0] * (b[1] - c[1]) - cd[1] * (b[0] - c[0]))

            if cross_ab_c * cross_ab_d < 0 and cross_cd_a * cross_cd_b < 0:
                return False

    return True
