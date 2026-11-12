from __future__ import annotations

from typing import Iterable, Sequence

import numpy as np
import pandas as pd


IDENTIFIER_COLUMNS = ["lead_id", "customer_id", "assigned_sales_staff_id"]
OPTIONAL_BINARY_FEATURES = {
    "test_drive_count": "has_test_drive",
    "quotation_count": "has_quotation",
}


def safe_ratio(numerator: pd.Series, denominator: pd.Series, default: float = 0.0) -> pd.Series:
    """Calculate a ratio while guarding against divide-by-zero and missing values."""
    numerator = pd.to_numeric(numerator, errors="coerce").fillna(0.0)
    denominator = pd.to_numeric(denominator, errors="coerce").fillna(0.0)
    result = np.where(denominator != 0, numerator / denominator, default)
    return pd.Series(result, index=numerator.index, dtype=float)


def add_business_features(df: pd.DataFrame, reference_ts: pd.Timestamp | str | None = None) -> pd.DataFrame:
    """Create features that are known at the time a lead is scored.

    This function is intentionally conservative: it only derives features from fields
    already available in the Sales schema or from optional historical counters when
    those columns exist.
    """
    if df is None or df.empty:
        return df.copy()

    frame = df.copy()
    ref_ts = pd.Timestamp(reference_ts) if reference_ts is not None else pd.Timestamp.now().normalize()

    for col in ["last_contact_date", "next_follow_up_date", "created_at", "updated_at"]:
        if col in frame.columns:
            frame[col] = pd.to_datetime(frame[col], errors="coerce")

    if "last_contact_date" in frame.columns:
        frame["days_since_last_contact"] = (ref_ts - frame["last_contact_date"]).dt.days.clip(lower=0)

    if {"created_at", "last_contact_date"}.issubset(frame.columns):
        frame["lead_age_days"] = (frame["last_contact_date"] - frame["created_at"]).dt.days.clip(lower=0)

    if {"last_contact_date", "next_follow_up_date"}.issubset(frame.columns):
        frame["days_to_next_follow_up"] = (frame["next_follow_up_date"] - frame["last_contact_date"]).dt.days.fillna(0)

    if {"budget_min", "budget_max"}.issubset(frame.columns):
        budget_min = pd.to_numeric(frame["budget_min"], errors="coerce").fillna(0.0)
        budget_max = pd.to_numeric(frame["budget_max"], errors="coerce").fillna(0.0)
        frame["budget_ratio"] = safe_ratio(budget_min, budget_max, default=0.0)
        frame["budget_gap"] = (budget_max - budget_min).clip(lower=0)

    for source_col, target_col in OPTIONAL_BINARY_FEATURES.items():
        if source_col in frame.columns:
            frame[target_col] = (
                pd.to_numeric(frame[source_col], errors="coerce").fillna(0) > 0
            ).astype(int)

    if "has_test_drive" not in frame.columns and "lead_status" in frame.columns:
        frame["has_test_drive"] = (
            frame["lead_status"].astype(str).str.upper().eq("TEST_DRIVEN")
            | frame["lead_status"].astype(str).str.upper().eq("TEST_DRIVE")
        ).astype(int)

    if "has_quotation" not in frame.columns and "lead_status" in frame.columns:
        frame["has_quotation"] = (
            frame["lead_status"].astype(str).str.upper().isin({"NEGOTIATING", "TEST_DRIVEN", "TEST_DRIVE", "WON"})
        ).astype(int)

    # Calibrated optional features when historical activity columns are available.
    if "days_since_last_contact" in frame.columns:
        frame["is_recent_contact"] = (frame["days_since_last_contact"] <= 14).astype(int)
    if "days_to_next_follow_up" in frame.columns:
        frame["is_follow_up_soon"] = (frame["days_to_next_follow_up"] <= 7).astype(int)

    return frame


def get_model_feature_columns(df: pd.DataFrame) -> list[str]:
    """Return the feature columns that are safe and known at scoring time."""
    base_columns = [
        "source",
        "interested_model_id",
        "budget_min",
        "budget_max",
        "lead_status",
        "ai_score",
        "ai_classification",
        "budget_ratio",
        "days_since_last_contact",
        "lead_age_days",
        "days_to_next_follow_up",
    ]

    optional_columns = [
        "has_test_drive",
        "has_quotation",
        "is_recent_contact",
        "is_follow_up_soon",
    ]

    available = [col for col in base_columns + optional_columns if col in df.columns]
    return available


def build_training_frame(leads_df: pd.DataFrame, contracts_df: pd.DataFrame | None = None) -> pd.DataFrame:
    """Prepare a model-ready DataFrame and create the target label from signed contracts."""
    frame = add_business_features(leads_df)

    if contracts_df is not None and "lead_id" in contracts_df.columns and "lead_id" in frame.columns:
        frame["converted"] = frame["lead_id"].isin(contracts_df["lead_id"]).astype(int)
    elif "converted" not in frame.columns:
        raise ValueError("converted target column is missing. Provide contracts_df or ensure it already exists.")

    for col in IDENTIFIER_COLUMNS:
        if col in frame.columns:
            frame = frame.drop(columns=[col])

    return frame
