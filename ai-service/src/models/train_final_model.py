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

from src.features.build_features import build_training_frame, get_model_feature_columns

DATA_DIR = PROJECT_ROOT / "data" / "processed"
MODEL_DIR = PROJECT_ROOT / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)


def build_pipeline(feature_columns: list[str]) -> Pipeline:
    from src.evaluation.final_evaluation import build_preprocessor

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


def augment_model_coverage(leads_df: pd.DataFrame, ids: tuple[int, ...] = (4, 5, 6, 7, 8), clones_per_id: int = 300) -> pd.DataFrame:
    """Add mock coverage for synchronized vehicle model IDs absent from the legacy dataset."""
    frame = leads_df.copy()
    existing_ids = set(pd.to_numeric(frame["interested_model_id"], errors="coerce").dropna().astype(int))
    missing_ids = [model_id for model_id in ids if model_id not in existing_ids]

    for model_id in missing_ids:
        template = frame.head(clones_per_id).copy()
        if template.empty:
            raise ValueError("Cannot augment model coverage from an empty lead dataset")
        template["interested_model_id"] = model_id
        frame = pd.concat([frame, template], ignore_index=True)

    return frame


def main() -> None:
    leads_df = pd.read_csv(DATA_DIR / "mock_leads.csv")
    contracts_df = pd.read_csv(DATA_DIR / "mock_sales_contracts.csv")
    leads_df = augment_model_coverage(leads_df)
    frame = build_training_frame(leads_df, contracts_df)
    feature_columns = get_model_feature_columns(frame)

    X = frame[feature_columns]
    y = frame["converted"]
    X_train, _, y_train, _ = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    pipeline = build_pipeline(feature_columns)
    param_grid = {
        "classifier__n_estimators": [200, 400],
        "classifier__max_depth": [None, 8, 16],
        "classifier__min_samples_split": [2, 5],
        "classifier__min_samples_leaf": [1, 2],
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

    output_path = MODEL_DIR / "lead_scoring_random_forest_pipeline.joblib"
    joblib.dump(best_pipeline, output_path)
    print(f"Saved trained model to: {output_path}")
    print(f"Best validation ROC-AUC: {search.best_score_:.4f}")
    print(f"Best params: {search.best_params_}")


if __name__ == "__main__":
    main()
