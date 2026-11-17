from __future__ import annotations

from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE_DIR / "models" / "lead_scoring_random_forest_pipeline.joblib"
MODEL_VERSION = "rf-balanced-v1"
HOT_THRESHOLD = 0.70
WARM_THRESHOLD = 0.40


def level_from_probability(probability: float) -> str:
    if probability >= HOT_THRESHOLD:
        return "HOT"
    if probability >= WARM_THRESHOLD:
        return "WARM"
    return "COLD"
