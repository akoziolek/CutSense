from pathlib import Path

from ultralytics import YOLO


def test_best_weights_exist_and_initialize_yolo():
    engine_dir = Path(__file__).resolve().parent.parent
    weights_path = engine_dir / "weights" / "best.pt"

    assert weights_path.is_file()
    model = YOLO(str(weights_path))
    assert model is not None
