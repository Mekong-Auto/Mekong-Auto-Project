from __future__ import annotations

import math
from typing import Literal

from pydantic import BaseModel, Field, computed_field, field_validator, model_validator


class LeadScoreRequest(BaseModel):
    lead_id: str = Field(..., min_length=1)
    source: str = Field(..., min_length=1)
    interested_model_id: str = Field(..., min_length=1)
    budget_min: float = Field(..., ge=0)
    budget_max: float = Field(..., ge=0)
    lead_status: str = Field(..., min_length=1)
    ai_score: float = Field(..., ge=0, le=100)
    ai_classification: str = Field(..., min_length=1)
    budget_ratio: float = Field(..., ge=0)
    days_since_last_contact: int = Field(..., ge=0)
    lead_age_days: int = Field(..., ge=0)
    days_to_next_follow_up: int = Field(..., ge=0)
    has_test_drive: int = Field(..., ge=0, le=1)
    has_quotation: int = Field(..., ge=0, le=1)
    is_recent_contact: int = Field(..., ge=0, le=1)
    is_follow_up_soon: int = Field(..., ge=0, le=1)

    @field_validator("budget_min", "budget_max", "budget_ratio", "ai_score")
    @classmethod
    def validate_non_negative_float(cls, value: float) -> float:
        if value is None:
            raise ValueError("Field must be a valid number")
        normalized = float(value)
        if not math.isfinite(normalized):
            raise ValueError("Field must be a finite number")
        return normalized

    @field_validator("source", "interested_model_id", "lead_status", "ai_classification")
    @classmethod
    def validate_category_fields(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Category value cannot be empty")
        return normalized

    @model_validator(mode="after")
    def validate_budget_range(self) -> "LeadScoreRequest":
        if self.budget_min > self.budget_max:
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
