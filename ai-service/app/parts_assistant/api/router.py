"""HTTP router for the AI Parts Assistant."""

from __future__ import annotations

from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, Header, HTTPException

from app.parts_assistant.api.schemas import ChatRequest, ChatResponse, HealthResponse
from app.parts_assistant.clients.parts_client import PartsApiClient
from app.parts_assistant.config import PartsAssistantSettings, load_settings
from app.parts_assistant.llm.provider import OpenAIProvider
from app.parts_assistant.services.memory import ConversationMemoryStore
from app.parts_assistant.services.orchestrator import PartsAssistantOrchestrator
from app.parts_assistant.tools.parts_tools import build_parts_tool_registry

router = APIRouter(prefix="/api/v1/ai/parts-assistant", tags=["parts-assistant"])

FEATURE_DISABLED_DETAIL = "AI Parts Assistant is disabled"
_default_memory_store = ConversationMemoryStore()


def get_settings() -> PartsAssistantSettings:
    return load_settings()


def get_conversation_store() -> ConversationMemoryStore:
    return _default_memory_store


def require_enabled(settings: PartsAssistantSettings = Depends(get_settings)) -> PartsAssistantSettings:
    if not settings.enabled:
        raise HTTPException(status_code=503, detail=FEATURE_DISABLED_DETAIL)
    return settings


async def get_orchestrator(
    settings: PartsAssistantSettings = Depends(require_enabled),
    memory: ConversationMemoryStore = Depends(get_conversation_store),
) -> AsyncIterator[PartsAssistantOrchestrator]:
    async with PartsApiClient.from_settings(settings) as parts_client:
        registry = build_parts_tool_registry(parts_client)
        if settings.openai_api_key and settings.openai_model:
            async with OpenAIProvider.from_settings(settings) as llm_provider:
                yield PartsAssistantOrchestrator(
                    settings,
                    tool_registry=registry,
                    memory=memory,
                    llm_provider=llm_provider,
                )
        else:
            yield PartsAssistantOrchestrator(settings, tool_registry=registry, memory=memory)


@router.get("/health", response_model=HealthResponse)
def health(settings: PartsAssistantSettings = Depends(get_settings)) -> HealthResponse:
    return HealthResponse(status="UP", enabled=settings.enabled)


@router.post("/chat", response_model=ChatResponse)
async def chat(
    request: ChatRequest,
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    orchestrator: PartsAssistantOrchestrator = Depends(get_orchestrator),
) -> ChatResponse:
    return await orchestrator.chat(
        request.message,
        request.conversation_id,
        access_token=authorization,
        user_id=x_user_id,
    )
