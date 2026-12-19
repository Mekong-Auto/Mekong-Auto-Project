"""Conversation orchestration skeleton for the AI Parts Assistant."""

from __future__ import annotations

from uuid import uuid4

from app.parts_assistant.api.schemas import ChatResponse
from app.parts_assistant.config import PartsAssistantSettings

PLACEHOLDER_ANSWER = (
    "AI Parts Assistant skeleton is active. LLM and Parts Backend integration is not implemented yet."
)
PLACEHOLDER_STATUS = "placeholder"


class PartsAssistantOrchestrator:
    def __init__(self, settings: PartsAssistantSettings) -> None:
        self._settings = settings

    async def chat(self, message: str, conversation_id: str | None = None) -> ChatResponse:
        return ChatResponse(
            conversation_id=conversation_id or str(uuid4()),
            answer=PLACEHOLDER_ANSWER,
            status=PLACEHOLDER_STATUS,
        )
