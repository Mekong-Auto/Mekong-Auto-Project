from __future__ import annotations

from typing import Iterable

import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score


def compute_metrics(y_true: pd.Series, y_pred: np.ndarray, y_prob: np.ndarray | None = None) -> dict:
    metrics = {
        "accuracy": accuracy_score(y_true, y_pred),
        "precision": precision_score(y_true, y_pred, zero_division=0),
        "recall": recall_score(y_true, y_pred, zero_division=0),
        "f1": f1_score(y_true, y_pred, zero_division=0),
        "roc_auc": roc_auc_score(y_true, y_prob) if y_prob is not None and np.unique(y_true).size == 2 else None,
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels=[0, 1]).tolist(),
    }
    return metrics


def compare_feature_sets(model_name: str, results: Iterable[dict]) -> pd.DataFrame:
    rows = list(results)
    table = pd.DataFrame(rows)
    if "model" not in table.columns:
        table.insert(0, "model", model_name)
    return table[["model", "feature_set", "accuracy", "precision", "recall", "f1", "roc_auc"]]
