from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import joblib
import pandas as pd

from src.features.build_features import build_training_frame, get_model_feature_columns
from src.models.train_pipeline import make_pipeline

DATA_DIR = PROJECT_ROOT / "data" / "processed"
MODEL_DIR = PROJECT_ROOT / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)


def train_model(model_name: str = "logistic_regression", save_path: str | Path | None = None) -> tuple[pd.DataFrame, object]:
    leads_df = pd.read_csv(DATA_DIR / "mock_leads.csv")
    contracts_df = pd.read_csv(DATA_DIR / "mock_sales_contracts.csv")
    training_frame = build_training_frame(leads_df, contracts_df)

    feature_columns = get_model_feature_columns(training_frame)
    X = training_frame[feature_columns]
    y = training_frame["converted"]

    X_train, X_test, y_train, y_test = __import__("sklearn.model_selection").model_selection.train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=42,
        stratify=y,
    )

    pipeline = make_pipeline(feature_columns, model_name=model_name)
    pipeline.fit(X_train, y_train)

    if save_path is not None:
        joblib.dump(pipeline, Path(save_path))

    return training_frame, pipeline


if __name__ == "__main__":
    train_df, pipeline = train_model(save_path=MODEL_DIR / "lead_scoring_logistic_pipeline.joblib")
    print("feature_columns:", get_model_feature_columns(train_df))
    print("model_saved:", MODEL_DIR / "lead_scoring_logistic_pipeline.joblib")
    print("target_rate:", train_df["converted"].mean())
