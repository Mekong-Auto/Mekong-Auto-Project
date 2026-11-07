from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from src.evaluation.evaluate import compute_metrics
from src.features.build_features import build_training_frame, get_model_feature_columns

DATA_DIR = PROJECT_ROOT / "data" / "processed"
MODEL_DIR = PROJECT_ROOT / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)


def create_preprocessor(feature_columns: list[str]) -> ColumnTransformer:
    numeric_features = [
        col for col in feature_columns if pd.api.types.is_numeric_dtype(pd.Series(dtype="float64", name=col))
    ]
    # The above check is intentionally conservative; we explicitly keep numeric columns by name.
    numeric_features = [
        col for col in feature_columns
        if col not in {"source", "interested_model_id", "lead_status", "ai_classification"}
    ]
    categorical_features = [
        col for col in feature_columns
        if col in {"source", "interested_model_id", "lead_status", "ai_classification"}
    ]

    transformers = []
    if numeric_features:
        transformers.append(
            (
                "num",
                Pipeline(
                    steps=[
                        ("imputer", SimpleImputer(strategy="median")),
                        ("scaler", StandardScaler()),
                    ]
                ),
                numeric_features,
            )
        )
    if categorical_features:
        transformers.append(
            (
                "cat",
                Pipeline(
                    steps=[
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("onehot", OneHotEncoder(handle_unknown="ignore")),
                    ]
                ),
                categorical_features,
            )
        )

    return ColumnTransformer(transformers=transformers, remainder="drop")


def make_pipeline(feature_columns: list[str], model_name: str = "logistic_regression") -> Pipeline:
    preprocessor = create_preprocessor(feature_columns)
    if model_name == "logistic_regression":
        estimator = LogisticRegression(max_iter=1000, random_state=42)
    else:
        raise ValueError(f"Unsupported model_name: {model_name}")

    return Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("classifier", estimator),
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
    metrics["feature_set"] = feature_set_name
    metrics["n_train"] = len(X_train)
    metrics["n_test"] = len(X_test)

    return {
        "model": "LogisticRegression",
        "feature_set": feature_set_name,
        "accuracy": metrics["accuracy"],
        "precision": metrics["precision"],
        "recall": metrics["recall"],
        "f1": metrics["f1"],
        "roc_auc": metrics["roc_auc"],
        "confusion_matrix": metrics["confusion_matrix"],
    }


def compare_before_after_feature_engineering() -> pd.DataFrame:
    leads_df = pd.read_csv(DATA_DIR / "mock_leads.csv")
    contracts_df = pd.read_csv(DATA_DIR / "mock_sales_contracts.csv")

    base_features = [
        "source",
        "interested_model_id",
        "budget_min",
        "budget_max",
        "lead_status",
        "ai_score",
        "ai_classification",
    ]

    engineered = build_training_frame(leads_df, contracts_df)
    engineered_features = get_model_feature_columns(engineered)

    results = []
    results.append(train_and_evaluate("baseline_fields", base_features, leads_df, contracts_df))
    results.append(train_and_evaluate("engineered_fields", engineered_features, engineered, contracts_df))

    return pd.DataFrame(results)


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
    pipeline = make_pipeline(feature_columns)
    X = engineered[feature_columns]
    y = engineered["converted"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    pipeline.fit(X_train, y_train)
    save_model(pipeline, MODEL_DIR / "lead_scoring_logistic_pipeline.joblib")
    print(f"Saved model to: {MODEL_DIR / 'lead_scoring_logistic_pipeline.joblib'}")
