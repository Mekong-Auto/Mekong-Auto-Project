"""Configuration for the AI Parts Assistant module."""

from __future__ import annotations

import os
from urllib.parse import urlsplit

from pydantic import BaseModel, Field, field_validator

DEFAULT_PARTS_SERVICE_URL = "http://localhost:8085"
TRUTHY_VALUES = frozenset({"1", "true", "yes", "on"})
ALLOWED_URL_SCHEMES = frozenset({"http", "https"})


def _env_flag(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in TRUTHY_VALUES


def _env_value(name: str, default: str) -> str:
    raw = os.getenv(name)
    if raw is None:
        return default
    stripped = raw.strip()
    return stripped or default


def _env_optional(name: str) -> str | None:
    raw = os.getenv(name)
    if raw is None:
        return None
    stripped = raw.strip()
    return stripped or None


class PartsAssistantSettings(BaseModel):
    enabled: bool = False
    parts_service_url: str = Field(default=DEFAULT_PARTS_SERVICE_URL, min_length=1)
    openai_api_key: str | None = None
    openai_model: str | None = None
    conversation_ttl_seconds: int = Field(default=1800, ge=1)
    max_conversation_messages: int = Field(default=20, ge=1)
    parts_api_timeout_seconds: float = Field(default=10.0, gt=0)

    @field_validator("parts_service_url")
    @classmethod
    def validate_parts_service_url(cls, value: str) -> str:
        normalized = value.strip()
        parsed = urlsplit(normalized)
        if parsed.scheme not in ALLOWED_URL_SCHEMES or not parsed.netloc or parsed.query or parsed.fragment:
            raise ValueError("parts_service_url must be a valid http or https URL")
        return normalized

    @classmethod
    def from_env(cls) -> "PartsAssistantSettings":
        return cls(
            enabled=_env_flag("PARTS_ASSISTANT_ENABLED"),
            parts_service_url=_env_value("PARTS_SERVICE_URL", DEFAULT_PARTS_SERVICE_URL),
            openai_api_key=_env_optional("OPENAI_API_KEY"),
            openai_model=_env_optional("OPENAI_MODEL"),
            conversation_ttl_seconds=int(_env_value("CONVERSATION_TTL_SECONDS", "1800")),
            max_conversation_messages=int(_env_value("MAX_CONVERSATION_MESSAGES", "20")),
            parts_api_timeout_seconds=float(_env_value("PARTS_API_TIMEOUT_SECONDS", "10")),
        )


def load_settings() -> PartsAssistantSettings:
    return PartsAssistantSettings.from_env()
