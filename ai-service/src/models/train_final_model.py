from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.pipeline import Pipeline

from src.evaluation.evaluate import compute_metrics
from src.evaluation.final_evaluation import build_preprocessor
from src.features.build_features import build_training_frame, get_model_feature_columns

DATA_DIR = PROJECT_ROOT / "data" / "processed"
MODEL_DIR = PROJECT_ROOT / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)


def build_pipeline(feature_columns: list[str]) -> Pipeline:
    return Pipeline(
        steps=[
            ("preprocessor", build_preprocessor(feature_columns)),
            (
                "classifier",
                RandomForestClassifier(
                    random_state=42,
                    class_weight="balanced",
                ),
            ),
        ]
    )


def main() -> None:
    leads_df = pd.read_csv(DATA_DIR / "mock_leads.csv")
    contracts_df = pd.read_csv(DATA_DIR / "mock_sales_contracts.csv")
    frame = build_training_frame(leads_df, contracts_df)
    feature_columns = get_model_feature_columns(frame)

    X = frame[feature_columns]
    y = frame["converted"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    pipeline = build_pipeline(feature_columns)
    param_grid = {
        "classifier__n_estimators": [200, 300],
        "classifier__max_depth": [6, 10, None],
        "classifier__min_samples_split": [2, 5],
        "classifier__min_samples_leaf": [1, 2, 4],
    }
    search = GridSearchCV(
        pipeline,
        param_grid=param_grid,
        scoring="roc_auc",
        cv=5,
        n_jobs=-1,
    )
    search.fit(X_train, y_train)
    best_pipeline = search.best_estimator_

    y_prob = best_pipeline.predict_proba(X_test)[:, 1]
    y_pred = best_pipeline.predict(X_test)
    test_metrics = compute_metrics(y_test, y_pred, y_prob)

    output_path = MODEL_DIR / "lead_scoring_random_forest_pipeline.joblib"
    joblib.dump(best_pipeline, output_path)
    print(f"Saved trained model to: {output_path}")
    print(f"Features ({len(feature_columns)}): {feature_columns}")
    print(f"Best CV ROC-AUC: {search.best_score_:.4f}")
    print(f"Best params: {search.best_params_}")
    print(f"Held-out test metrics: {test_metrics}")


if __name__ == "__main__":
    main()
