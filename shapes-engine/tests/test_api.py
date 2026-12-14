from types import SimpleNamespace
import os
from pathlib import Path
import subprocess
import sys

import numpy as np

import main
from segmentation import boundary_detection_pattern


def test_missing_api_key_is_unauthorized(client):
    response = client.post("/analyze-pattern-boundary", content=b"image")
    assert response.status_code == 401


def test_invalid_api_key_is_unauthorized(client, invalid_api_key):
    response = client.post(
        "/analyze-pattern-boundary",
        headers={"X-API-Key": invalid_api_key},
        content=b"image",
    )
    assert response.status_code == 401


def test_invalid_image_returns_422(
    client,
    valid_api_key,
    invalid_image_bytes,
    mock_yolo_inference,
):
    response = client.post(
        "/analyze-pattern-boundary",
        headers={"X-API-Key": valid_api_key, "Content-Type": "application/octet-stream"},
        content=invalid_image_bytes,
    )
    assert response.status_code in (400, 422)


def test_empty_file_returns_400(client, valid_api_key):
    response = client.post(
        "/analyze-pattern-boundary",
        headers={
            "X-API-Key": valid_api_key,
            "Content-Type": "application/octet-stream",
        },
        content=b"",
    )
    assert response.status_code == 400


def test_corrupted_image_with_mime_header_returns_422(
    client,
    valid_api_key,
    corrupt_image_bytes,
):
    response = client.post(
        "/analyze-pattern-boundary",
        headers={
            "X-API-Key": valid_api_key,
            "Content-Type": "image/png",
        },
        content=corrupt_image_bytes,
    )
    assert response.status_code in (400, 422)


def test_missing_server_api_key_configuration_is_unauthorized(
    client,
    monkeypatch,
):
    monkeypatch.setattr(main, "EXPECTED_API_KEY", "")
    response = client.post(
        "/analyze-pattern-boundary",
        headers={"X-API-Key": "anything"},
        content=b"image",
    )
    assert response.status_code == 401


def test_main_imports_when_server_api_key_is_missing():
    engine_dir = Path(__file__).resolve().parent.parent
    environment = os.environ.copy()
    environment.pop("INTERNAL_API_KEY", None)
    environment["PYTHONPATH"] = str(engine_dir / "src")

    completed = subprocess.run(
        [sys.executable, "-c", "import main"],
        cwd=engine_dir,
        env=environment,
        capture_output=True,
        text=True,
    )

    assert completed.returncode == 0, completed.stderr


def test_empty_api_key_header_is_unauthorized(client, monkeypatch):
    monkeypatch.setattr(main, "EXPECTED_API_KEY", "test-api-key")
    response = client.post(
        "/analyze-pattern-boundary",
        headers={"X-API-Key": ""},
        content=b"image",
    )
    assert response.status_code == 401


def test_empty_yolo_results_return_empty_schema(
    client,
    valid_api_key,
    synthetic_image_bytes,
    mock_yolo_inference,
    monkeypatch,
):
    monkeypatch.setattr(
        boundary_detection_pattern,
        "_load_model",
        lambda: SimpleNamespace(predict=lambda **kwargs: []),
    )

    response = client.post(
        "/analyze-pattern-boundary",
        headers={"X-API-Key": valid_api_key},
        content=synthetic_image_bytes,
    )

    assert response.status_code == 200
    assert response.json()["shapes"] == []


def test_yolo_masks_none_returns_empty_schema(
    client,
    valid_api_key,
    synthetic_image_bytes,
    mock_yolo_inference,
    monkeypatch,
):
    fake_result = SimpleNamespace(masks=None, boxes=[object()])
    monkeypatch.setattr(
        boundary_detection_pattern,
        "_load_model",
        lambda: SimpleNamespace(predict=lambda **kwargs: [fake_result]),
    )

    response = client.post(
        "/analyze-pattern-boundary",
        headers={"X-API-Key": valid_api_key},
        content=synthetic_image_bytes,
    )

    assert response.status_code == 200
    assert response.json()["shapes"] == []


def test_yolo_zero_boxes_returns_empty_schema(
    client,
    valid_api_key,
    synthetic_image_bytes,
    mock_yolo_inference,
    monkeypatch,
):
    fake_result = SimpleNamespace(
        masks=SimpleNamespace(xy=[np.array([[10, 10], [20, 20], [30, 30]])]),
        boxes=[],
    )
    monkeypatch.setattr(
        boundary_detection_pattern,
        "_load_model",
        lambda: SimpleNamespace(predict=lambda **kwargs: [fake_result]),
    )

    response = client.post(
        "/analyze-pattern-boundary",
        headers={"X-API-Key": valid_api_key},
        content=synthetic_image_bytes,
    )

    assert response.status_code == 200
    assert response.json()["shapes"] == []


def test_degenerate_and_self_intersecting_masks_are_skipped(
    client,
    valid_api_key,
    synthetic_image_bytes,
    mock_yolo_inference,
    monkeypatch,
):
    masks = [
        np.array([[10, 10], [11, 11]], dtype=np.float32),
        np.array([[10, 10], [10, 10], [10, 10]], dtype=np.float32),
        np.array([[0, 0], [20, 20], [0, 20], [20, 0]], dtype=np.float32),
    ]
    fake_result = SimpleNamespace(masks=SimpleNamespace(xy=masks), boxes=[object(), object(), object()])
    monkeypatch.setattr(
        boundary_detection_pattern,
        "_load_model",
        lambda: SimpleNamespace(predict=lambda **kwargs: [fake_result]),
    )

    response = client.post(
        "/analyze-pattern-boundary",
        headers={"X-API-Key": valid_api_key},
        content=synthetic_image_bytes,
    )

    assert response.status_code == 200
    assert response.json()["shapes"] == []


def test_grayscale_rgba_tiny_and_extreme_images_are_valid(
    client,
    valid_api_key,
    mock_yolo_inference,
    grayscale_image_bytes,
    rgba_image_bytes,
    tiny_image_bytes,
    extreme_aspect_image_bytes,
):
    for image_bytes in (
        grayscale_image_bytes,
        rgba_image_bytes,
        tiny_image_bytes,
        extreme_aspect_image_bytes,
    ):
        response = client.post(
            "/analyze-pattern-boundary",
            headers={"X-API-Key": valid_api_key},
            content=image_bytes,
        )
        assert response.status_code == 200
        assert set(response.json()) == {
            "imageWidth",
            "imageHeight",
            "shapes",
            "pxPerMm",
            "arucoDetected",
            "rectifiedImageBase64",
        }


def test_tiny_and_extreme_fabric_images_return_empty_shapes(
    client,
    valid_api_key,
    tiny_image_bytes,
    extreme_aspect_image_bytes,
):
    for image_bytes in (tiny_image_bytes, extreme_aspect_image_bytes):
        response = client.post(
            "/analyze-fabric-boundary",
            headers={"X-API-Key": valid_api_key},
            content=image_bytes,
        )
        assert response.status_code == 200
        assert response.json()["shapes"] == []


def test_valid_pattern_image_returns_exact_schema(
    client,
    valid_api_key,
    synthetic_image_bytes,
    mock_yolo_inference,
):
    response = client.post(
        "/analyze-pattern-boundary",
        headers={"X-API-Key": valid_api_key, "Content-Type": "application/octet-stream"},
        content=synthetic_image_bytes,
    )

    assert response.status_code == 200
    assert response.json() == {
        "imageWidth": 100,
        "imageHeight": 100,
        "shapes": [
            [
                {"pctX": 10.1, "pctY": 10.1},
                {"pctX": 90.91, "pctY": 10.1},
                {"pctX": 90.91, "pctY": 90.91},
                {"pctX": 10.1, "pctY": 90.91},
            ]
        ],
        "pxPerMm": None,
        "arucoDetected": False,
        "rectifiedImageBase64": None,
    }
