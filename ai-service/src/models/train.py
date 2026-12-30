from __future__ import annotations

import argparse
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import pandas as pd
from sklearn.model_selection import train_test_split

from src.data.extract_sales_db import extract_sales_training_data
from src.evaluation.evaluate import compute_metrics
from src.features.build_features import build_training_frame, get_model_feature_columns
from src.models.train_pipeline import make_pipeline, save_model

DATA_DIR = PROJECT_ROOT / "data" / "processed"
MODEL_DIR = PROJECT_ROOT / "models"


def load_training_frame(source: str = "mock", dsn: str | None = None, csv_path: str | None = None) -> pd.DataFrame:
    if source == "mock":
        leads_df = pd.read_csv(DATA_DIR / "mock_leads.csv")
        contracts_df = pd.read_csv(DATA_DIR / "mock_sales_contracts.csv")
        return build_training_frame(leads_df, contracts_df)
    if source == "csv":
        if not csv_path:
            raise ValueError("--csv-path is required when --source=csv")
        raw_df = pd.read_csv(csv_path)
        return build_training_frame(raw_df, contracts_df=None)
    if source == "db":
        raw_df = extract_sales_training_data(dsn=dsn)
        return build_training_frame(raw_df, contracts_df=None)
    raise ValueError(f"Unsupported source: {source}")


def train_model(
    model_name: str = "logistic_regression",
    save_path: str | Path | None = None,
    *,
    source: str = "mock",
    dsn: str | None = None,
    csv_path: str | None = None,
    class_weight: str | None = "balanced",
    calibrated: bool = False,
) -> tuple[pd.DataFrame, object, dict]:
    training_frame = load_training_frame(source=source, dsn=dsn, csv_path=csv_path)
    feature_columns = get_model_feature_columns(training_frame)
    X = training_frame[feature_columns]
    y = training_frame["converted"]

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=42,
        stratify=y,
    )

    pipeline = make_pipeline(
        feature_columns,
        model_name=model_name,
        class_weight=class_weight,
        calibrated=calibrated,
    )
    pipeline.fit(X_train, y_train)
    y_prob = pipeline.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)
    metrics = compute_metrics(y_test, y_pred, y_prob)

    if save_path is not None:
        save_model(pipeline, save_path)

    return training_frame, pipeline, metrics


def main() -> None:
    parser = argparse.ArgumentParser(description="Unified Lead Scoring model training CLI (mock, CSV, or PostgreSQL mekong_sales).")
    parser.add_argument("--model", choices=["logistic_regression", "random_forest"], default="logistic_regression")
    parser.add_argument("--source", choices=["mock", "csv", "db"], default="mock")
    parser.add_argument("--dsn", default=None, help="PostgreSQL DSN when --source=db.")
    parser.add_argument("--csv-path", default=None, help="Pre-extracted CSV path when --source=csv.")
    parser.add_argument("--calibrated", action="store_true", help="Wrap classifier in 5-fold sigmoid CalibratedClassifierCV.")
    parser.add_argument("--output", default=None, help="Output .joblib artifact path.")
    args = parser.parse_args()

    default_name = "lead_scoring_random_forest_pipeline.joblib" if args.model == "random_forest" else "lead_scoring_logistic_pipeline.joblib"
    output_path = Path(args.output) if args.output else MODEL_DIR / default_name
    frame, _, metrics = train_model(
        model_name=args.model,
        save_path=output_path,
        source=args.source,
        dsn=args.dsn,
        csv_path=args.csv_path,
        calibrated=args.calibrated,
    )
    print(f"Trained {args.model} (calibrated={args.calibrated}, source={args.source}, rows={len(frame)}) -> {output_path}")
    print(f"Held-out test metrics: {metrics}")


if __name__ == "__main__":
    main()
