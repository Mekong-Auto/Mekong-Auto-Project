from __future__ import annotations

import numpy as np
import pandas as pd


IDENTIFIER_COLUMNS = ("lead_id", "customer_id", "assigned_sales_staff_id")
SUPPORTED_SOURCES = ("EVENT", "FACEBOOK", "OTHER", "PHONE", "REFERRAL", "SHOWROOM", "WEBSITE")
SUPPORTED_MODEL_IDS = (1, 2, 3, 4, 5, 6, 7, 8)
CATEGORICAL_FEATURES = ("source", "interested_model_id")
NUMERIC_FEATURES = (
    "budget_min",
    "budget_max",
    "budget_ratio",
    "days_since_last_contact",
    "lead_age_days",
    "days_to_next_follow_up",
    "has_test_drive",
    "has_quotation",
    "is_recent_contact",
    "is_follow_up_soon",
)
MODEL_FEATURE_COLUMNS = list(CATEGORICAL_FEATURES) + list(NUMERIC_FEATURES)
LEAKAGE_COLUMNS = frozenset(
    {
        "lead_status",
        "ai_score",
        "ai_classification",
        "signed_at",
        "contract_status",
        "paid_amount",
        "handover_date",
    }
)
OPTIONAL_BINARY_FEATURES = {
    "test_drive_count": "has_test_drive",
    "quotation_count": "has_quotation",
}


def safe_ratio(numerator: pd.Series, denominator: pd.Series, default: float = np.nan) -> pd.Series:
    """Calculate budget ratio while preserving missing values and guarding divide-by-zero."""
    num = pd.to_numeric(numerator, errors="coerce")
    den = pd.to_numeric(denominator, errors="coerce")
    valid = num.notna() & den.notna()
    result = pd.Series(np.nan, index=num.index, dtype=float)
    zero_den = valid & (den == 0)
    pos_den = valid & (den != 0)
    result.loc[zero_den] = 0.0 if np.isnan(default) else default
    result.loc[pos_den] = (num.loc[pos_den] / den.loc[pos_den]).astype(float)
    return result


def add_business_features(df: pd.DataFrame, reference_ts: pd.Timestamp | str | None = None) -> pd.DataFrame:
    """Create pre-scoring features from fields available at or before scoring_timestamp.

    Does not use post-scoring outcomes (`lead_status`, `ai_score`, `ai_classification`, `signed_at`).
    Preserves missing values for numeric fields so pipeline SimpleImputer handles them consistently.
    """
    if df is None or df.empty:
        return df.copy()

    frame = df.copy()

    for col in ["last_contact_date", "next_follow_up_date", "created_at", "updated_at", "scoring_timestamp"]:
        if col in frame.columns:
            frame[col] = pd.to_datetime(frame[col], errors="coerce")

    if reference_ts is not None:
        ref_series = pd.Series(pd.Timestamp(reference_ts), index=frame.index)
    elif "scoring_timestamp" in frame.columns:
        fallback_ts = pd.Timestamp.now().normalize()
        ref_series = frame["scoring_timestamp"].fillna(fallback_ts)
    else:
        ref_series = pd.Series(pd.Timestamp.now().normalize(), index=frame.index)

    if "last_contact_date" in frame.columns and "days_since_last_contact" not in frame.columns:
        raw_contact_days = (ref_series - frame["last_contact_date"]).dt.days
        # Future contact dates relative to scoring_timestamp become NaN (matching LeadRescoringService.java).
        frame["days_since_last_contact"] = raw_contact_days.where(raw_contact_days >= 0, np.nan)

    if "created_at" in frame.columns and "lead_age_days" not in frame.columns:
        frame["lead_age_days"] = (ref_series - frame["created_at"]).dt.days.clip(lower=0)

    if "next_follow_up_date" in frame.columns and "days_to_next_follow_up" not in frame.columns:
        raw_followup_days = (frame["next_follow_up_date"] - ref_series).dt.days
        # Overdue follow-up dates must NOT clamp to 0 (matching LeadRescoringService.java).
        frame["days_to_next_follow_up"] = raw_followup_days.where(raw_followup_days >= 0, np.nan)

    if {"budget_min", "budget_max"}.issubset(frame.columns):
        frame["budget_min"] = pd.to_numeric(frame["budget_min"], errors="coerce")
        frame["budget_max"] = pd.to_numeric(frame["budget_max"], errors="coerce")
        if "budget_ratio" not in frame.columns:
            frame["budget_ratio"] = safe_ratio(frame["budget_min"], frame["budget_max"])

    for source_col, target_col in OPTIONAL_BINARY_FEATURES.items():
        if target_col not in frame.columns:
            if source_col in frame.columns:
                frame[target_col] = (pd.to_numeric(frame[source_col], errors="coerce").fillna(0) > 0).astype(int)
            else:
                frame[target_col] = 0

    if "days_since_last_contact" in frame.columns and "is_recent_contact" not in frame.columns:
        days_contact = pd.to_numeric(frame["days_since_last_contact"], errors="coerce")
        frame["is_recent_contact"] = (days_contact.notna() & (days_contact <= 14)).astype(int)

    if "days_to_next_follow_up" in frame.columns and "is_follow_up_soon" not in frame.columns:
        days_follow = pd.to_numeric(frame["days_to_next_follow_up"], errors="coerce")
        frame["is_follow_up_soon"] = (days_follow.notna() & (days_follow <= 7)).astype(int)

    if "source" in frame.columns:
        frame["source"] = frame["source"].astype(str).str.strip().str.upper()

    if "interested_model_id" in frame.columns:
        numeric_ids = pd.to_numeric(frame["interested_model_id"], errors="coerce")
        if numeric_ids.notna().all():
            frame["interested_model_id"] = numeric_ids.astype(int)
        else:
            frame["interested_model_id"] = numeric_ids.apply(lambda v: int(v) if pd.notna(v) else np.nan)

    return frame


def get_model_feature_columns(df: pd.DataFrame) -> list[str]:
    """Return strictly leak-free feature columns known at scoring time."""
    return [col for col in MODEL_FEATURE_COLUMNS if col in df.columns and col not in LEAKAGE_COLUMNS]


def build_training_frame(leads_df: pd.DataFrame, contracts_df: pd.DataFrame | None = None) -> pd.DataFrame:
    """Prepare a leak-free DataFrame with target `converted` derived strictly from signed_at IS NOT NULL."""
    frame = add_business_features(leads_df)

    if contracts_df is not None and "lead_id" in contracts_df.columns and "lead_id" in frame.columns:
        if "signed_at" not in contracts_df.columns:
            raise ValueError("contracts_df must include signed_at to determine converted target")
        signed_timestamps = pd.to_datetime(contracts_df["signed_at"], errors="coerce")
        signed_lead_ids = contracts_df.loc[signed_timestamps.notna(), "lead_id"]
        frame["converted"] = frame["lead_id"].isin(signed_lead_ids).astype(int)
    elif "converted" not in frame.columns:
        raise ValueError("converted target column is missing. Provide contracts_df or ensure it already exists.")

    drop_cols = [col for col in (*IDENTIFIER_COLUMNS, *LEAKAGE_COLUMNS) if col in frame.columns]
    if drop_cols:
        frame = frame.drop(columns=drop_cols)

    return frame
