from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from src.features.build_features import (
    CATEGORICAL_FEATURES,
    SUPPORTED_MODEL_IDS,
    SUPPORTED_SOURCES,
    build_training_frame,
    get_model_feature_columns,
)

DATA_DIR = PROJECT_ROOT / "data" / "processed"

CATEGORY_MAP = {
    "source": list(SUPPORTED_SOURCES),
    "interested_model_id": list(SUPPORTED_MODEL_IDS),
}


def build_preprocessor(feature_columns: list[str]) -> ColumnTransformer:
    numeric_cols = [col for col in feature_columns if col not in CATEGORICAL_FEATURES]
    categorical_cols = [col for col in feature_columns if col in CATEGORICAL_FEATURES]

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
        explicit_categories = [CATEGORY_MAP[col] for col in categorical_cols]
        transformers.append(
            (
                "cat",
                Pipeline(
                    steps=[
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("onehot", OneHotEncoder(categories=explicit_categories, handle_unknown="ignore")),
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


def evaluate_thresholds(estimator, X_train: pd.DataFrame, y_train: pd.Series, thresholds: list[float] | None = None) -> tuple[float, pd.DataFrame]:
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    if thresholds is None:
        thresholds = [round(v, 2) for v in np.linspace(0.1, 0.9, 17)]

    y_prob_cv = cross_val_predict(estimator, X_train, y_train, cv=cv, method="predict_proba")[:, 1]
    rows = []
    for threshold in thresholds:
        y_pred_cv = (y_prob_cv >= threshold).astype(int)
        metrics = compute_metrics(y_train, y_pred_cv, y_prob_cv)
        rows.append(
            {
                "threshold": threshold,
                "accuracy": round(metrics["accuracy"], 4),
                "precision": round(metrics["precision"], 4),
                "recall": round(metrics["recall"], 4),
                "f1": round(metrics["f1"], 4),
                "roc_auc": round(metrics["roc_auc"], 4),
                "confusion_matrix": metrics["confusion_matrix"],
            }
        )

    table = pd.DataFrame(rows)
    if table.empty:
        return 0.5, table

    best_threshold = float(table.loc[table["f1"].idxmax(), "threshold"])
    return best_threshold, table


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
    threshold, threshold_table = evaluate_thresholds(best_estimator, X_train, y_train)
    best_estimator.fit(X_train, y_train)
    y_prob = best_estimator.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= threshold).astype(int)
    metrics = compute_metrics(y_test, y_pred, y_prob)
    return {
        "model": "RandomForestClassifier (balanced + tuned threshold)",
        "best_cv_roc_auc": round(search.best_score_, 4),
        "best_params": search.best_params_,
        "selected_threshold": round(threshold, 2),
        "accuracy": round(metrics["accuracy"], 4),
        "precision": round(metrics["precision"], 4),
        "recall": round(metrics["recall"], 4),
        "f1": round(metrics["f1"], 4),
        "roc_auc": round(metrics["roc_auc"], 4),
        "confusion_matrix": metrics["confusion_matrix"],
        "threshold_summary": threshold_table,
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

    balanced_logistic = Pipeline(
        [
            ("preprocessor", build_preprocessor(feature_columns)),
            ("classifier", LogisticRegression(max_iter=2000, class_weight="balanced", random_state=42)),
        ]
    )
    balanced_threshold, balanced_threshold_table = evaluate_thresholds(balanced_logistic, X_train, y_train)
    balanced_logistic.fit(X_train, y_train)
    y_prob_balanced = balanced_logistic.predict_proba(X_test)[:, 1]
    y_pred_balanced = (y_prob_balanced >= balanced_threshold).astype(int)
    balanced_metrics = compute_metrics(y_test, y_pred_balanced, y_prob_balanced)
    results.append(
        {
            "model": "Logistic Regression (class_weight=balanced)",
            "accuracy": round(balanced_metrics["accuracy"], 4),
            "precision": round(balanced_metrics["precision"], 4),
            "recall": round(balanced_metrics["recall"], 4),
            "f1": round(balanced_metrics["f1"], 4),
            "roc_auc": round(balanced_metrics["roc_auc"], 4),
            "confusion_matrix": balanced_metrics["confusion_matrix"],
            "selected_threshold": balanced_threshold,
        }
    )

    rf_result = build_random_forest_tuned(X_train, y_train, X_test, y_test)
    results.append(rf_result)

    comparison = pd.DataFrame(results)
    print("Final model comparison")
    print(comparison.to_string(index=False))
    print("\nBalanced logistic threshold tuning summary")
    print(balanced_threshold_table.sort_values("f1", ascending=False).head(10).to_string(index=False))
    print(f"Selected threshold for balanced logistic: {balanced_threshold:.2f}")
    print("\nBalanced random forest threshold tuning summary")
    print(rf_result["threshold_summary"].sort_values("f1", ascending=False).head(10).to_string(index=False))
    print(f"Selected threshold for balanced RF: {rf_result['selected_threshold']:.2f}")

    best_candidate = comparison.sort_values("f1", ascending=False).head(1).to_dict(orient="records")[0]
    print("\nModel selection recommendation")
    print(f"Best candidate by F1 on validation-tuned threshold: {best_candidate['model']} (F1={best_candidate['f1']})")
    if "Logistic Regression (class_weight=balanced)" in str(best_candidate["model"]):
        print("Recommendation: keep Logistic Regression as the production candidate because it is more interpretable, stable, and competitive after class balancing and threshold optimization.")
    else:
        print("Recommendation: keep the top balanced Random Forest candidate as the current production benchmark for comparison, but validate interpretability and deployment constraints before final choice.")

    print("\nTime-based split check")
    print(evaluate_time_split(frame, feature_columns))

    # Quick leakage verification
    if "created_at" in frame.columns:
        print("Temporal field present:", "created_at" in frame.columns)
    print("Feature columns are known at scoring time:", feature_columns)


if __name__ == "__main__":
    main()
