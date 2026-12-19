"""HTTP router for the AI Parts Assistant."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.parts_assistant.api.schemas import ChatRequest, ChatResponse, HealthResponse
from app.parts_assistant.config import PartsAssistantSettings, load_settings
from app.parts_assistant.services.orchestrator import PartsAssistantOrchestrator

router = APIRouter(prefix="/api/v1/ai/parts-assistant", tags=["parts-assistant"])

FEATURE_DISABLED_DETAIL = "AI Parts Assistant is disabled"


def get_settings() -> PartsAssistantSettings:
    return load_settings()


def get_orchestrator(settings: PartsAssistantSettings = Depends(get_settings)) -> PartsAssistantOrchestrator:
    return PartsAssistantOrchestrator(settings)


@router.get("/health", response_model=HealthResponse)
def health(settings: PartsAssistantSettings = Depends(get_settings)) -> HealthResponse:
    return HealthResponse(status="UP", enabled=settings.enabled)


@router.post("/chat", response_model=ChatResponse)
async def chat(
    request: ChatRequest,
    settings: PartsAssistantSettings = Depends(get_settings),
    orchestrator: PartsAssistantOrchestrator = Depends(get_orchestrator),
) -> ChatResponse:
    if not settings.enabled:
        raise HTTPException(status_code=503, detail=FEATURE_DISABLED_DETAIL)
    return await orchestrator.chat(request.message, request.conversation_id)
