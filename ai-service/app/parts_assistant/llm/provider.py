"""Skeleton OpenAI provider for the AI Parts Assistant."""

from __future__ import annotations

from app.parts_assistant.config import PartsAssistantSettings


class OpenAIProvider:
    def __init__(self, settings: PartsAssistantSettings) -> None:
        self._settings = settings

    @property
    def is_configured(self) -> bool:
        return bool(self._settings.openai_api_key and self._settings.openai_model)

    async def generate_reply(self, messages: list[dict[str, str]]) -> str:
        raise NotImplementedError("OpenAI API integration is not implemented yet")
