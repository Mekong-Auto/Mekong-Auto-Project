"""Request and response schemas for the AI Parts Assistant API."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, field_validator

MAX_MESSAGE_LENGTH = 2000
MAX_CONVERSATION_ID_LENGTH = 128


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(..., min_length=1, max_length=MAX_MESSAGE_LENGTH)
    conversation_id: str | None = Field(default=None, max_length=MAX_CONVERSATION_ID_LENGTH)

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("message cannot be blank")
        return normalized

    @field_validator("conversation_id")
    @classmethod
    def validate_conversation_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized or any(ord(char) < 32 or ord(char) == 127 for char in normalized):
            raise ValueError("conversation_id must be a non-empty printable string")
        return normalized


class ChatResponse(BaseModel):
    conversation_id: str
    answer: str
    status: str
    tools_used: list[str] = Field(default_factory=list)


class HealthResponse(BaseModel):
    status: str
    enabled: bool
    llm_configured: bool = False
    state_backend: str = "memory"
