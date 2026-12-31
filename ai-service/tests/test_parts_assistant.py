from __future__ import annotations

import asyncio
import json
import logging

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.parts_assistant.api.router import get_conversation_store, get_orchestrator, get_rate_limiter
from app.parts_assistant.api.schemas import ChatResponse, MAX_CONVERSATION_ID_LENGTH, MAX_MESSAGE_LENGTH
from app.parts_assistant.clients.parts_client import PartsApiClient
from app.parts_assistant.config import (
    DEFAULT_MAX_TOOL_ITERATIONS,
    DEFAULT_OPENAI_BASE_URL,
    DEFAULT_OPENAI_TIMEOUT_SECONDS,
    DEFAULT_PARTS_SERVICE_URL,
    DEFAULT_RATE_LIMIT_PER_MINUTE,
    PartsAssistantSettings,
)
from app.parts_assistant.llm.provider import (
    LLMConnectionError,
    LLMNotConfiguredError,
    LLMProviderError,
    LLMRateLimitError,
    LLMReply,
    LLMTimeoutError,
    LLMToolCall,
)
from app.parts_assistant.services.memory import ConversationMemoryStore, derive_owner_key
from app.parts_assistant.services.orchestrator import (
    MAX_TOOL_CALLS_REACHED_STATUS,
    OK_STATUS,
    PartsAssistantOrchestrator,
)
from app.parts_assistant.services.rate_limiter import SlidingWindowRateLimiter
from app.parts_assistant.tools.base import ToolStatus
from app.parts_assistant.tools.parts_tools import READ_ONLY_PARTS_TOOLS, build_parts_tool_registry
from app.parts_assistant.tools.registry import ToolDefinition, ToolRegistry

client = TestClient(app)

CHAT_URL = "/api/v1/ai/parts-assistant/chat"
HEALTH_URL = "/api/v1/ai/parts-assistant/health"
AUTH_ROLE_HEADERS = {"X-User-Roles": "WAREHOUSE_STAFF"}


def lead_score_payload() -> dict:
    return {
        "lead_id": "LEAD-PA-001",
        "source": "Website",
        "interested_model_id": "Model-A",
        "budget_min": 600000000.0,
        "budget_max": 900000000.0,
        "lead_status": "Qualified",
        "ai_score": 82.0,
        "ai_classification": "High",
        "budget_ratio": 0.67,
        "days_since_last_contact": 4,
        "lead_age_days": 15,
        "days_to_next_follow_up": 2,
        "has_test_drive": 1,
        "has_quotation": 1,
        "is_recent_contact": 1,
        "is_follow_up_soon": 1,
    }


def test_module_imports_successfully() -> None:
    import app.parts_assistant
    import app.parts_assistant.api.router
    import app.parts_assistant.api.schemas
    import app.parts_assistant.clients.parts_client
    import app.parts_assistant.config
    import app.parts_assistant.llm.provider
    import app.parts_assistant.services.orchestrator
    import app.parts_assistant.tools.parts_tools
    import app.parts_assistant.tools.registry

    assert app.parts_assistant.__name__ == "app.parts_assistant"


def test_router_is_registered() -> None:
    paths = {route.path for route in app.routes}
    assert CHAT_URL in paths
    assert HEALTH_URL in paths


def test_health_endpoint_reports_disabled_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("PARTS_ASSISTANT_ENABLED", raising=False)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_MODEL", raising=False)
    monkeypatch.delenv("PARTS_ASSISTANT_REDIS_URL", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)

    response = client.get(HEALTH_URL, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 200, response.text
    data = response.json()
    assert data == {"status": "UP", "enabled": False, "llm_configured": False, "state_backend": "memory"}


def test_health_endpoint_reports_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_MODEL", raising=False)
    monkeypatch.delenv("PARTS_ASSISTANT_REDIS_URL", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)

    response = client.get(HEALTH_URL, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 200, response.text
    assert response.json() == {"status": "UP", "enabled": True, "llm_configured": False, "state_backend": "memory"}


@pytest.mark.parametrize("flag_value", [None, "", "auto", "AUTO"])
def test_health_auto_enables_when_llm_credentials_are_configured(
    monkeypatch: pytest.MonkeyPatch, flag_value: str | None
) -> None:
    if flag_value is None:
        monkeypatch.delenv("PARTS_ASSISTANT_ENABLED", raising=False)
    else:
        monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", flag_value)
    monkeypatch.setenv("OPENAI_API_KEY", "dummy-llm-key")
    monkeypatch.setenv("OPENAI_MODEL", "openai/gpt-oss-20b")
    monkeypatch.delenv("PARTS_ASSISTANT_REDIS_URL", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)

    response = client.get(HEALTH_URL, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 200, response.text
    assert response.json() == {"status": "UP", "enabled": True, "llm_configured": True, "state_backend": "memory"}


def test_explicit_false_overrides_configured_llm_credentials(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "false")
    monkeypatch.setenv("OPENAI_API_KEY", "dummy-llm-key")
    monkeypatch.setenv("OPENAI_MODEL", "openai/gpt-oss-20b")
    monkeypatch.delenv("PARTS_ASSISTANT_REDIS_URL", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)

    health_resp = client.get(HEALTH_URL, headers=AUTH_ROLE_HEADERS)
    chat_resp = client.post(CHAT_URL, json={"message": "Kiểm tra tồn kho lọc gió"}, headers=AUTH_ROLE_HEADERS)

    assert health_resp.status_code == 200, health_resp.text
    assert health_resp.json() == {"status": "UP", "enabled": False, "llm_configured": True, "state_backend": "memory"}
    assert chat_resp.status_code == 503, chat_resp.text


@pytest.mark.parametrize(
    ("api_key", "model"),
    [("dummy-llm-key", None), (None, "openai/gpt-oss-20b")],
)
def test_auto_mode_stays_disabled_when_llm_config_is_incomplete(
    monkeypatch: pytest.MonkeyPatch, api_key: str | None, model: str | None
) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "auto")
    if api_key is None:
        monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    else:
        monkeypatch.setenv("OPENAI_API_KEY", api_key)
    if model is None:
        monkeypatch.delenv("OPENAI_MODEL", raising=False)
    else:
        monkeypatch.setenv("OPENAI_MODEL", model)

    settings = PartsAssistantSettings.from_env()
    assert settings.enabled is False
    assert settings.llm_configured is False


def test_chat_returns_503_when_disabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("PARTS_ASSISTANT_ENABLED", raising=False)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_MODEL", raising=False)

    response = client.post(CHAT_URL, json={"message": "Kiểm tra tồn kho lọc gió"}, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 503, response.text
    assert "disabled" in response.json()["detail"].lower()


def test_chat_returns_placeholder_when_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json={"message": "Kiểm tra tồn kho lọc gió"}, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 200, response.text
    data = response.json()
    assert set(data) == {"conversation_id", "answer", "status", "tools_used"}
    assert data["status"] == "placeholder"
    assert data["answer"]
    assert data["conversation_id"]
    assert data["tools_used"] == []


def test_chat_keeps_provided_conversation_id(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(
        CHAT_URL,
        json={"message": "Tìm phụ tùng thay thế", "conversation_id": "conv-123"},
        headers=AUTH_ROLE_HEADERS,
    )

    assert response.status_code == 200, response.text
    assert response.json()["conversation_id"] == "conv-123"


def test_chat_rejects_blank_message(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json={"message": "   "}, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 422, response.text


def test_chat_rejects_message_over_max_length(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json={"message": "a" * (MAX_MESSAGE_LENGTH + 1)}, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 422, response.text


def test_chat_accepts_message_at_max_length(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json={"message": "a" * MAX_MESSAGE_LENGTH}, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 200, response.text


@pytest.mark.parametrize(
    "payload",
    [
        {"message": "Tìm lọc gió", "conversation_id": "   "},
        {"message": "Tìm lọc gió", "conversation_id": "c" * (MAX_CONVERSATION_ID_LENGTH + 1)},
        {"message": "Tìm lọc gió", "conversation_id": "conv\n123"},
        {"message": "Tìm lọc gió", "access_token": "forged"},
    ],
)
def test_chat_rejects_invalid_conversation_id_or_extra_fields(
    monkeypatch: pytest.MonkeyPatch, payload: dict[str, str]
) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json=payload, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 422, response.text


def test_settings_read_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_SERVICE_URL", "http://parts-service:8085")
    monkeypatch.setenv("OPENAI_MODEL", "gpt-test")
    monkeypatch.setenv("CONVERSATION_TTL_SECONDS", "600")
    monkeypatch.setenv("MAX_CONVERSATION_MESSAGES", "10")
    monkeypatch.setenv("PARTS_API_TIMEOUT_SECONDS", "3.5")

    settings = PartsAssistantSettings.from_env()

    assert settings.parts_service_url == "http://parts-service:8085"
    assert settings.openai_model == "gpt-test"
    assert settings.conversation_ttl_seconds == 600
    assert settings.max_conversation_messages == 10
    assert settings.parts_api_timeout_seconds == 3.5


def test_settings_blank_env_values_fall_back_to_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_SERVICE_URL", "   ")
    monkeypatch.setenv("CONVERSATION_TTL_SECONDS", "")
    monkeypatch.setenv("MAX_CONVERSATION_MESSAGES", "   ")
    monkeypatch.setenv("PARTS_API_TIMEOUT_SECONDS", "")
    monkeypatch.setenv("OPENAI_API_KEY", "   ")
    monkeypatch.setenv("OPENAI_MODEL", "")
    monkeypatch.setenv("OPENAI_BASE_URL", "   ")
    monkeypatch.setenv("OPENAI_TIMEOUT_SECONDS", "")
    monkeypatch.setenv("PARTS_ASSISTANT_MAX_TOOL_ITERATIONS", "")
    monkeypatch.setenv("PARTS_ASSISTANT_RATE_LIMIT_PER_MINUTE", "  ")

    settings = PartsAssistantSettings.from_env()

    assert settings.parts_service_url == DEFAULT_PARTS_SERVICE_URL
    assert settings.conversation_ttl_seconds == 1800
    assert settings.max_conversation_messages == 20
    assert settings.parts_api_timeout_seconds == 10.0
    assert settings.openai_api_key is None
    assert settings.openai_model is None
    assert DEFAULT_OPENAI_BASE_URL == "https://api.groq.com/openai/v1"
    assert settings.openai_base_url == DEFAULT_OPENAI_BASE_URL
    assert settings.openai_timeout_seconds == DEFAULT_OPENAI_TIMEOUT_SECONDS
    assert settings.max_tool_iterations == DEFAULT_MAX_TOOL_ITERATIONS
    assert settings.rate_limit_per_minute == DEFAULT_RATE_LIMIT_PER_MINUTE


@pytest.mark.parametrize("url", ["ftp://parts-service:8085", "parts-service:8085", "http://parts:8085?a=1"])
def test_settings_reject_invalid_parts_service_url(url: str) -> None:
    with pytest.raises(ValueError):
        PartsAssistantSettings(parts_service_url=url)


@pytest.mark.parametrize("bad_redis", ["http://redis:6379", "redis://", "redis://redis:6379\n"])
def test_settings_validate_redis_url(bad_redis: str) -> None:
    with pytest.raises(ValueError):
        PartsAssistantSettings(redis_url=bad_redis)
    valid = PartsAssistantSettings(redis_url="redis://redis:6379/0")
    assert valid.redis_url == "redis://redis:6379/0"


def test_registry_allows_only_read_only_tools() -> None:
    registry = ToolRegistry(READ_ONLY_PARTS_TOOLS)
    assert registry.list_tools()

    with pytest.raises(ValueError):
        registry.register(
            ToolDefinition(
                name="issue_parts",
                description="Issue stock.",
                http_method="POST",
                path_template="/api/v1/parts/job-cards/{jobCardId}/issue",
            )
        )


def test_lead_scoring_endpoints_are_unchanged() -> None:
    with TestClient(app) as lifespan_client:
        root = lifespan_client.get("/")
        assert root.status_code == 200, root.text
        assert root.json()["status"] == "UP"

        live = lifespan_client.get("/health/live")
        assert live.status_code == 200, live.text
        assert live.json() == {"status": "UP"}

        ready = lifespan_client.get("/health/ready")
        assert ready.status_code == 200, ready.text
        assert ready.json()["status"] == "READY"

        scored = lifespan_client.post("/api/ai/lead-score", json=lead_score_payload())
        assert scored.status_code == 200, scored.text
        data = scored.json()
        assert data["lead_id"] == "LEAD-PA-001"
        assert data["level"] in {"HOT", "WARM", "COLD"}
        assert 0 <= data["probability"] <= 1

        legacy = lifespan_client.post(
            "/api/v1/ai/lead-scoring",
            json={
                "lead_id": "LEAD-PA-002",
                "budget_range": 950000000.0,
                "test_drive_completed": True,
                "interaction_count": 5,
                "days_since_last_contact": 1,
                "has_trade_in_car": True,
            },
        )
        assert legacy.status_code == 200, legacy.text
        assert legacy.json()["segment"] == "Hot"


def test_chat_forwards_authorization_header_without_exposing_it(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")
    token = "Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1LTEifQ.c2lnbmF0dXJl"
    recorded: list[tuple[str, str | None, str | None, str | None]] = []

    class SpyOrchestrator:
        async def chat(
            self,
            message: str,
            conversation_id: str | None = None,
            *,
            access_token: str | None = None,
            user_id: str | None = None,
        ) -> ChatResponse:
            recorded.append((message, conversation_id, access_token, user_id))
            return ChatResponse(conversation_id=conversation_id or "conv-spy", answer="ok", status="placeholder")

    app.dependency_overrides[get_orchestrator] = lambda: SpyOrchestrator()
    try:
        response = client.post(
            CHAT_URL,
            json={"message": "Kiểm tra tồn kho lọc gió", "conversation_id": "conv-auth-1"},
            headers={"Authorization": token, "X-User-Id": "user-42", **AUTH_ROLE_HEADERS},
        )
    finally:
        app.dependency_overrides.pop(get_orchestrator, None)

    assert response.status_code == 200, response.text
    assert recorded == [("Kiểm tra tồn kho lọc gió", "conv-auth-1", token, "user-42")]
    assert token not in response.text


def test_disabled_chat_does_not_open_parts_client(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("PARTS_ASSISTANT_ENABLED", raising=False)
    opened = False

    def fail_if_called(*args: object, **kwargs: object) -> PartsApiClient:
        nonlocal opened
        opened = True
        raise AssertionError("PartsApiClient must not be created when feature is disabled")

    monkeypatch.setattr(PartsApiClient, "from_settings", classmethod(fail_if_called))

    response = client.post(CHAT_URL, json={"message": "Kiểm tra tồn kho"}, headers=AUTH_ROLE_HEADERS)

    assert response.status_code == 503, response.text
    assert opened is False


def test_get_orchestrator_wires_five_schemas_and_closes_client() -> None:
    async def scenario() -> None:
        settings = PartsAssistantSettings(enabled=True, parts_service_url="http://parts-service:8085")
        store = ConversationMemoryStore()
        gen = get_orchestrator(settings, store)
        orchestrator = await gen.__anext__()

        schemas = orchestrator.tool_schemas()
        assert [entry["function"]["name"] for entry in schemas] == [
            "search_parts",
            "get_part_by_id",
            "get_part_by_code",
            "check_inventory",
            "list_low_stock_parts",
            "list_reorder_suggestions",
            "list_substitutes_by_id",
            "get_substitutes",
            "get_job_card_parts",
            "preview_job_card_parts",
            "get_job_card_backorders",
        ]
        assert "access_token" not in json.dumps(schemas)

        # Verify the underlying owned httpx client closes when the dependency exits.
        assert orchestrator._tool_registry is not None
        handler = orchestrator._tool_registry._handlers["get_part_by_code"]
        parts_client = next(
            cell.cell_contents.args[0]
            for cell in (handler.__closure__ or ())
            if hasattr(cell.cell_contents, "args") and cell.cell_contents.args
        )
        raw_http = parts_client._client
        assert raw_http is not None
        assert raw_http.follow_redirects is False
        assert not raw_http.is_closed

        with pytest.raises(StopAsyncIteration):
            await gen.__anext__()
        assert raw_http.is_closed

    asyncio.run(scenario())


def test_orchestrator_executes_wired_tool_with_per_request_jwt_and_sanitizes() -> None:
    token = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1LTEifQ.c2lnbmF0dXJl"
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(
            200,
            json={
                "success": True,
                "message": "Thành công",
                "data": {
                    "partId": "9e78e888-c107-4125-ac04-92748a6fd217",
                    "partNumber": "PT-000001",
                    "partName": "Lọc gió điều hòa",
                    "unit": "Cái",
                    "unitCost": 120000.00,
                    "retailPrice": 180000.00,
                    "warrantyMonths": 6,
                    "warehouseLocation": "KHO-A1-02",
                    "quantityOnHand": 12,
                    "quantityReserved": 2,
                    "quantityAvailable": 10,
                    "minSafetyStock": 5,
                    "stockStatus": "IN_STOCK",
                    "status": "ACTIVE",
                },
                "timestamp": "2026-12-20T10:00:00",
            },
        )

    async def scenario() -> None:
        settings = PartsAssistantSettings(enabled=True, parts_service_url="http://parts-service:8085")
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            parts_client = PartsApiClient.from_settings(settings, client=http)
            registry = build_parts_tool_registry(parts_client)
            orchestrator = PartsAssistantOrchestrator(settings, tool_registry=registry)

            result = await orchestrator.execute_tool(
                "get_part_by_code",
                {"part_number": "PT-000001"},
                access_token=token,
            )
            assert result["success"] is True
            assert result["status"] == ToolStatus.OK.value
            assert "unitCost" not in result["data"]
            assert result["data"]["partNumber"] == "PT-000001"
            assert len(requests) == 1
            assert requests[0].headers["authorization"] == f"Bearer {token}"
            assert token not in str(orchestrator.__dict__)

            unauth = await orchestrator.execute_tool(
                "get_part_by_code",
                {"part_number": "PT-000001"},
                access_token=None,
            )
            assert unauth["success"] is False
            assert unauth["status"] == ToolStatus.UNAUTHORIZED.value
            assert unauth["data"] is None
            assert len(requests) == 1

    asyncio.run(scenario())


def test_unwired_orchestrator_reports_empty_schemas_and_rejects_execute() -> None:
    orchestrator = PartsAssistantOrchestrator(PartsAssistantSettings(enabled=True))
    assert orchestrator.tool_schemas() == []
    assert orchestrator.get_conversation_history("conv-none") == []

    with pytest.raises(RuntimeError):
        asyncio.run(orchestrator.execute_tool("search_parts", {}, access_token="token"))


def test_chat_persists_isolated_conversation_memory_with_ttl_and_no_jwt(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")
    monkeypatch.setenv("CONVERSATION_TTL_SECONDS", "30")
    monkeypatch.setenv("MAX_CONVERSATION_MESSAGES", "4")

    now = [100.0]
    store = ConversationMemoryStore(clock=lambda: now[0])
    jwt_a = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyLWEifQ.c2lnLWE"
    jwt_b = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyLWIifQ.c2lnLWI"

    app.dependency_overrides[get_conversation_store] = lambda: store
    try:
        r1 = client.post(
            CHAT_URL,
            json={"message": "Hỏi lần 1", "conversation_id": "conv-shared"},
            headers={"Authorization": f"Bearer {jwt_a}", "X-User-Id": "user-a", **AUTH_ROLE_HEADERS},
        )
        r2 = client.post(
            CHAT_URL,
            json={"message": "Hỏi lần 2", "conversation_id": "conv-shared"},
            headers={"Authorization": f"Bearer {jwt_a}", "X-User-Id": "user-a", **AUTH_ROLE_HEADERS},
        )
        r3 = client.post(
            CHAT_URL,
            json={"message": "Hỏi lần 3", "conversation_id": "conv-shared"},
            headers={"Authorization": f"Bearer {jwt_a}", "X-User-Id": "user-a", **AUTH_ROLE_HEADERS},
        )
        rb = client.post(
            CHAT_URL,
            json={"message": "User B hỏi", "conversation_id": "conv-shared"},
            headers={"Authorization": f"Bearer {jwt_b}", "X-User-Id": "user-b", **AUTH_ROLE_HEADERS},
        )
    finally:
        app.dependency_overrides.pop(get_conversation_store, None)

    assert all(resp.status_code == 200 for resp in (r1, r2, r3, rb))

    owner_a = derive_owner_key(user_id="user-a", access_token=jwt_a)
    owner_b = derive_owner_key(user_id="user-b", access_token=jwt_b)
    hist_a = store.get_messages(owner_a, "conv-shared", ttl_seconds=30)
    hist_b = store.get_messages(owner_b, "conv-shared", ttl_seconds=30)

    # Max 4 messages kept for user A (last 2 turns: Hỏi lần 2 & Hỏi lần 3).
    assert [m.content for m in hist_a if m.role == "user"] == ["Hỏi lần 2", "Hỏi lần 3"]
    # User B has an isolated session despite reusing the same conversation_id.
    assert [m.content for m in hist_b if m.role == "user"] == ["User B hỏi"]

    # Raw JWTs must never be stored in memory keys or session contents.
    raw_state = repr(store._sessions)
    assert jwt_a not in raw_state
    assert jwt_b not in raw_state

    # After TTL passes, both sessions expire cleanly.
    now[0] += 31.0
    assert store.active_conversation_count() == 0


class FakeLLMProvider:
    def __init__(self, responses: list[LLMReply | Exception], *, configured: bool = True) -> None:
        self._responses = list(responses)
        self._configured = configured
        self.calls: list[tuple[list[dict[str, object]], list[dict[str, object]] | None]] = []

    @property
    def is_configured(self) -> bool:
        return self._configured

    async def generate_reply(
        self,
        messages: list[dict[str, object]],
        *,
        tools: list[dict[str, object]] | None = None,
    ) -> LLMReply:
        self.calls.append((json.loads(json.dumps(messages)), tools))
        next_item = self._responses.pop(0)
        if isinstance(next_item, Exception):
            raise next_item
        return next_item


def _make_part_detail_transport(
    requests_log: list[httpx.Request],
    *,
    status_code: int = 200,
) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        requests_log.append(request)
        if status_code != 200:
            return httpx.Response(status_code, json={"success": False, "message": "Denied", "data": None})
        return httpx.Response(
            200,
            json={
                "success": True,
                "message": "Thành công",
                "data": {
                    "partId": "9e78e888-c107-4125-ac04-92748a6fd217",
                    "partNumber": "PT-000001",
                    "partName": "Lọc gió điều hòa",
                    "unit": "Cái",
                    "unitCost": 120000.00,
                    "retailPrice": 180000.00,
                    "warrantyMonths": 6,
                    "warehouseLocation": "KHO-A1-02",
                    "quantityOnHand": 12,
                    "quantityReserved": 2,
                    "quantityAvailable": 10,
                    "minSafetyStock": 5,
                    "stockStatus": "IN_STOCK",
                    "status": "ACTIVE",
                },
                "timestamp": "2026-12-20T10:00:00",
            },
        )

    return httpx.MockTransport(handler)


def test_tool_calling_loop_executes_read_only_tool_sanitizes_and_saves_memory() -> None:
    token = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1LTk5In0.c2lnbmF0dXJl"
    backend_requests: list[httpx.Request] = []
    llm = FakeLLMProvider(
        [
            LLMReply(
                content=None,
                tool_calls=(
                    LLMToolCall(
                        id="call_1",
                        name="get_part_by_code",
                        arguments_raw='{"part_number": "PT-000001"}',
                    ),
                ),
            ),
            LLMReply(content="Mã PT-000001 (Lọc gió điều hòa) còn 10 cái tại KHO-A1-02, giá bán 180.000 VNĐ."),
            LLMReply(content="Bảo hành 6 tháng theo thông tin vừa tra cứu."),
        ]
    )
    memory = ConversationMemoryStore()
    settings = PartsAssistantSettings(enabled=True, openai_api_key="sk-test", openai_model="gpt-test")

    async def scenario() -> None:
        async with httpx.AsyncClient(transport=_make_part_detail_transport(backend_requests)) as http:
            parts_client = PartsApiClient.from_settings(settings, client=http)
            registry = build_parts_tool_registry(parts_client)
            orchestrator = PartsAssistantOrchestrator(
                settings,
                tool_registry=registry,
                memory=memory,
                llm_provider=llm,
            )

            turn1 = await orchestrator.chat(
                "Kiểm tra mã PT-000001",
                conversation_id="conv-loop-1",
                access_token=token,
                user_id="staff-99",
            )
            assert turn1.status == OK_STATUS
            assert turn1.conversation_id == "conv-loop-1"
            assert turn1.tools_used == ["get_part_by_code"]
            assert "180.000" in turn1.answer
            assert len(backend_requests) == 1
            assert backend_requests[0].headers["authorization"] == f"Bearer {token}"

            # Verify round 2 LLM messages received sanitized data, never unitCost or JWT.
            assert len(llm.calls) == 2
            round2_messages, round2_tools = llm.calls[1]
            assert round2_tools is not None and len(round2_tools) == 11
            serialized_llm_input = json.dumps(round2_messages, ensure_ascii=False)
            assert "PT-000001" in serialized_llm_input
            assert "unitCost" not in serialized_llm_input
            assert "120000" not in serialized_llm_input
            assert token not in serialized_llm_input

            # Turn 2 gets Turn 1 conversation history (only user/assistant text, no raw tool JSON).
            turn2 = await orchestrator.chat(
                "Bảo hành bao lâu?",
                conversation_id="conv-loop-1",
                access_token=token,
                user_id="staff-99",
            )
            assert turn2.status == OK_STATUS
            assert turn2.tools_used == []
            round3_messages, _ = llm.calls[2]
            roles = [m["role"] for m in round3_messages]
            assert roles == ["system", "user", "assistant", "user"]
            assert token not in repr(memory._sessions)
            assert "unitCost" not in repr(memory._sessions)

    asyncio.run(scenario())


def test_tool_calling_loop_preserves_permission_denied_and_handles_invalid_tool_calls() -> None:
    token = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1LTIifQ.c2ln"
    backend_requests: list[httpx.Request] = []
    llm = FakeLLMProvider(
        [
            LLMReply(
                content=None,
                tool_calls=(
                    LLMToolCall(id="call_bad_json", name="search_parts", arguments_raw="{not-json"),
                    LLMToolCall(id="call_unknown", name="issue_parts", arguments_raw="{}"),
                    LLMToolCall(id="call_403", name="get_part_by_code", arguments_raw='{"part_number": "PT-000001"}'),
                ),
            ),
            LLMReply(content="Bạn không có quyền xem phụ tùng này."),
        ]
    )
    settings = PartsAssistantSettings(enabled=True, openai_api_key="sk-test", openai_model="gpt-test")

    async def scenario() -> None:
        async with httpx.AsyncClient(transport=_make_part_detail_transport(backend_requests, status_code=403)) as http:
            parts_client = PartsApiClient.from_settings(settings, client=http)
            registry = build_parts_tool_registry(parts_client)
            orchestrator = PartsAssistantOrchestrator(settings, tool_registry=registry, llm_provider=llm)

            reply = await orchestrator.chat("Xem PT-000001", access_token=token)
            assert reply.status == OK_STATUS
            assert reply.tools_used == ["get_part_by_code"]
            # Only the valid read-only tool hit the backend; bad JSON and write tool never did.
            assert len(backend_requests) == 1

            round2_messages, _ = llm.calls[1]
            tool_results = [json.loads(m["content"]) for m in round2_messages if m["role"] == "tool"]
            assert tool_results[0]["status"] == ToolStatus.INVALID_ARGUMENTS.value
            assert tool_results[0]["data"] is None
            assert tool_results[1]["status"] == ToolStatus.INVALID_ARGUMENTS.value
            assert tool_results[1]["data"] is None
            assert tool_results[2]["status"] == ToolStatus.PERMISSION_DENIED.value
            assert tool_results[2]["data"] is None

    asyncio.run(scenario())


def test_tool_calling_loop_stops_at_max_iterations_without_saving_failed_turn() -> None:
    endless_calls = [
        LLMReply(
            content=None,
            tool_calls=(LLMToolCall(id=f"call_{i}", name="get_part_by_code", arguments_raw='{"part_number": "PT-000001"}'),),
        )
        for i in range(5)
    ]
    llm = FakeLLMProvider(endless_calls)
    memory = ConversationMemoryStore()
    settings = PartsAssistantSettings(
        enabled=True,
        openai_api_key="sk-test",
        openai_model="gpt-test",
        max_tool_iterations=2,
    )

    async def scenario() -> None:
        backend_requests: list[httpx.Request] = []
        async with httpx.AsyncClient(transport=_make_part_detail_transport(backend_requests)) as http:
            parts_client = PartsApiClient.from_settings(settings, client=http)
            registry = build_parts_tool_registry(parts_client)
            orchestrator = PartsAssistantOrchestrator(
                settings,
                tool_registry=registry,
                memory=memory,
                llm_provider=llm,
            )

            response = await orchestrator.chat("Tra mãi", conversation_id="conv-loop-cap", access_token="jwt-1")
            assert response.status == MAX_TOOL_CALLS_REACHED_STATUS
            assert len(llm.calls) == 2
            # Trailing tool call on the final allowed LLM round is not executed wastefully.
            assert len(backend_requests) == 1
            assert memory.active_conversation_count() == 0

    asyncio.run(scenario())


@pytest.mark.parametrize(
    ("exc", "expected_status"),
    [
        (LLMNotConfiguredError("bad key"), "llm_not_configured"),
        (LLMTimeoutError("timeout"), "llm_timeout"),
        (LLMRateLimitError("429", status_code=429), "llm_rate_limited"),
        (LLMConnectionError("offline"), "llm_unavailable"),
        (LLMProviderError("500", status_code=500), "llm_error"),
    ],
)
def test_llm_errors_return_safe_response_and_do_not_pollute_memory(
    exc: LLMProviderError,
    expected_status: str,
) -> None:
    memory = ConversationMemoryStore()
    settings = PartsAssistantSettings(enabled=True, openai_api_key="sk-secret", openai_model="gpt-test")
    orchestrator = PartsAssistantOrchestrator(
        settings,
        memory=memory,
        llm_provider=FakeLLMProvider([exc]),
    )

    response = asyncio.run(orchestrator.chat("Hỏi tồn kho", conversation_id="conv-err", access_token="jwt-1"))

    assert response.status == expected_status
    assert "sk-secret" not in response.answer
    assert "jwt-1" not in response.answer
    assert memory.active_conversation_count() == 0


def test_get_orchestrator_opens_and_closes_openai_provider_when_configured() -> None:
    async def scenario() -> None:
        settings = PartsAssistantSettings(
            enabled=True,
            parts_service_url="http://parts-service:8085",
            openai_api_key="sk-test-key",
            openai_model="gpt-4o-mini",
        )
        store = ConversationMemoryStore()
        gen = get_orchestrator(settings, store)
        orchestrator = await gen.__anext__()

        assert orchestrator._llm_provider is not None
        assert orchestrator._llm_provider.is_configured is True
        raw_llm_http = orchestrator._llm_provider._client
        assert raw_llm_http is not None
        assert raw_llm_http.follow_redirects is False
        assert not raw_llm_http.is_closed

        with pytest.raises(StopAsyncIteration):
            await gen.__anext__()
        assert raw_llm_http.is_closed

    asyncio.run(scenario())


def test_chat_enforces_per_user_rate_limit_before_opening_clients(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")
    monkeypatch.setenv("PARTS_ASSISTANT_RATE_LIMIT_PER_MINUTE", "2")
    now = [500.0]
    limiter = SlidingWindowRateLimiter(clock=lambda: now[0])
    store = ConversationMemoryStore()

    app.dependency_overrides[get_rate_limiter] = lambda: limiter
    app.dependency_overrides[get_conversation_store] = lambda: store
    try:
        r1 = client.post(CHAT_URL, json={"message": "Hỏi 1"}, headers={"X-User-Id": "rate-user-a", **AUTH_ROLE_HEADERS})
        r2 = client.post(CHAT_URL, json={"message": "Hỏi 2"}, headers={"X-User-Id": "rate-user-a", **AUTH_ROLE_HEADERS})
        r3 = client.post(CHAT_URL, json={"message": "Hỏi 3"}, headers={"X-User-Id": "rate-user-a", **AUTH_ROLE_HEADERS})
        rb = client.post(CHAT_URL, json={"message": "User B hỏi"}, headers={"X-User-Id": "rate-user-b", **AUTH_ROLE_HEADERS})
    finally:
        app.dependency_overrides.pop(get_rate_limiter, None)
        app.dependency_overrides.pop(get_conversation_store, None)

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
    assert "Too many requests" in r3.json()["detail"]
    assert "null" not in r3.json()["detail"]
    assert rb.status_code == 200


def test_orchestrator_emits_safe_structured_audit_logs(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO, logger="app.parts_assistant.services.orchestrator")
    token = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJhdWRpdCJ9.c2VjcmV0"
    api_key = "sk-audit-secret-key-999"
    secret_question = "Kiểm tra bí mật mã PT-000001"
    llm = FakeLLMProvider(
        [
            LLMReply(
                content=None,
                tool_calls=(
                    LLMToolCall(
                        id="call_audit",
                        name="get_part_by_code",
                        arguments_raw='{"part_number": "PT-000001"}',
                    ),
                ),
            ),
            LLMReply(content="Còn 10 cái lọc gió."),
        ]
    )
    settings = PartsAssistantSettings(enabled=True, openai_api_key=api_key, openai_model="gpt-test")

    async def scenario() -> None:
        async with httpx.AsyncClient(transport=_make_part_detail_transport([])) as http:
            parts_client = PartsApiClient.from_settings(settings, client=http)
            registry = build_parts_tool_registry(parts_client)
            orchestrator = PartsAssistantOrchestrator(settings, tool_registry=registry, llm_provider=llm)
            response = await orchestrator.chat(
                secret_question,
                conversation_id="conv-audit-1",
                access_token=token,
                user_id="staff-secret-id",
            )
            assert response.status == OK_STATUS

    asyncio.run(scenario())

    logs = caplog.text
    assert "parts_assistant_tool_call" in logs
    assert "tool=get_part_by_code" in logs
    assert "status=OK" in logs
    assert "parts_assistant_chat" in logs
    assert "conversation_id=conv-audit-1" in logs
    assert "tool_calls=1" in logs
    assert "duration_ms=" in logs
    # Verify no sensitive values leak into audit logs.
    assert token not in logs
    assert api_key not in logs
    assert "staff-secret-id" not in logs
    assert secret_question not in logs
    assert "unitCost" not in logs
    assert "120000" not in logs


def test_blank_tool_arguments_default_to_empty_dict_and_llm_error_logs_code(
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.WARNING, logger="app.parts_assistant.services.orchestrator")
    backend_requests: list[httpx.Request] = []

    def low_stock_handler(request: httpx.Request) -> httpx.Response:
        backend_requests.append(request)
        return httpx.Response(
            200,
            json={
                "success": True,
                "message": "OK",
                "data": {
                    "content": [],
                    "page": 0,
                    "size": 10,
                    "totalElements": 0,
                    "totalPages": 0,
                    "first": True,
                    "last": True,
                },
                "timestamp": "2026-12-20T15:00:00",
            },
        )

    llm = FakeLLMProvider(
        [
            LLMReply(content=None, tool_calls=(LLMToolCall(id="call_blank", name="list_low_stock_parts", arguments_raw="   "),)),
            LLMProviderError("OpenAI HTTP 404", status_code=404, error_code="model_not_found"),
        ]
    )
    settings = PartsAssistantSettings(enabled=True, openai_api_key="sk-secret-key", openai_model="gpt-bad")

    async def scenario() -> None:
        async with httpx.AsyncClient(transport=httpx.MockTransport(low_stock_handler)) as http:
            parts_client = PartsApiClient.from_settings(settings, client=http)
            registry = build_parts_tool_registry(parts_client)
            orchestrator = PartsAssistantOrchestrator(settings, tool_registry=registry, llm_provider=llm)
            response = await orchestrator.chat("Sắp hết hàng?", access_token="jwt-token")
            assert response.status == "llm_error"

    asyncio.run(scenario())

    assert len(backend_requests) == 1
    assert backend_requests[0].url.path == "/api/v1/parts/inventory/low-stock"
    assert "http_status=404" in caplog.text
    assert "error_code=model_not_found" in caplog.text
    assert "sk-secret-key" not in caplog.text


def test_paginated_tool_schemas_document_zero_based_paging() -> None:
    settings = PartsAssistantSettings(enabled=True)

    async def check() -> None:
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(200))) as http:
            registry = build_parts_tool_registry(PartsApiClient.from_settings(settings, client=http))
            schemas = {item["function"]["name"]: item["function"]["parameters"] for item in registry.export_tool_schemas()}
            for tool_name in ("search_parts", "check_inventory", "list_low_stock_parts", "list_reorder_suggestions"):
                page_schema = schemas[tool_name]["properties"]["page"]
                assert "0-based" in page_schema.get("description", ""), f"{tool_name} missing 0-based page description"

    asyncio.run(check())


def test_system_prompt_and_placeholder_hardening() -> None:
    from app.parts_assistant.services.orchestrator import PLACEHOLDER_ANSWER, SYSTEM_PROMPT

    assert "untrusted data" in SYSTEM_PROMPT
    assert "page=0" in SYSTEM_PROMPT
    assert "skeleton" not in PLACEHOLDER_ANSWER.lower()
    assert "not implemented" not in PLACEHOLDER_ANSWER.lower()


def test_close_parts_assistant_resources_releases_cached_redis_clients() -> None:
    from app.parts_assistant.api import router as parts_router

    closed = []

    class _ClosableClient:
        def close(self) -> None:
            closed.append(True)

    parts_router._redis_clients[("redis://test-host:6379/0", 1.0)] = _ClosableClient()
    parts_router.close_parts_assistant_resources()

    assert closed == [True]
    assert parts_router._redis_clients == {}


def test_orchestrator_chat_offloads_memory_io_off_event_loop() -> None:
    import threading
    import time

    observed_threads: list[tuple[str, int]] = []
    heartbeat_ticks = 0

    class _SlowThreadTrackingMemory(ConversationMemoryStore):
        def get_messages(self, owner_key: str, conversation_id: str, *, ttl_seconds: int | None = None):
            observed_threads.append(("get", threading.get_ident()))
            time.sleep(0.03)
            return super().get_messages(owner_key, conversation_id, ttl_seconds=ttl_seconds)

        def append_turn(
            self,
            owner_key: str,
            conversation_id: str,
            *,
            user_message: str,
            assistant_message: str,
            ttl_seconds: int | None = None,
            max_messages: int | None = None,
        ):
            observed_threads.append(("append", threading.get_ident()))
            time.sleep(0.03)
            return super().append_turn(
                owner_key,
                conversation_id,
                user_message=user_message,
                assistant_message=assistant_message,
                ttl_seconds=ttl_seconds,
                max_messages=max_messages,
            )

    settings = PartsAssistantSettings(enabled=True, openai_api_key="dummy-llm-key", openai_model="gpt-test")
    memory = _SlowThreadTrackingMemory()
    orchestrator = PartsAssistantOrchestrator(
        settings,
        memory=memory,
        llm_provider=FakeLLMProvider([LLMReply(content="Còn 5 cái lọc gió.")]),
    )

    async def scenario() -> None:
        nonlocal heartbeat_ticks
        loop_thread_id = threading.get_ident()
        done = asyncio.Event()

        async def heartbeat() -> None:
            nonlocal heartbeat_ticks
            while not done.is_set():
                heartbeat_ticks += 1
                await asyncio.sleep(0.005)

        hb_task = asyncio.create_task(heartbeat())
        try:
            response = await orchestrator.chat("Kiểm tra lọc gió", conversation_id="conv-offload", user_id="u-offload")
            assert response.status == OK_STATUS
        finally:
            done.set()
            await hb_task

        assert [op for op, _ in observed_threads] == ["get", "append"]
        assert all(tid != loop_thread_id for _, tid in observed_threads)
        assert heartbeat_ticks >= 2

    asyncio.run(scenario())


@pytest.mark.parametrize(
    "roles_header",
    [
        "WAREHOUSE_STAFF",
        "TECHNICIAN",
        "SERVICE_ADVISOR",
        "WARRANTY_SPECIALIST",
        "ROLE_WAREHOUSE_STAFF",
        "CAR_SALES_STAFF, TECHNICIAN",
        "role_warranty_specialist",
    ],
)
def test_parts_assistant_allows_authorized_roles(
    monkeypatch: pytest.MonkeyPatch, roles_header: str
) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_MODEL", raising=False)
    monkeypatch.delenv("PARTS_ASSISTANT_REDIS_URL", raising=False)
    monkeypatch.delenv("REDIS_URL", raising=False)

    headers = {"X-User-Roles": roles_header, "X-User-Id": f"allowed-{roles_header}"}
    health_resp = client.get(HEALTH_URL, headers=headers)
    chat_resp = client.post(CHAT_URL, json={"message": "Tìm lọc gió"}, headers=headers)

    assert health_resp.status_code == 200, health_resp.text
    assert chat_resp.status_code == 200, chat_resp.text


@pytest.mark.parametrize(
    "roles_header",
    [
        None,
        "",
        "   ",
        "FINANCE_CASHIER",
        "ROLE_FINANCE_CASHIER",
        "CAR_SALES_STAFF",
        "SALES_MANAGER",
        "GENERAL_MANAGER",
        "CUSTOMER",
        "VEHICLE_WAREHOUSE",
    ],
)
def test_parts_assistant_rejects_unauthorized_or_missing_roles_with_403(
    monkeypatch: pytest.MonkeyPatch, roles_header: str | None
) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")
    monkeypatch.setenv("PARTS_ASSISTANT_RATE_LIMIT_PER_MINUTE", "1")
    opened = False

    def fail_if_called(*args: object, **kwargs: object) -> PartsApiClient:
        nonlocal opened
        opened = True
        raise AssertionError("PartsApiClient must not be created for unauthorized roles")

    monkeypatch.setattr(PartsApiClient, "from_settings", classmethod(fail_if_called))
    limiter = SlidingWindowRateLimiter(clock=lambda: 900.0)
    app.dependency_overrides[get_rate_limiter] = lambda: limiter
    try:
        headers = {"X-User-Id": "denied-user"}
        if roles_header is not None:
            headers["X-User-Roles"] = roles_header
        health_resp = client.get(HEALTH_URL, headers=headers)
        chat_resp = client.post(CHAT_URL, json={"message": "Kiểm tra tồn kho lọc gió"}, headers=headers)
    finally:
        app.dependency_overrides.pop(get_rate_limiter, None)

    assert health_resp.status_code == 403, health_resp.text
    assert chat_resp.status_code == 403, chat_resp.text
    assert opened is False
    # Unauthorized request must be rejected before consuming any rate-limit slot.
    assert limiter.allow(derive_owner_key(user_id="denied-user"), max_requests=1) is True
