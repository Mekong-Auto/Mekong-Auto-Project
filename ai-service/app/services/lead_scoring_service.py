from __future__ import annotations

from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.api.schemas import FeatureFactor, LeadScoreExplainResponse, LeadScoreRequest, LeadScoreResponse
from app.config import MODEL_PATH, MODEL_VERSION, level_from_probability


class LeadScoringService:
    SOURCE_ALIASES = {
        "WEBSITE": "WEBSITE",
        "WEB": "WEBSITE",
        "WEB_PORTAL": "WEBSITE",
        "SHOWROOM": "SHOWROOM",
        "SHOWROOM_DIRECT": "SHOWROOM",
        "DEALERSHIP": "SHOWROOM",
        "FACEBOOK": "FACEBOOK",
        "FB": "FACEBOOK",
        "EVENT": "EVENT",
        "PHONE": "PHONE",
        "HOTLINE": "PHONE",
        "CALL": "PHONE",
        "REFERRAL": "REFERRAL",
        "REFERRED": "REFERRAL",
        "OTHER": "OTHER",
    }

    MODEL_ID_ALIASES = {
        "MODEL-A": 1,
        "MODEL A": 1,
        "A": 1,
        "COROLLA-CROSS": 1,
        "COROLLA CROSS": 1,
        "MODEL-B": 2,
        "MODEL B": 2,
        "B": 2,
        "COROLLA-ALTIS": 2,
        "COROLLA ALTIS": 2,
        "MODEL-C": 3,
        "MODEL C": 3,
        "C": 3,
        "HILUX": 3,
        "MODEL-D": 4,
        "MODEL D": 4,
        "D": 4,
        "CAMRY": 4,
        "MODEL-E": 5,
        "MODEL E": 5,
        "E": 5,
        "VIOS": 5,
        "MODEL-F": 6,
        "MODEL F": 6,
        "F": 6,
        "FORTUNER": 6,
        "MODEL-G": 7,
        "MODEL G": 7,
        "G": 7,
        "INNOVA-CROSS": 7,
        "INNOVA CROSS": 7,
        "MODEL-H": 8,
        "MODEL H": 8,
        "H": 8,
        "VELOZ-CROSS": 8,
        "VELOZ CROSS": 8,
    }

    SUPPORTED_MODEL_IDS = {1, 2, 3, 4, 5, 6, 7, 8}

    def __init__(self, model_path: str | None = None) -> None:
        self.model_path = model_path or str(MODEL_PATH)
        self.model = self._load_model()

    def _load_model(self) -> Any:
        try:
            model = joblib.load(self.model_path)
        except FileNotFoundError as exc:  # pragma: no cover - guarded at runtime
            raise RuntimeError(f"Model file not found at {self.model_path}") from exc
        except Exception as exc:  # pragma: no cover - guarded at runtime
            raise RuntimeError(f"Unable to load model from {self.model_path}: {exc}") from exc
        if not hasattr(model, "predict_proba"):
            raise RuntimeError("Loaded artifact is not a valid scikit-learn model with predict_proba")
        return model

    def _allowed_categories(self) -> dict[str, list[str]]:
        allowed: dict[str, list[str]] = {}
        pipeline = self.model
        preprocessor = pipeline.named_steps.get("preprocessor")
        if preprocessor is None:
            return allowed

        for _, transformer, columns in preprocessor.transformers_:
            if not hasattr(transformer, "named_steps"):
                continue
            onehot = transformer.named_steps.get("onehot")
            if onehot is None:
                continue
            for column_name, column_categories in zip(columns, onehot.categories_):
                allowed[str(column_name)] = [str(item) for item in column_categories]
        return allowed

    def _normalize_category(self, field_name: str, value: Any) -> Any:
        if value is None:
            return value

        raw_value = str(value).strip()
        if raw_value == "":
            return raw_value

        normalized = raw_value.upper()
        if field_name == "source":
            canonical = self.SOURCE_ALIASES.get(normalized)
            if canonical is not None:
                return canonical
        elif field_name == "interested_model_id":
            numeric = self.MODEL_ID_ALIASES.get(normalized)
            if numeric is not None:
                return numeric
            if raw_value.isascii() and raw_value.isdigit():
                return int(raw_value)
            return raw_value

        return normalized

    def _validate_payload(self, payload: LeadScoreRequest) -> tuple[str, int]:
        if not payload.lead_id or not payload.lead_id.strip():
            raise ValueError("lead_id is required")

        allowed_map = self._allowed_categories()

        source_raw = payload.source
        if source_raw is None or str(source_raw).strip() == "":
            raise ValueError("source is required")
        normalized_source = str(self._normalize_category("source", source_raw))
        allowed_sources = allowed_map.get("source")
        if allowed_sources is not None:
            if normalized_source.upper() not in {str(item).upper() for item in allowed_sources}:
                raise ValueError(f"Unknown category '{source_raw}' for source. Allowed: {allowed_sources}")

        model_raw = payload.interested_model_id
        if model_raw is None or str(model_raw).strip() == "":
            raise ValueError("interested_model_id is required")
        normalized_model = self._normalize_category("interested_model_id", model_raw)
        numeric_model_id = (
            normalized_model
            if isinstance(normalized_model, int) and not isinstance(normalized_model, bool)
            else None
        )
        if numeric_model_id not in self.SUPPORTED_MODEL_IDS:
            raise ValueError(
                f"Unknown category '{model_raw}' for interested_model_id. Allowed: 1, 2, 3, 4, 5, 6, 7, 8"
            )
        allowed_models = allowed_map.get("interested_model_id")
        if allowed_models is not None:
            allowed_model_ints = {int(item) for item in allowed_models if str(item).strip() not in {"", "nan"}}
            if numeric_model_id not in allowed_model_ints:
                raise ValueError(f"Unknown category '{model_raw}' for interested_model_id. Allowed: {allowed_models}")

        optional_numeric_fields = (
            "budget_min",
            "budget_max",
            "budget_ratio",
            "days_since_last_contact",
            "lead_age_days",
            "days_to_next_follow_up",
            "test_drive_count",
            "quotation_count",
        )
        for field_name in optional_numeric_fields:
            raw = getattr(payload, field_name)
            if raw is not None and not np.isfinite(float(raw)):
                raise ValueError(f"{field_name} must be a finite number")

        optional_binary_fields = (
            "has_test_drive",
            "has_quotation",
            "is_recent_contact",
            "is_follow_up_soon",
        )
        for field_name in optional_binary_fields:
            raw = getattr(payload, field_name)
            if raw is not None and int(raw) not in {0, 1}:
                raise ValueError(f"{field_name} must be 0 or 1")

        return normalized_source, numeric_model_id

    def _build_feature_row(self, payload: LeadScoreRequest, source: str, model_id: int) -> dict[str, Any]:
        budget_min = float(payload.budget_min) if payload.budget_min is not None else np.nan
        budget_max = float(payload.budget_max) if payload.budget_max is not None else np.nan
        if payload.budget_min is not None and payload.budget_max is not None:
            budget_ratio = 0.0 if budget_max == 0.0 else budget_min / budget_max
        elif payload.budget_ratio is not None:
            budget_ratio = float(payload.budget_ratio)
        else:
            budget_ratio = np.nan

        days_since_last_contact = (
            float(payload.days_since_last_contact) if payload.days_since_last_contact is not None else np.nan
        )
        lead_age_days = float(payload.lead_age_days) if payload.lead_age_days is not None else np.nan
        days_to_next_follow_up = (
            float(payload.days_to_next_follow_up) if payload.days_to_next_follow_up is not None else np.nan
        )

        if payload.has_test_drive is not None:
            has_test_drive = int(payload.has_test_drive)
        elif payload.test_drive_count is not None:
            has_test_drive = int(payload.test_drive_count > 0)
        else:
            has_test_drive = 0

        if payload.has_quotation is not None:
            has_quotation = int(payload.has_quotation)
        elif payload.quotation_count is not None:
            has_quotation = int(payload.quotation_count > 0)
        else:
            has_quotation = 0

        if payload.days_since_last_contact is not None:
            is_recent_contact = int(payload.days_since_last_contact <= 14)
        elif payload.is_recent_contact is not None:
            is_recent_contact = int(payload.is_recent_contact)
        else:
            is_recent_contact = 0

        if payload.days_to_next_follow_up is not None:
            is_follow_up_soon = int(payload.days_to_next_follow_up <= 7)
        elif payload.is_follow_up_soon is not None:
            is_follow_up_soon = int(payload.is_follow_up_soon)
        else:
            is_follow_up_soon = 0

        return {
            "source": source,
            "interested_model_id": model_id,
            "budget_min": budget_min,
            "budget_max": budget_max,
            "budget_ratio": budget_ratio,
            "days_since_last_contact": days_since_last_contact,
            "lead_age_days": lead_age_days,
            "days_to_next_follow_up": days_to_next_follow_up,
            "has_test_drive": has_test_drive,
            "has_quotation": has_quotation,
            "is_recent_contact": is_recent_contact,
            "is_follow_up_soon": is_follow_up_soon,
        }

    def predict(self, payload: LeadScoreRequest) -> LeadScoreResponse:
        source, model_id = self._validate_payload(payload)
        row = self._build_feature_row(payload, source, model_id)
        df = pd.DataFrame([row])
        probability = round(float(self.model.predict_proba(df)[0, 1]), 4)
        level = level_from_probability(probability)
        return LeadScoreResponse(
            lead_id=payload.lead_id,
            probability=probability,
            level=level,
            model_version=MODEL_VERSION,
        )

    def explain(self, payload: LeadScoreRequest, top_k: int = 5) -> LeadScoreExplainResponse:
        """Compute prediction plus deterministic single-batch counterfactual factor contributions."""
        source, model_id = self._validate_payload(payload)
        row = self._build_feature_row(payload, source, model_id)

        neutral_row = {
            "source": "__NEUTRAL__",
            "interested_model_id": -1,
            "budget_min": np.nan,
            "budget_max": np.nan,
            "budget_ratio": np.nan,
            "days_since_last_contact": np.nan,
            "lead_age_days": np.nan,
            "days_to_next_follow_up": np.nan,
            "has_test_drive": 0,
            "has_quotation": 0,
            "is_recent_contact": 0,
            "is_follow_up_soon": 0,
        }

        factor_specs: list[tuple[str, dict[str, Any], str]] = [
            (
                "has_test_drive",
                {**row, "has_test_drive": 0},
                "Khách đã hoàn tất lái thử" if row["has_test_drive"] == 1 else "Chưa ghi nhận lái thử",
            ),
            (
                "has_quotation",
                {**row, "has_quotation": 0},
                "Khách đã nhận báo giá" if row["has_quotation"] == 1 else "Chưa có báo giá",
            ),
            (
                "days_since_last_contact",
                {**row, "days_since_last_contact": np.nan, "is_recent_contact": 0},
                (
                    f"Liên hệ gần đây ({int(row['days_since_last_contact'])} ngày trước)"
                    if pd.notna(row["days_since_last_contact"]) and row["is_recent_contact"] == 1
                    else (
                        f"Lâu chưa liên hệ ({int(row['days_since_last_contact'])} ngày trước)"
                        if pd.notna(row["days_since_last_contact"])
                        else "Chưa có lịch sử liên hệ"
                    )
                ),
            ),
            (
                "days_to_next_follow_up",
                {**row, "days_to_next_follow_up": np.nan, "is_follow_up_soon": 0},
                (
                    f"Có lịch hẹn chăm sóc gần ({int(row['days_to_next_follow_up'])} ngày tới)"
                    if pd.notna(row["days_to_next_follow_up"]) and row["is_follow_up_soon"] == 1
                    else (
                        f"Lịch hẹn chăm sóc xa ({int(row['days_to_next_follow_up'])} ngày tới)"
                        if pd.notna(row["days_to_next_follow_up"])
                        else "Chưa có lịch hẹn tiếp theo"
                    )
                ),
            ),
            (
                "budget",
                {**row, "budget_min": np.nan, "budget_max": np.nan, "budget_ratio": np.nan},
                (
                    "Ngân sách rõ ràng cả cận dưới và cận trên"
                    if pd.notna(row["budget_min"]) and pd.notna(row["budget_max"])
                    else (
                        "Mới có một phần thông tin ngân sách"
                        if pd.notna(row["budget_min"]) or pd.notna(row["budget_max"])
                        else "Chưa cung cấp ngân sách"
                    )
                ),
            ),
            (
                "source",
                {**row, "source": "__NEUTRAL__"},
                f"Kênh tiếp cận: {source}",
            ),
            (
                "interested_model_id",
                {**row, "interested_model_id": -1},
                f"Dòng xe quan tâm: Model #{model_id}",
            ),
            (
                "lead_age_days",
                {**row, "lead_age_days": np.nan},
                (
                    f"Tuổi Lead: {int(row['lead_age_days'])} ngày"
                    if pd.notna(row["lead_age_days"])
                    else "Chưa xác định tuổi Lead"
                ),
            ),
        ]

        batch = pd.DataFrame([row, neutral_row, *(spec[1] for spec in factor_specs)])
        probs = self.model.predict_proba(batch)[:, 1]

        raw_prob = float(probs[0])
        probability = round(raw_prob, 4)
        base_probability = round(float(probs[1]), 4)
        level = level_from_probability(probability)

        factors: list[FeatureFactor] = []
        for idx, (feature_name, _, reason) in enumerate(factor_specs):
            delta = round(raw_prob - float(probs[idx + 2]), 4)
            if delta > 0.0005:
                direction = "positive"
            elif delta < -0.0005:
                direction = "negative"
            else:
                direction = "neutral"
            factors.append(
                FeatureFactor(
                    feature=feature_name,
                    direction=direction,
                    impact=delta,
                    reason=reason,
                )
            )

        factors.sort(key=lambda item: abs(item.impact), reverse=True)
        return LeadScoreExplainResponse(
            lead_id=payload.lead_id,
            probability=probability,
            level=level,
            model_version=MODEL_VERSION,
            base_probability=base_probability,
            top_factors=factors[: max(1, top_k)],
        )


def get_lead_scoring_service() -> LeadScoringService:
    return LeadScoringService()
