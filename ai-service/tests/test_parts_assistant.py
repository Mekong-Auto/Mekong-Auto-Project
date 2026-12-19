from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.parts_assistant.api.schemas import MAX_CONVERSATION_ID_LENGTH, MAX_MESSAGE_LENGTH
from app.parts_assistant.config import DEFAULT_PARTS_SERVICE_URL, PartsAssistantSettings
from app.parts_assistant.tools.parts_tools import READ_ONLY_PARTS_TOOLS
from app.parts_assistant.tools.registry import ToolDefinition, ToolRegistry

client = TestClient(app)

CHAT_URL = "/api/v1/ai/parts-assistant/chat"
HEALTH_URL = "/api/v1/ai/parts-assistant/health"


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

    response = client.get(HEALTH_URL)

    assert response.status_code == 200, response.text
    data = response.json()
    assert data == {"status": "UP", "enabled": False}


def test_health_endpoint_reports_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.get(HEALTH_URL)

    assert response.status_code == 200, response.text
    assert response.json() == {"status": "UP", "enabled": True}


def test_chat_returns_503_when_disabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("PARTS_ASSISTANT_ENABLED", raising=False)

    response = client.post(CHAT_URL, json={"message": "Kiểm tra tồn kho lọc gió"})

    assert response.status_code == 503, response.text
    assert "disabled" in response.json()["detail"].lower()


def test_chat_returns_placeholder_when_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json={"message": "Kiểm tra tồn kho lọc gió"})

    assert response.status_code == 200, response.text
    data = response.json()
    assert set(data) == {"conversation_id", "answer", "status"}
    assert data["status"] == "placeholder"
    assert data["answer"]
    assert data["conversation_id"]


def test_chat_keeps_provided_conversation_id(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json={"message": "Tìm phụ tùng thay thế", "conversation_id": "conv-123"})

    assert response.status_code == 200, response.text
    assert response.json()["conversation_id"] == "conv-123"


def test_chat_rejects_blank_message(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json={"message": "   "})

    assert response.status_code == 422, response.text


def test_chat_rejects_message_over_max_length(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json={"message": "a" * (MAX_MESSAGE_LENGTH + 1)})

    assert response.status_code == 422, response.text


def test_chat_accepts_message_at_max_length(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PARTS_ASSISTANT_ENABLED", "true")

    response = client.post(CHAT_URL, json={"message": "a" * MAX_MESSAGE_LENGTH})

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

    response = client.post(CHAT_URL, json=payload)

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

    settings = PartsAssistantSettings.from_env()

    assert settings.parts_service_url == DEFAULT_PARTS_SERVICE_URL
    assert settings.conversation_ttl_seconds == 1800
    assert settings.max_conversation_messages == 20
    assert settings.parts_api_timeout_seconds == 10.0
    assert settings.openai_api_key is None
    assert settings.openai_model is None


@pytest.mark.parametrize("url", ["ftp://parts-service:8085", "parts-service:8085", "http://parts:8085?a=1"])
def test_settings_reject_invalid_parts_service_url(url: str) -> None:
    with pytest.raises(ValueError):
        PartsAssistantSettings(parts_service_url=url)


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
