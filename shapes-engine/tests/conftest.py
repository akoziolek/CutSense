import io
import os
import sys
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image


ENGINE_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = ENGINE_DIR / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

os.environ["INTERNAL_API_KEY"] = "test-api-key"

from main import app  # noqa: E402
from segmentation import boundary_detection_pattern  # noqa: E402
from utils.aruco_calibration import ArucoCalibrationResult  # noqa: E402


@pytest.fixture(scope="session")
def valid_api_key() -> str:
    return "test-api-key"


@pytest.fixture(scope="session")
def invalid_api_key() -> str:
    return "invalid-api-key"


@pytest.fixture
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def synthetic_image_bytes() -> bytes:
    image = np.full((100, 100, 3), 230, dtype=np.uint8)
    image[20:80, 20:80] = np.array([45, 95, 160], dtype=np.uint8)
    buffer = io.BytesIO()
    Image.fromarray(image[:, :, ::-1], "RGB").save(buffer, format="PNG")
    return buffer.getvalue()


@pytest.fixture
def invalid_image_bytes() -> bytes:
    return b"This is not an image."


@pytest.fixture
def corrupt_image_bytes() -> bytes:
    buffer = io.BytesIO(b"\x89PNG\r\n\x1a\n")
    buffer.write(b"\x00\x00\x00\x00truncated")
    return buffer.getvalue()


@pytest.fixture
def grayscale_image_bytes() -> bytes:
    image = np.full((100, 100), 128, dtype=np.uint8)
    buffer = io.BytesIO()
    Image.fromarray(image, "L").save(buffer, format="PNG")
    return buffer.getvalue()


@pytest.fixture
def rgba_image_bytes() -> bytes:
    image = np.full((100, 100, 4), 128, dtype=np.uint8)
    image[..., 3] = 200
    buffer = io.BytesIO()
    Image.fromarray(image, "RGBA").save(buffer, format="PNG")
    return buffer.getvalue()


@pytest.fixture
def tiny_image_bytes() -> bytes:
    buffer = io.BytesIO()
    Image.fromarray(np.array([[[128, 128, 128]]], dtype=np.uint8), "RGB").save(
        buffer,
        format="PNG",
    )
    return buffer.getvalue()


@pytest.fixture
def extreme_aspect_image_bytes() -> bytes:
    image = np.full((1, 2000, 3), 128, dtype=np.uint8)
    buffer = io.BytesIO()
    Image.fromarray(image, "RGB").save(buffer, format="PNG")
    return buffer.getvalue()


@pytest.fixture
def mock_yolo_inference(monkeypatch: pytest.MonkeyPatch):
    mask_points = np.array(
        [[10, 10], [90, 10], [90, 90], [10, 90]],
        dtype=np.float32,
    )
    fake_result = SimpleNamespace(masks=SimpleNamespace(xy=[mask_points]))

    class FakeYOLO:
        def predict(self, *args, **kwargs):
            return [fake_result]

    def fake_calibration(image: np.ndarray) -> ArucoCalibrationResult:
        height, width = image.shape[:2]
        return ArucoCalibrationResult(
            detected=False,
            rectified_image=image,
            detection_image=image,
            px_per_mm=None,
            masked_polygons=[],
            rectified_image_base64=None,
        )

    monkeypatch.setattr(boundary_detection_pattern, "_load_model", lambda: FakeYOLO())
    monkeypatch.setattr(
        boundary_detection_pattern,
        "calibrate_and_rectify_with_aruco",
        fake_calibration,
    )
    return mask_points
