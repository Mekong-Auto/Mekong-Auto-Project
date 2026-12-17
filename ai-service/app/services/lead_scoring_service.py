from __future__ import annotations

from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.api.schemas import LeadScoreRequest, LeadScoreResponse
from app.config import MODEL_PATH, MODEL_VERSION, level_from_probability


class LeadScoringService:
    SOURCE_ALIASES = {
        "WEBSITE": "WEBSITE",
        "WEB": "WEBSITE",
        "SHOWROOM": "SHOWROOM",
        "DEALERSHIP": "SHOWROOM",
        "EVENT": "EVENT",
        "PHONE": "PHONE",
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
        "MODEL-B": 2,
        "MODEL B": 2,
        "B": 2,
        "COROLLA-ALTIS": 2,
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

    LEAD_STATUS_ALIASES = {
        "NEW": "NEW",
        "QUALIFIED": "NEW",
        "CONTACTED": "CONTACTED",
        "NEGOTIATING": "NEGOTIATING",
        "TEST_DRIVE": "TEST_DRIVEN",
        "TEST_DRIVEN": "TEST_DRIVEN",
        "WON": "WON",
        "LOST": "LOST",
    }

    AI_CLASSIFICATION_ALIASES = {
        "HIGH": "HOT",
        "HOT": "HOT",
        "MEDIUM": "WARM",
        "WARM": "WARM",
        "LOW": "COLD",
        "COLD": "COLD",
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
            try:
                return int(raw_value)
            except ValueError:
                return raw_value
        elif field_name == "lead_status":
            canonical = self.LEAD_STATUS_ALIASES.get(normalized)
            if canonical is not None:
                return canonical
            return normalized
        elif field_name == "ai_classification":
            canonical = self.AI_CLASSIFICATION_ALIASES.get(normalized)
            if canonical is not None:
                return canonical
            return normalized

        return normalized

    def _validate_payload(self, payload: LeadScoreRequest) -> None:
        if not payload.lead_id or not payload.lead_id.strip():
            raise ValueError("lead_id is required")

        for field_name in ["source", "interested_model_id", "lead_status", "ai_classification"]:
            value = getattr(payload, field_name)
            if value is None or str(value).strip() == "":
                raise ValueError(f"{field_name} is required")
            normalized = self._normalize_category(field_name, value)
            if field_name == "interested_model_id":
                try:
                    numeric_model_id = int(normalized)
                except (TypeError, ValueError):
                    numeric_model_id = None
                if numeric_model_id not in self.SUPPORTED_MODEL_IDS:
                    raise ValueError(
                        f"Unknown category '{value}' for interested_model_id. Allowed: 1, 2, 3, 4, 5, 6, 7, 8"
                    )
            allowed = self._allowed_categories().get(field_name)
            if allowed is not None:
                allowed_set = {str(item).upper() for item in allowed}
                if field_name == "interested_model_id":
                    if normalized not in {int(item) for item in allowed if str(item).strip() not in {"", "nan"}}:
                        raise ValueError(f"Unknown category '{value}' for {field_name}. Allowed: {allowed}")
                else:
                    if str(normalized).upper() not in allowed_set:
                        raise ValueError(f"Unknown category '{value}' for {field_name}. Allowed: {allowed}")

        numeric_fields = [
            "budget_min",
            "budget_max",
            "budget_ratio",
            "ai_score",
            "days_since_last_contact",
            "lead_age_days",
            "days_to_next_follow_up",
        ]
        for field_name in numeric_fields:
            value = float(getattr(payload, field_name))
            if not np.isfinite(value):
                raise ValueError(f"{field_name} must be a finite number")

        binary_fields = [
            "has_test_drive",
            "has_quotation",
            "is_recent_contact",
            "is_follow_up_soon",
        ]
        for field_name in binary_fields:
            value = int(getattr(payload, field_name))
            if value not in {0, 1}:
                raise ValueError(f"{field_name} must be 0 or 1")

    def predict(self, payload: LeadScoreRequest) -> LeadScoreResponse:
        self._validate_payload(payload)
        row = payload.model_dump()
        for field_name in ["source", "interested_model_id", "lead_status", "ai_classification"]:
            row[field_name] = self._normalize_category(field_name, row[field_name])
        df = pd.DataFrame([row])
        probability = float(self.model.predict_proba(df)[0, 1])
        level = level_from_probability(probability)
        return LeadScoreResponse(
            lead_id=payload.lead_id,
            probability=round(probability, 4),
            level=level,
            model_version=MODEL_VERSION,
        )


def get_lead_scoring_service() -> LeadScoringService:
    return LeadScoringService()
