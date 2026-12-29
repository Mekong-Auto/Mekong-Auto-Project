from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import joblib
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from src.evaluation.evaluate import compute_metrics
from src.evaluation.final_evaluation import build_preprocessor
from src.features.build_features import build_training_frame, get_model_feature_columns

DATA_DIR = PROJECT_ROOT / "data" / "processed"
MODEL_DIR = PROJECT_ROOT / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)


def create_preprocessor(feature_columns: list[str]) -> ColumnTransformer:
    return build_preprocessor(feature_columns)


def make_pipeline(
    feature_columns: list[str],
    model_name: str = "logistic_regression",
    *,
    class_weight: str | None = None,
    calibrated: bool = False,
) -> Pipeline:
    preprocessor = create_preprocessor(feature_columns)
    if model_name == "logistic_regression":
        base_estimator: object = LogisticRegression(max_iter=2000, class_weight=class_weight, random_state=42)
    elif model_name == "random_forest":
        base_estimator = RandomForestClassifier(
            n_estimators=200,
            max_depth=6,
            min_samples_split=2,
            min_samples_leaf=4,
            class_weight=class_weight or "balanced",
            random_state=42,
        )
    else:
        raise ValueError(f"Unsupported model_name: {model_name}")

    classifier = CalibratedClassifierCV(base_estimator, cv=5, method="sigmoid") if calibrated else base_estimator
    return Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("classifier", classifier),
        ]
    )


def train_and_evaluate(feature_set_name: str, feature_columns: list[str], leads_df: pd.DataFrame, contracts_df: pd.DataFrame) -> dict:
    frame = build_training_frame(leads_df, contracts_df)
    X = frame[feature_columns]
    y = frame["converted"]

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=42,
        stratify=y,
    )

    pipeline = make_pipeline(feature_columns)
    pipeline.fit(X_train, y_train)

    y_pred = pipeline.predict(X_test)
    y_prob = pipeline.predict_proba(X_test)[:, 1]
    metrics = compute_metrics(y_test, y_pred, y_prob)

    return {
        "model": "LogisticRegression",
        "feature_set": feature_set_name,
        "accuracy": metrics["accuracy"],
        "precision": metrics["precision"],
        "recall": metrics["recall"],
        "f1": metrics["f1"],
        "roc_auc": metrics["roc_auc"],
        "brier_score": metrics["brier_score"],
        "confusion_matrix": metrics["confusion_matrix"],
    }


def compare_before_after_feature_engineering() -> pd.DataFrame:
    leads_df = pd.read_csv(DATA_DIR / "mock_leads.csv")
    contracts_df = pd.read_csv(DATA_DIR / "mock_sales_contracts.csv")

    base_features = ["source", "interested_model_id", "budget_min", "budget_max"]
    engineered = build_training_frame(leads_df, contracts_df)
    engineered_features = get_model_feature_columns(engineered)

    return pd.DataFrame(
        [
            train_and_evaluate("baseline_fields", base_features, leads_df, contracts_df),
            train_and_evaluate("engineered_fields", engineered_features, engineered, contracts_df),
        ]
    )


def save_model(pipeline: Pipeline, model_path: str | Path) -> Path:
    path = Path(model_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, path)
    return path


if __name__ == "__main__":
    comparison = compare_before_after_feature_engineering()
    print(comparison.to_string(index=False))
    leads_df = pd.read_csv(DATA_DIR / "mock_leads.csv")
    contracts_df = pd.read_csv(DATA_DIR / "mock_sales_contracts.csv")
    engineered = build_training_frame(leads_df, contracts_df)
    feature_columns = get_model_feature_columns(engineered)
    pipeline = make_pipeline(feature_columns, model_name="logistic_regression", class_weight="balanced", calibrated=True)
    X, y = engineered[feature_columns], engineered["converted"]
    X_train, _, y_train, _ = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    pipeline.fit(X_train, y_train)
    save_model(pipeline, MODEL_DIR / "lead_scoring_logistic_pipeline.joblib")
    print(f"Saved calibrated logistic model to: {MODEL_DIR / 'lead_scoring_logistic_pipeline.joblib'}")
