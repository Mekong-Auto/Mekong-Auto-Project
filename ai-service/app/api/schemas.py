from __future__ import annotations

import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator, model_validator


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
    budget_ratio: float | None = Field(default=None, ge=0)
    days_since_last_contact: int | None = Field(default=None, ge=0)
    lead_age_days: int | None = Field(default=None, ge=0)
    days_to_next_follow_up: int | None = Field(default=None, ge=0)
    test_drive_count: int | None = Field(default=None, ge=0)
    quotation_count: int | None = Field(default=None, ge=0)
    has_test_drive: int | None = Field(default=None, ge=0, le=1)
    has_quotation: int | None = Field(default=None, ge=0, le=1)
    is_recent_contact: int | None = Field(default=None, ge=0, le=1)
    is_follow_up_soon: int | None = Field(default=None, ge=0, le=1)

    @field_validator("budget_min", "budget_max", "budget_ratio")
    @classmethod
    def validate_optional_non_negative_float(cls, value: float | None) -> float | None:
        if value is None:
            return None
        if isinstance(value, bool):
            raise ValueError("Field must be a valid number")
        normalized = float(value)
        if not math.isfinite(normalized):
            raise ValueError("Field must be a finite number")
        return normalized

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


class LeadScoreResponse(BaseModel):
    lead_id: str
    probability: float
    level: Literal["HOT", "WARM", "COLD"]
    model_version: str

    @computed_field
    @property
    def segment(self) -> str:
        return self.level.title()
