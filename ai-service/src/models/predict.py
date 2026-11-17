from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import joblib
import pandas as pd

from src.features.build_features import add_business_features

MODEL_PATH = PROJECT_ROOT / "models" / "lead_scoring_logistic_pipeline.joblib"


def predict_lead(model_path: str | Path = MODEL_PATH, lead_row: dict | pd.DataFrame | None = None) -> float | list[float]:
    model = joblib.load(model_path)

    if lead_row is None:
        raise ValueError("lead_row is required")

    frame = pd.DataFrame([lead_row]) if isinstance(lead_row, dict) else lead_row.copy()
    frame = add_business_features(frame)
    feature_columns = model.named_steps["preprocessor"].feature_names_in_

    if isinstance(feature_columns, tuple):
        feature_columns = list(feature_columns)

    feature_frame = frame.reindex(columns=list(feature_columns), fill_value=None)
    preds = model.predict_proba(feature_frame)[:, 1]
    return float(preds[0]) if len(preds) == 1 else preds.tolist()


if __name__ == "__main__":
    sample = {
        "source": "WEBSITE",
        "interested_model_id": 3,
        "budget_min": 600000000,
        "budget_max": 1000000000,
        "lead_status": "NEW",
        "ai_score": 55.0,
        "ai_classification": "WARM",
        "last_contact_date": "2025-01-10",
        "next_follow_up_date": "2025-01-15",
        "created_at": "2025-01-01",
        "updated_at": "2025-01-10",
    }
    print(predict_lead(lead_row=sample))
