from __future__ import annotations

from typing import Iterable

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)


def compute_metrics(y_true: pd.Series, y_pred: np.ndarray, y_prob: np.ndarray | None = None) -> dict:
    has_both_classes = y_prob is not None and np.unique(y_true).size == 2
    clipped_prob = np.clip(np.asarray(y_prob, dtype=float), 1e-15, 1.0 - 1e-15) if y_prob is not None else None
    metrics = {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
        "f1": float(f1_score(y_true, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_true, clipped_prob)) if has_both_classes else None,
        "pr_auc": float(average_precision_score(y_true, clipped_prob)) if has_both_classes else None,
        "brier_score": float(brier_score_loss(y_true, clipped_prob)) if clipped_prob is not None else None,
        "log_loss": float(log_loss(y_true, clipped_prob, labels=[0, 1])) if has_both_classes else None,
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels=[0, 1]).tolist(),
    }
    return metrics


def rule_based_scorecard_proba(df: pd.DataFrame) -> np.ndarray:
    """Transparent non-ML business scorecard baseline for comparing against ML models."""
    score = np.full(len(df), 0.08, dtype=float)
    if "has_test_drive" in df.columns:
        score += np.where(pd.to_numeric(df["has_test_drive"], errors="coerce").fillna(0) == 1, 0.28, 0.0)
    if "has_quotation" in df.columns:
        score += np.where(pd.to_numeric(df["has_quotation"], errors="coerce").fillna(0) == 1, 0.24, 0.0)
    if "is_recent_contact" in df.columns:
        score += np.where(pd.to_numeric(df["is_recent_contact"], errors="coerce").fillna(0) == 1, 0.14, 0.0)
    if "is_follow_up_soon" in df.columns:
        score += np.where(pd.to_numeric(df["is_follow_up_soon"], errors="coerce").fillna(0) == 1, 0.10, 0.0)
    if "source" in df.columns:
        score += np.where(df["source"].astype(str).str.upper().isin(["SHOWROOM", "REFERRAL"]), 0.08, 0.0)
    if {"budget_min", "budget_max"}.issubset(df.columns):
        has_budget = pd.to_numeric(df["budget_min"], errors="coerce").notna() & pd.to_numeric(df["budget_max"], errors="coerce").notna()
        score += np.where(has_budget, 0.06, 0.0)
    return np.clip(score, 0.0, 1.0)


def calibration_bin_table(y_true: pd.Series, y_prob: np.ndarray, n_bins: int = 5) -> pd.DataFrame:
    """Summarize predicted vs observed conversion rate across probability bins."""
    probs = np.asarray(y_prob, dtype=float)
    truth = np.asarray(y_true, dtype=float)
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    rows = []
    for idx in range(n_bins):
        low, high = float(edges[idx]), float(edges[idx + 1])
        mask = (probs >= low) & (probs <= high if idx == n_bins - 1 else probs < high)
        count = int(mask.sum())
        rows.append(
            {
                "bin": f"[{low:.1f}, {high:.1f}{']' if idx == n_bins - 1 else ')'}",
                "count": count,
                "mean_predicted": round(float(probs[mask].mean()), 4) if count else None,
                "observed_rate": round(float(truth[mask].mean()), 4) if count else None,
            }
        )
    return pd.DataFrame(rows)


def bootstrap_metric_ci(
    y_true: pd.Series | np.ndarray,
    y_prob: np.ndarray,
    *,
    n_bootstrap: int = 1000,
    confidence: float = 0.95,
    random_state: int = 42,
) -> dict[str, dict[str, float]]:
    """Compute percentile bootstrap confidence intervals for ROC-AUC, PR-AUC, and Brier score."""
    if n_bootstrap < 10:
        raise ValueError("n_bootstrap must be at least 10")
    if not (0.0 < confidence < 1.0):
        raise ValueError("confidence must be in (0, 1)")

    truth = np.asarray(y_true, dtype=int)
    probs = np.clip(np.asarray(y_prob, dtype=float), 1e-15, 1.0 - 1e-15)
    if truth.shape[0] != probs.shape[0] or truth.shape[0] == 0:
        raise ValueError("y_true and y_prob must have matching non-zero length")

    rng = np.random.default_rng(random_state)
    n = truth.shape[0]
    roc_samples: list[float] = []
    pr_samples: list[float] = []
    brier_samples: list[float] = []

    for _ in range(n_bootstrap):
        idx = rng.integers(0, n, size=n)
        y_b = truth[idx]
        p_b = probs[idx]
        brier_samples.append(float(brier_score_loss(y_b, p_b)))
        if np.unique(y_b).size == 2:
            roc_samples.append(float(roc_auc_score(y_b, p_b)))
            pr_samples.append(float(average_precision_score(y_b, p_b)))

    alpha = (1.0 - confidence) / 2.0
    low_q = alpha * 100.0
    high_q = (1.0 - alpha) * 100.0

    def _summarize(samples: list[float], point: float) -> dict[str, float]:
        if not samples:
            return {"point": round(point, 4), "ci_low": round(point, 4), "ci_high": round(point, 4)}
        arr = np.asarray(samples, dtype=float)
        return {
            "point": round(point, 4),
            "ci_low": round(float(np.percentile(arr, low_q)), 4),
            "ci_high": round(float(np.percentile(arr, high_q)), 4),
        }

    has_both = np.unique(truth).size == 2
    return {
        "roc_auc": _summarize(roc_samples, float(roc_auc_score(truth, probs)) if has_both else 0.5),
        "pr_auc": _summarize(pr_samples, float(average_precision_score(truth, probs)) if has_both else 0.0),
        "brier_score": _summarize(brier_samples, float(brier_score_loss(truth, probs))),
    }


def compare_feature_sets(model_name: str, results: Iterable[dict]) -> pd.DataFrame:
    rows = list(results)
    table = pd.DataFrame(rows)
    if "model" not in table.columns:
        table.insert(0, "model", model_name)
    return table[["model", "feature_set", "accuracy", "precision", "recall", "f1", "roc_auc"]]
