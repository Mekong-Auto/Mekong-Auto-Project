"""Configuration for the AI Parts Assistant module."""

from __future__ import annotations

import os
from urllib.parse import urlsplit

from pydantic import BaseModel, Field, field_validator

DEFAULT_PARTS_SERVICE_URL = "http://localhost:8085"
DEFAULT_OPENAI_BASE_URL = "https://api.groq.com/openai/v1"
DEFAULT_OPENAI_TIMEOUT_SECONDS = 30.0
DEFAULT_MAX_TOOL_ITERATIONS = 5
DEFAULT_RATE_LIMIT_PER_MINUTE = 20
TRUTHY_VALUES = frozenset({"1", "true", "yes", "on"})
FALSY_VALUES = frozenset({"0", "false", "no", "off"})
AUTO_VALUES = frozenset({"auto"})
ALLOWED_URL_SCHEMES = frozenset({"http", "https"})
ALLOWED_REDIS_SCHEMES = frozenset({"redis", "rediss"})
DEFAULT_REDIS_SOCKET_TIMEOUT_SECONDS = 1.0


def _resolve_enabled(name: str, *, llm_configured: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return llm_configured
    normalized = raw.strip().lower()
    if not normalized or normalized in AUTO_VALUES:
        return llm_configured
    if normalized in TRUTHY_VALUES:
        return True
    if normalized in FALSY_VALUES:
        return False
    return False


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
    openai_base_url: str = Field(default=DEFAULT_OPENAI_BASE_URL, min_length=1)
    openai_timeout_seconds: float = Field(default=DEFAULT_OPENAI_TIMEOUT_SECONDS, gt=0)
    max_tool_iterations: int = Field(default=DEFAULT_MAX_TOOL_ITERATIONS, ge=1, le=10)
    rate_limit_per_minute: int = Field(default=DEFAULT_RATE_LIMIT_PER_MINUTE, ge=1)
    conversation_ttl_seconds: int = Field(default=1800, ge=1)
    max_conversation_messages: int = Field(default=20, ge=1)
    parts_api_timeout_seconds: float = Field(default=10.0, gt=0)
    redis_url: str | None = None
    redis_socket_timeout_seconds: float = Field(default=DEFAULT_REDIS_SOCKET_TIMEOUT_SECONDS, gt=0)

    @field_validator("parts_service_url", "openai_base_url")
    @classmethod
    def validate_http_url(cls, value: str) -> str:
        normalized = value.strip()
        parsed = urlsplit(normalized)
        if parsed.scheme not in ALLOWED_URL_SCHEMES or not parsed.netloc or parsed.query or parsed.fragment:
            raise ValueError("URL must be a valid http or https URL")
        return normalized

    @field_validator("redis_url")
    @classmethod
    def validate_redis_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if any(ord(ch) < 32 or ord(ch) == 127 for ch in value):
            raise ValueError("Redis URL must not contain control characters")
        normalized = value.strip()
        if not normalized:
            return None
        parsed = urlsplit(normalized)
        if parsed.scheme not in ALLOWED_REDIS_SCHEMES or not parsed.hostname:
            raise ValueError("Redis URL must use redis:// or rediss:// with a valid host")
        return normalized

    @property
    def llm_configured(self) -> bool:
        return bool(self.openai_api_key and self.openai_model)

    @classmethod
    def from_env(cls) -> "PartsAssistantSettings":
        openai_api_key = _env_optional("OPENAI_API_KEY")
        openai_model = _env_optional("OPENAI_MODEL")
        llm_configured = bool(openai_api_key and openai_model)
        return cls(
            enabled=_resolve_enabled("PARTS_ASSISTANT_ENABLED", llm_configured=llm_configured),
            parts_service_url=_env_value("PARTS_SERVICE_URL", DEFAULT_PARTS_SERVICE_URL),
            openai_api_key=openai_api_key,
            openai_model=openai_model,
            openai_base_url=_env_value("OPENAI_BASE_URL", DEFAULT_OPENAI_BASE_URL),
            openai_timeout_seconds=float(_env_value("OPENAI_TIMEOUT_SECONDS", str(DEFAULT_OPENAI_TIMEOUT_SECONDS))),
            max_tool_iterations=int(_env_value("PARTS_ASSISTANT_MAX_TOOL_ITERATIONS", str(DEFAULT_MAX_TOOL_ITERATIONS))),
            rate_limit_per_minute=int(
                _env_value("PARTS_ASSISTANT_RATE_LIMIT_PER_MINUTE", str(DEFAULT_RATE_LIMIT_PER_MINUTE))
            ),
            conversation_ttl_seconds=int(_env_value("CONVERSATION_TTL_SECONDS", "1800")),
            max_conversation_messages=int(_env_value("MAX_CONVERSATION_MESSAGES", "20")),
            parts_api_timeout_seconds=float(_env_value("PARTS_API_TIMEOUT_SECONDS", "10")),
            redis_url=_env_optional("PARTS_ASSISTANT_REDIS_URL") or _env_optional("REDIS_URL"),
            redis_socket_timeout_seconds=float(
                _env_value("PARTS_ASSISTANT_REDIS_TIMEOUT_SECONDS", str(DEFAULT_REDIS_SOCKET_TIMEOUT_SECONDS))
            ),
        )


def load_settings() -> PartsAssistantSettings:
    return PartsAssistantSettings.from_env()
