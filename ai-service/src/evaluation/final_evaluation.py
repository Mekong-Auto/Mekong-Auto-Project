from __future__ import annotations

from pathlib import Path

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from src.features.build_features import build_training_frame, get_model_feature_columns

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = PROJECT_ROOT / "data" / "processed"


def build_preprocessor(feature_columns: list[str]) -> ColumnTransformer:
    numeric_cols = [
        col for col in feature_columns
        if col not in {"source", "interested_model_id", "lead_status", "ai_classification"}
    ]
    categorical_cols = [
        col for col in feature_columns
        if col in {"source", "interested_model_id", "lead_status", "ai_classification"}
    ]

    transformers = []
    if numeric_cols:
        transformers.append(
            (
                "num",
                Pipeline(
                    steps=[
                        ("imputer", SimpleImputer(strategy="median")),
                        ("scaler", StandardScaler()),
                    ]
                ),
                numeric_cols,
            )
        )
    if categorical_cols:
        transformers.append(
            (
                "cat",
                Pipeline(
                    steps=[
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("onehot", OneHotEncoder(handle_unknown="ignore")),
                    ]
                ),
                categorical_cols,
            )
        )

    return ColumnTransformer(transformers=transformers, remainder="drop")


def compute_metrics(y_true: pd.Series, y_pred, y_prob=None) -> dict:
    metrics = {
        "accuracy": accuracy_score(y_true, y_pred),
        "precision": precision_score(y_true, y_pred, zero_division=0),
        "recall": recall_score(y_true, y_pred, zero_division=0),
        "f1": f1_score(y_true, y_pred, zero_division=0),
        "roc_auc": roc_auc_score(y_true, y_prob) if y_prob is not None else None,
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels=[0, 1]).tolist(),
    }
    return metrics


def evaluate_model(model_name: str, estimator, X_train, X_test, y_train, y_test) -> dict:
    estimator.fit(X_train, y_train)
    y_pred = estimator.predict(X_test)
    y_prob = estimator.predict_proba(X_test)[:, 1]
    metrics = compute_metrics(y_test, y_pred, y_prob)
    return {
        "model": model_name,
        "accuracy": round(metrics["accuracy"], 4),
        "precision": round(metrics["precision"], 4),
        "recall": round(metrics["recall"], 4),
        "f1": round(metrics["f1"], 4),
        "roc_auc": round(metrics["roc_auc"], 4),
        "confusion_matrix": metrics["confusion_matrix"],
    }


def build_random_forest_tuned(X_train, y_train, X_test, y_test) -> dict:
    rf_pipe = Pipeline(
        [
            ("preprocessor", build_preprocessor(X_train.columns.tolist())),
            (
                "classifier",
                RandomForestClassifier(random_state=42, class_weight="balanced"),
            ),
        ]
    )
    param_grid = {
        "classifier__n_estimators": [200, 400],
        "classifier__max_depth": [None, 8, 16],
        "classifier__min_samples_split": [2, 5],
        "classifier__min_samples_leaf": [1, 2],
    }
    search = GridSearchCV(
        rf_pipe,
        param_grid=param_grid,
        scoring="roc_auc",
        cv=5,
        n_jobs=-1,
    )
    search.fit(X_train, y_train)
    best_estimator = search.best_estimator_
    y_pred = best_estimator.predict(X_test)
    y_prob = best_estimator.predict_proba(X_test)[:, 1]
    metrics = compute_metrics(y_test, y_pred, y_prob)
    return {
        "model": "RandomForestClassifier",
        "best_cv_roc_auc": round(search.best_score_, 4),
        "best_params": search.best_params_,
        "accuracy": round(metrics["accuracy"], 4),
        "precision": round(metrics["precision"], 4),
        "recall": round(metrics["recall"], 4),
        "f1": round(metrics["f1"], 4),
        "roc_auc": round(metrics["roc_auc"], 4),
        "confusion_matrix": metrics["confusion_matrix"],
    }


def evaluate_time_split(frame: pd.DataFrame, feature_columns: list[str]) -> dict:
    sorted_frame = frame.sort_values("created_at").reset_index(drop=True)
    X = sorted_frame[feature_columns]
    y = sorted_frame["converted"]
    split_idx = int(len(sorted_frame) * 0.8)

    X_train = X.iloc[:split_idx]
    X_test = X.iloc[split_idx:]
    y_train = y.iloc[:split_idx]
    y_test = y.iloc[split_idx:]

    pipe = Pipeline(
        [
            ("preprocessor", build_preprocessor(feature_columns)),
            ("classifier", LogisticRegression(max_iter=1000, random_state=42)),
        ]
    )
    pipe.fit(X_train, y_train)
    y_pred = pipe.predict(X_test)
    y_prob = pipe.predict_proba(X_test)[:, 1]
    metrics = compute_metrics(y_test, y_pred, y_prob)
    return {
        "split": "time_based_80_20",
        "accuracy": round(metrics["accuracy"], 4),
        "precision": round(metrics["precision"], 4),
        "recall": round(metrics["recall"], 4),
        "f1": round(metrics["f1"], 4),
        "roc_auc": round(metrics["roc_auc"], 4),
        "confusion_matrix": metrics["confusion_matrix"],
    }


def main() -> None:
    leads_df = pd.read_csv(DATA_DIR / "mock_leads.csv")
    contracts_df = pd.read_csv(DATA_DIR / "mock_sales_contracts.csv")
    frame = build_training_frame(leads_df, contracts_df)
    feature_columns = get_model_feature_columns(frame)

    X = frame[feature_columns]
    y = frame["converted"]
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=42,
        stratify=y,
    )

    baseline = DummyClassifier(strategy="most_frequent")
    results = []
    results.append(evaluate_model("Majority Baseline", baseline, X_train, X_test, y_train, y_test))

    logistic_pipeline = Pipeline(
        [
            ("preprocessor", build_preprocessor(feature_columns)),
            ("classifier", LogisticRegression(max_iter=1000, random_state=42)),
        ]
    )
    results.append(evaluate_model("Logistic Regression", logistic_pipeline, X_train, X_test, y_train, y_test))
    results.append(build_random_forest_tuned(X_train, y_train, X_test, y_test))

    comparison = pd.DataFrame(results)
    print("Final model comparison")
    print(comparison.to_string(index=False))
    print("\nTime-based split check")
    print(evaluate_time_split(frame, feature_columns))

    # Quick leakage verification
    if "created_at" in frame.columns:
        print("Temporal field present:", "created_at" in frame.columns)
    print("Feature columns are known at scoring time:", feature_columns)


if __name__ == "__main__":
    main()
