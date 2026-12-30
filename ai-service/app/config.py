from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _model_path() -> Path:
    configured = os.getenv("MODEL_PATH")
    if configured:
        return Path(configured).expanduser().resolve()
    return BASE_DIR / "models" / "lead_scoring_random_forest_pipeline.joblib"


def _threshold(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        value = float(raw)
    except ValueError:
        raise RuntimeError(f"Invalid {name} threshold: {raw}")
    if not 0.0 <= value <= 1.0:
        raise RuntimeError(f"{name} must be between 0 and 1")
    return value


MODEL_PATH = _model_path()
MODEL_VERSION = os.getenv("MODEL_VERSION", "rf-clean-v2")
LEGACY_MODEL_VERSION = "legacy-heuristic-v0"
HOT_THRESHOLD = _threshold("HOT_THRESHOLD", 0.70)
WARM_THRESHOLD = _threshold("WARM_THRESHOLD", 0.40)
if WARM_THRESHOLD > HOT_THRESHOLD:
    raise RuntimeError(
        f"WARM_THRESHOLD ({WARM_THRESHOLD}) cannot exceed HOT_THRESHOLD ({HOT_THRESHOLD})"
    )


DEV_APP_ENVS = frozenset({"", "dev", "development", "local", "test"})


def get_app_env() -> str:
    return os.getenv("APP_ENV", "").strip().lower()


def is_internal_api_key_required() -> bool:
    return get_app_env() not in DEV_APP_ENVS


def get_internal_api_key() -> str:
    return os.getenv("AI_INTERNAL_API_KEY", "").strip()


def level_from_probability(probability: float) -> str:
    if probability >= HOT_THRESHOLD:
        return "HOT"
    if probability >= WARM_THRESHOLD:
        return "WARM"
    return "COLD"
