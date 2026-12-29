from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from src.evaluation.evaluate import (
    bootstrap_metric_ci,
    calibration_bin_table,
    compute_metrics,
    rule_based_scorecard_proba,
)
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


def _format_metrics_row(model_name: str, metrics: dict, y_prob: np.ndarray, threshold: float = 0.5) -> dict:
    return {
        "model": model_name,
        "threshold": round(threshold, 2),
        "accuracy": round(metrics["accuracy"], 4),
        "precision": round(metrics["precision"], 4),
        "recall": round(metrics["recall"], 4),
        "f1": round(metrics["f1"], 4),
        "roc_auc": round(metrics["roc_auc"], 4) if metrics["roc_auc"] is not None else None,
        "pr_auc": round(metrics["pr_auc"], 4) if metrics["pr_auc"] is not None else None,
        "brier_score": round(metrics["brier_score"], 4) if metrics["brier_score"] is not None else None,
        "log_loss": round(metrics["log_loss"], 4) if metrics["log_loss"] is not None else None,
        "mean_prob": round(float(np.mean(y_prob)), 4),
        "confusion_matrix": metrics["confusion_matrix"],
    }


def evaluate_model(model_name: str, estimator, X_train, X_test, y_train, y_test, threshold: float = 0.5) -> tuple[dict, np.ndarray]:
    estimator.fit(X_train, y_train)
    y_prob = estimator.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= threshold).astype(int)
    metrics = compute_metrics(y_test, y_pred, y_prob)
    return _format_metrics_row(model_name, metrics, y_prob, threshold=threshold), y_prob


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


def build_random_forest_tuned(X_train, y_train, X_test, y_test) -> tuple[dict, Pipeline, np.ndarray, pd.DataFrame]:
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
        "classifier__n_estimators": [200, 300],
        "classifier__max_depth": [6, 10, None],
        "classifier__min_samples_split": [2, 5],
        "classifier__min_samples_leaf": [1, 2, 4],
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
    row = _format_metrics_row("RandomForest (balanced + tuned CV)", metrics, y_prob, threshold=threshold)
    row["best_cv_roc_auc"] = round(float(search.best_score_), 4)
    row["best_params"] = search.best_params_
    return row, best_estimator, y_prob, threshold_table


def evaluate_time_split(frame: pd.DataFrame, feature_columns: list[str]) -> list[dict]:
    sorted_frame = frame.sort_values("created_at").reset_index(drop=True)
    X = sorted_frame[feature_columns]
    y = sorted_frame["converted"]
    split_idx = int(len(sorted_frame) * 0.8)

    X_train, X_test = X.iloc[:split_idx], X.iloc[split_idx:]
    y_train, y_test = y.iloc[:split_idx], y.iloc[split_idx:]

    candidates = [
        (
            "time_split_lr_calibrated",
            Pipeline(
                [
                    ("preprocessor", build_preprocessor(feature_columns)),
                    (
                        "classifier",
                        CalibratedClassifierCV(
                            LogisticRegression(max_iter=2000, class_weight="balanced", random_state=42),
                            cv=5,
                            method="sigmoid",
                        ),
                    ),
                ]
            ),
            0.25,
        ),
        (
            "time_split_rf_balanced",
            Pipeline(
                [
                    ("preprocessor", build_preprocessor(feature_columns)),
                    (
                        "classifier",
                        RandomForestClassifier(
                            n_estimators=200,
                            max_depth=6,
                            min_samples_split=2,
                            min_samples_leaf=4,
                            class_weight="balanced",
                            random_state=42,
                        ),
                    ),
                ]
            ),
            0.50,
        ),
    ]
    rows = []
    for name, pipe, thr in candidates:
        row, _ = evaluate_model(name, pipe, X_train, X_test, y_train, y_test, threshold=thr)
        rows.append(row)
    return rows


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

    results = []

    maj_row, _ = evaluate_model("Majority Baseline", DummyClassifier(strategy="most_frequent"), X_train, X_test, y_train, y_test)
    results.append(maj_row)

    rule_prob = rule_based_scorecard_proba(X_test)
    rule_metrics = compute_metrics(y_test, (rule_prob >= 0.50).astype(int), rule_prob)
    results.append(_format_metrics_row("Rule-based Scorecard (non-ML)", rule_metrics, rule_prob, threshold=0.50))

    lr_default = Pipeline([("preprocessor", build_preprocessor(feature_columns)), ("classifier", LogisticRegression(max_iter=1000, random_state=42))])
    lr_default_row, _ = evaluate_model("LogisticRegression (default)", lr_default, X_train, X_test, y_train, y_test)
    results.append(lr_default_row)

    lr_balanced = Pipeline([("preprocessor", build_preprocessor(feature_columns)), ("classifier", LogisticRegression(max_iter=2000, class_weight="balanced", random_state=42))])
    lr_bal_thr, _ = evaluate_thresholds(lr_balanced, X_train, y_train)
    lr_bal_row, lr_bal_prob = evaluate_model("LogisticRegression (balanced)", lr_balanced, X_train, X_test, y_train, y_test, threshold=lr_bal_thr)
    results.append(lr_bal_row)

    lr_calibrated = Pipeline(
        [
            ("preprocessor", build_preprocessor(feature_columns)),
            (
                "classifier",
                CalibratedClassifierCV(
                    LogisticRegression(max_iter=2000, class_weight="balanced", random_state=42),
                    cv=5,
                    method="sigmoid",
                ),
            ),
        ]
    )
    lr_cal_thr, _ = evaluate_thresholds(lr_calibrated, X_train, y_train)
    lr_cal_row, lr_cal_prob = evaluate_model("LogisticRegression (balanced + Calibrated)", lr_calibrated, X_train, X_test, y_train, y_test, threshold=lr_cal_thr)
    results.append(lr_cal_row)

    rf_row, rf_best, rf_prob, _ = build_random_forest_tuned(X_train, y_train, X_test, y_test)
    results.append(rf_row)

    rf_base_params = {
        k.replace("classifier__", ""): v
        for k, v in rf_row["best_params"].items()
    }
    rf_calibrated = Pipeline(
        [
            ("preprocessor", build_preprocessor(feature_columns)),
            (
                "classifier",
                CalibratedClassifierCV(
                    RandomForestClassifier(random_state=42, class_weight="balanced", **rf_base_params),
                    cv=5,
                    method="sigmoid",
                ),
            ),
        ]
    )
    rf_cal_thr, _ = evaluate_thresholds(rf_calibrated, X_train, y_train)
    rf_cal_row, rf_cal_prob = evaluate_model("RandomForest (balanced + Calibrated)", rf_calibrated, X_train, X_test, y_train, y_test, threshold=rf_cal_thr)
    results.append(rf_cal_row)

    display_cols = ["model", "threshold", "accuracy", "precision", "recall", "f1", "roc_auc", "pr_auc", "brier_score", "log_loss", "mean_prob"]
    print("=== Final Model Comparison (Held-out Test Set, n=300, base_rate=0.2000) ===")
    print(pd.DataFrame(results)[display_cols].to_string(index=False))

    print("\n=== Calibration Bins: Uncalibrated LR balanced vs Calibrated LR (sigmoid) ===")
    print("-- Uncalibrated LR balanced --")
    print(calibration_bin_table(y_test, lr_bal_prob).to_string(index=False))
    print("-- Calibrated LR (sigmoid) --")
    print(calibration_bin_table(y_test, lr_cal_prob).to_string(index=False))

    print("\n=== Calibration Bins: Uncalibrated RF balanced vs Calibrated RF (sigmoid) ===")
    print("-- Uncalibrated RF balanced --")
    print(calibration_bin_table(y_test, rf_prob).to_string(index=False))
    print("-- Calibrated RF (sigmoid) --")
    print(calibration_bin_table(y_test, rf_cal_prob).to_string(index=False))

    print("\n=== Time-Based 80/20 Split Comparison ===")
    print(pd.DataFrame(evaluate_time_split(frame, feature_columns))[display_cols].to_string(index=False))

    print("\n=== 95% Bootstrap Confidence Intervals (n_bootstrap=1000, Held-out n=300) ===")
    ci_rows = []
    for label, probs in [
        ("Rule-based Scorecard", rule_prob),
        ("LogisticRegression (balanced + Calibrated)", lr_cal_prob),
        ("RandomForest (balanced + tuned CV)", rf_prob),
        ("RandomForest (balanced + Calibrated)", rf_cal_prob),
    ]:
        ci = bootstrap_metric_ci(y_test, probs, n_bootstrap=1000, confidence=0.95, random_state=42)
        ci_rows.append(
            {
                "model": label,
                "roc_auc_95ci": f"{ci['roc_auc']['point']:.4f} [{ci['roc_auc']['ci_low']:.4f}, {ci['roc_auc']['ci_high']:.4f}]",
                "pr_auc_95ci": f"{ci['pr_auc']['point']:.4f} [{ci['pr_auc']['ci_low']:.4f}, {ci['pr_auc']['ci_high']:.4f}]",
                "brier_95ci": f"{ci['brier_score']['point']:.4f} [{ci['brier_score']['ci_low']:.4f}, {ci['brier_score']['ci_high']:.4f}]",
            }
        )
    print(pd.DataFrame(ci_rows).to_string(index=False))


if __name__ == "__main__":
    main()
