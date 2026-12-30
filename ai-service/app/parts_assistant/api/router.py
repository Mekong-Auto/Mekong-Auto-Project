"""HTTP router for the AI Parts Assistant."""

from __future__ import annotations

from collections.abc import AsyncIterator
import logging
import threading
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException

from app.parts_assistant.api.schemas import ChatRequest, ChatResponse, HealthResponse
from app.parts_assistant.clients.parts_client import PartsApiClient
from app.parts_assistant.config import PartsAssistantSettings, load_settings
from app.parts_assistant.llm.provider import OpenAIProvider
from app.parts_assistant.services.memory import (
    ConversationMemoryStore,
    RedisConversationMemoryStore,
    derive_owner_key,
)
from app.parts_assistant.services.orchestrator import PartsAssistantOrchestrator
from app.parts_assistant.services.rate_limiter import (
    RedisSlidingWindowRateLimiter,
    SlidingWindowRateLimiter,
)
from app.parts_assistant.tools.parts_tools import build_parts_tool_registry

logger = logging.getLogger(__name__)

ALLOWED_PARTS_ASSISTANT_ROLES: frozenset[str] = frozenset(
    {
        "WAREHOUSE_STAFF",
        "TECHNICIAN",
        "SERVICE_ADVISOR",
        "WARRANTY_SPECIALIST",
    }
)
FORBIDDEN_ROLE_DETAIL = "Forbidden: role is not authorized to use AI Parts Assistant"
FEATURE_DISABLED_DETAIL = "AI Parts Assistant is disabled"
RATE_LIMIT_EXCEEDED_DETAIL = "Too many requests to AI Parts Assistant. Please retry later."
_default_memory_store = ConversationMemoryStore()
_default_rate_limiter = SlidingWindowRateLimiter()
_redis_lock = threading.Lock()
_redis_clients: dict[tuple[str, float], Any] = {}


def parse_user_roles(raw_roles: str | None) -> frozenset[str]:
    """Parse Gateway-injected X-User-Roles CSV header and normalize optional ROLE_ prefix."""
    if not raw_roles:
        return frozenset()
    normalized: set[str] = set()
    for part in raw_roles.split(","):
        token = part.strip().upper()
        if not token:
            continue
        if token.startswith("ROLE_"):
            token = token[5:]
        if token:
            normalized.add(token)
    return frozenset(normalized)


def require_allowed_role(
    x_user_roles: str | None = Header(default=None, alias="X-User-Roles"),
) -> frozenset[str]:
    """Fail-closed server-side RBAC check on Gateway-supplied X-User-Roles."""
    roles = parse_user_roles(x_user_roles)
    if not (roles & ALLOWED_PARTS_ASSISTANT_ROLES):
        raise HTTPException(status_code=403, detail=FORBIDDEN_ROLE_DETAIL)
    return roles


router = APIRouter(
    prefix="/api/v1/ai/parts-assistant",
    tags=["parts-assistant"],
    dependencies=[Depends(require_allowed_role)],
)


def _get_redis_client(settings: PartsAssistantSettings) -> Any | None:
    if not settings.redis_url:
        return None
    cache_key = (settings.redis_url, settings.redis_socket_timeout_seconds)
    with _redis_lock:
        existing = _redis_clients.get(cache_key)
        if existing is not None:
            return existing
        try:
            import redis

            client = redis.Redis.from_url(
                settings.redis_url,
                socket_connect_timeout=settings.redis_socket_timeout_seconds,
                socket_timeout=settings.redis_socket_timeout_seconds,
                decode_responses=False,
            )
            _redis_clients[cache_key] = client
            return client
        except Exception as exc:
            logger.warning("parts_assistant redis_init_failed error=%s", type(exc).__name__)
            return None


def close_parts_assistant_resources() -> None:
    """Release cached Redis connection pools cleanly during FastAPI shutdown."""
    with _redis_lock:
        clients = list(_redis_clients.values())
        _redis_clients.clear()
    for client in clients:
        try:
            client.close()
        except Exception as exc:
            logger.warning("parts_assistant redis_close_failed error=%s", type(exc).__name__)


def _resolve_state_backend(settings: PartsAssistantSettings) -> str:
    redis_client = _get_redis_client(settings)
    if redis_client is None:
        return "memory"
    try:
        return "redis" if redis_client.ping() else "memory"
    except Exception:
        return "memory"


def get_settings() -> PartsAssistantSettings:
    return load_settings()


def get_conversation_store(
    settings: PartsAssistantSettings = Depends(get_settings),
) -> ConversationMemoryStore | RedisConversationMemoryStore:
    redis_client = _get_redis_client(settings)
    if redis_client is not None:
        return RedisConversationMemoryStore(
            redis_client,
            ttl_seconds=settings.conversation_ttl_seconds,
            max_messages=settings.max_conversation_messages,
            fallback=_default_memory_store,
        )
    return _default_memory_store


def get_rate_limiter(
    settings: PartsAssistantSettings = Depends(get_settings),
) -> SlidingWindowRateLimiter | RedisSlidingWindowRateLimiter:
    redis_client = _get_redis_client(settings)
    if redis_client is not None:
        return RedisSlidingWindowRateLimiter(
            redis_client,
            max_requests=settings.rate_limit_per_minute,
            fallback=_default_rate_limiter,
        )
    return _default_rate_limiter


def require_enabled(settings: PartsAssistantSettings = Depends(get_settings)) -> PartsAssistantSettings:
    if not settings.enabled:
        raise HTTPException(status_code=503, detail=FEATURE_DISABLED_DETAIL)
    return settings


def enforce_rate_limit(
    settings: PartsAssistantSettings = Depends(require_enabled),
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    limiter: SlidingWindowRateLimiter | RedisSlidingWindowRateLimiter = Depends(get_rate_limiter),
) -> PartsAssistantSettings:
    owner_key = derive_owner_key(user_id=x_user_id, access_token=authorization)
    if not limiter.allow(owner_key, max_requests=settings.rate_limit_per_minute):
        raise HTTPException(status_code=429, detail=RATE_LIMIT_EXCEEDED_DETAIL)
    return settings


async def get_orchestrator(
    settings: PartsAssistantSettings = Depends(enforce_rate_limit),
    memory: ConversationMemoryStore | RedisConversationMemoryStore = Depends(get_conversation_store),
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
    return HealthResponse(
        status="UP",
        enabled=settings.enabled,
        llm_configured=settings.llm_configured,
        state_backend=_resolve_state_backend(settings),
    )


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
