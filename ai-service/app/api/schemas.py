from __future__ import annotations

import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator, model_validator


def _parse_finite_float(value: object) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise ValueError("Field must be a valid number")
    try:
        normalized = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError("Field must be a valid number") from exc
    if not math.isfinite(normalized):
        raise ValueError("Field must be a finite number")
    return normalized


class LeadScoreRequest(BaseModel):
    """Lead scoring request (v2 clean schema, backward-compatible with v1 extra fields).

    Legacy leakage fields (`lead_status`, `ai_score`, `ai_classification`) are ignored
    when sent by v1 callers and are never passed to the ML pipeline.
    """

    model_config = ConfigDict(extra="ignore")

    lead_id: str = Field(..., min_length=1)
    source: str = Field(..., min_length=1)
    interested_model_id: str | int
    budget_min: float | None = Field(default=None, ge=0)
    budget_max: float | None = Field(default=None, ge=0)
    budget_ratio: float | None = Field(default=None, ge=0, le=1)
    days_since_last_contact: int | None = Field(default=None, ge=0)
    lead_age_days: int | None = Field(default=None, ge=0)
    days_to_next_follow_up: int | None = Field(default=None, ge=0)
    test_drive_count: int | None = Field(default=None, ge=0)
    quotation_count: int | None = Field(default=None, ge=0)
    has_test_drive: int | None = Field(default=None, ge=0, le=1)
    has_quotation: int | None = Field(default=None, ge=0, le=1)
    is_recent_contact: int | None = Field(default=None, ge=0, le=1)
    is_follow_up_soon: int | None = Field(default=None, ge=0, le=1)

    @field_validator("budget_min", "budget_max", "budget_ratio", mode="before")
    @classmethod
    def validate_optional_non_negative_float(cls, value: object) -> float | None:
        if value is None:
            return None
        return _parse_finite_float(value)

    @field_validator(
        "days_since_last_contact",
        "lead_age_days",
        "days_to_next_follow_up",
        "test_drive_count",
        "quotation_count",
        "has_test_drive",
        "has_quotation",
        "is_recent_contact",
        "is_follow_up_soon",
        mode="before",
    )
    @classmethod
    def reject_bool_for_integers(cls, value: object) -> object:
        if isinstance(value, bool):
            raise ValueError("Field must be an integer, not a boolean")
        return value

    @field_validator("lead_id", "source")
    @classmethod
    def validate_required_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Field cannot be empty")
        return normalized

    @field_validator("interested_model_id", mode="before")
    @classmethod
    def validate_model_id(cls, value: object) -> str:
        if isinstance(value, bool) or not isinstance(value, (str, int)):
            raise ValueError("interested_model_id must be a string or integer")
        normalized = str(value).strip()
        if not normalized:
            raise ValueError("interested_model_id cannot be empty")
        return normalized

    @model_validator(mode="after")
    def validate_budget_range(self) -> "LeadScoreRequest":
        if self.budget_min is not None and self.budget_max is not None and self.budget_min > self.budget_max:
            raise ValueError("budget_min cannot be greater than budget_max")
        return self


class LegacyLeadScoreRequest(BaseModel):
    """Validated request schema for the legacy /api/v1/ai/lead-scoring endpoint."""

    model_config = ConfigDict(extra="ignore")

    lead_id: str | None = None
    budget_range: float = Field(default=0.0, ge=0)
    interaction_count: int = Field(default=0, ge=0)
    days_since_last_contact: int = Field(default=0, ge=0)
    test_drive_completed: bool = False
    has_trade_in_car: bool = False

    @field_validator("budget_range", mode="before")
    @classmethod
    def validate_legacy_budget_range(cls, value: object) -> float:
        return _parse_finite_float(value)

    @field_validator("interaction_count", "days_since_last_contact", mode="before")
    @classmethod
    def reject_bool_for_legacy_integers(cls, value: object) -> object:
        if isinstance(value, bool):
            raise ValueError("Field must be an integer, not a boolean")
        return value

    @field_validator("lead_id", mode="before")
    @classmethod
    def normalize_legacy_lead_id(cls, value: object) -> str | None:
        if value is None:
            return None
        if isinstance(value, bool) or not isinstance(value, (str, int)):
            raise ValueError("lead_id must be a string")
        normalized = str(value).strip()
        return normalized or None


class LeadScoreResponse(BaseModel):
    lead_id: str
    probability: float
    level: Literal["HOT", "WARM", "COLD"]
    model_version: str

    @computed_field
    @property
    def segment(self) -> str:
        return self.level.title()
