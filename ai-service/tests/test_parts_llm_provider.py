from __future__ import annotations

import asyncio
import json
import logging
import traceback
from typing import Any, Callable

import httpx
import pytest

from app.parts_assistant.config import PartsAssistantSettings
from app.parts_assistant.llm.provider import (
    LLMConnectionError,
    LLMNotConfiguredError,
    LLMProviderError,
    LLMRateLimitError,
    LLMResponseError,
    LLMTimeoutError,
    OpenAIProvider,
)

API_KEY = "sk-test-secret-key-do-not-leak-12345"
MODEL_NAME = "gpt-4o-mini"


def make_settings(**overrides: Any) -> PartsAssistantSettings:
    defaults: dict[str, Any] = {
        "enabled": True,
        "openai_api_key": API_KEY,
        "openai_model": MODEL_NAME,
        "openai_base_url": "https://api.openai.com/v1",
        "openai_timeout_seconds": 5.0,
    }
    defaults.update(overrides)
    return PartsAssistantSettings(**defaults)


def run_with_transport(
    responder: Callable[[httpx.Request], httpx.Response],
    *,
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]] | None = None,
    settings: PartsAssistantSettings | None = None,
) -> tuple[Any, list[httpx.Request]]:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return responder(request)

    async def scenario() -> Any:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            provider = OpenAIProvider.from_settings(settings or make_settings(), client=http)
            return await provider.generate_reply(messages, tools=tools)

    return asyncio.run(scenario()), requests


def test_provider_parses_text_reply_and_sends_tools() -> None:
    tools = [
        {
            "type": "function",
            "function": {
                "name": "search_parts",
                "description": "Search parts.",
                "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
            },
        }
    ]

    def responder(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "id": "chatcmpl-1",
                "choices": [{"index": 0, "message": {"role": "assistant", "content": "Có 10 lọc gió."}}],
            },
        )

    reply, requests = run_with_transport(
        responder,
        messages=[{"role": "user", "content": "Còn lọc gió không?"}],
        tools=tools,
    )

    assert reply.content == "Có 10 lọc gió."
    assert reply.tool_calls == ()
    assert len(requests) == 1
    req = requests[0]
    assert req.method == "POST"
    assert str(req.url) == "https://api.openai.com/v1/chat/completions"
    assert req.headers["authorization"] == f"Bearer {API_KEY}"
    sent = json.loads(req.content)
    assert sent["model"] == MODEL_NAME
    assert sent["tools"] == tools
    assert sent["tool_choice"] == "auto"


def test_provider_parses_tool_calls() -> None:
    def responder(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "id": "chatcmpl-2",
                "choices": [
                    {
                        "index": 0,
                        "message": {
                            "role": "assistant",
                            "content": None,
                            "tool_calls": [
                                {
                                    "id": "call_abc",
                                    "type": "function",
                                    "function": {
                                        "name": "get_part_by_code",
                                        "arguments": '{"part_number": "PT-000001"}',
                                    },
                                }
                            ],
                        },
                    }
                ],
            },
        )

    reply, _ = run_with_transport(responder, messages=[{"role": "user", "content": "Tra mã PT-000001"}])

    assert reply.content is None
    assert len(reply.tool_calls) == 1
    assert reply.tool_calls[0].id == "call_abc"
    assert reply.tool_calls[0].name == "get_part_by_code"
    assert reply.tool_calls[0].arguments_raw == '{"part_number": "PT-000001"}'


def test_provider_requires_configuration() -> None:
    settings = make_settings(openai_api_key=None)
    provider = OpenAIProvider(settings)
    assert provider.is_configured is False

    with pytest.raises(LLMNotConfiguredError):
        asyncio.run(provider.generate_reply([{"role": "user", "content": "hi"}]))

    bad_key_provider = OpenAIProvider(make_settings(openai_api_key="sk-bad\nkey"))
    with pytest.raises(LLMNotConfiguredError):
        asyncio.run(bad_key_provider.generate_reply([{"role": "user", "content": "hi"}]))


@pytest.mark.parametrize(
    ("responder", "expected_error"),
    [
        (lambda req: (_ for _ in ()).throw(httpx.ReadTimeout("timeout", request=req)), LLMTimeoutError),
        (lambda req: (_ for _ in ()).throw(httpx.ConnectError("refused", request=req)), LLMConnectionError),
        (lambda req: httpx.Response(429, json={"error": {"message": "rate limit"}}), LLMRateLimitError),
        (lambda req: httpx.Response(500, json={"error": {"message": "internal"}}), LLMProviderError),
        (lambda req: httpx.Response(200, text="<html>bad gateway</html>"), LLMResponseError),
        (lambda req: httpx.Response(200, json={"choices": []}), LLMResponseError),
        (lambda req: httpx.Response(200, json={"choices": [{"message": {"role": "assistant", "content": "  "}}]}), LLMResponseError),
    ],
)
def test_provider_maps_errors_without_leaking_api_key(
    responder: Callable[[httpx.Request], httpx.Response],
    expected_error: type[LLMProviderError],
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.DEBUG, logger="app.parts_assistant.llm.provider")

    with pytest.raises(expected_error) as exc_info:
        run_with_transport(responder, messages=[{"role": "user", "content": "hi"}])

    assert API_KEY not in str(exc_info.value)
    assert API_KEY not in "".join(traceback.format_exception(exc_info.value))
    assert API_KEY not in caplog.text


def test_provider_closes_only_owned_client() -> None:
    async def scenario() -> None:
        owned = OpenAIProvider(make_settings())
        async with owned:
            assert owned._client is not None
            raw = owned._client
        assert owned._client is None
        assert raw.is_closed

        external = httpx.AsyncClient(transport=httpx.MockTransport(lambda req: httpx.Response(200, json={})))
        async with OpenAIProvider(make_settings(), client=external):
            pass
        assert not external.is_closed
        await external.aclose()

    asyncio.run(scenario())


@pytest.mark.parametrize(("model", "expect_temperature"), [("gpt-4o-mini", True), ("gpt-5-mini", False), ("o4-mini", False)])
def test_provider_omits_temperature_for_reasoning_models(model: str, expect_temperature: bool) -> None:
    def responder(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"id": "cmpl", "choices": [{"index": 0, "message": {"role": "assistant", "content": "OK"}}]},
        )

    _, requests = run_with_transport(
        responder,
        messages=[{"role": "user", "content": "hi"}],
        settings=make_settings(openai_model=model),
    )

    sent = json.loads(requests[0].content)
    assert ("temperature" in sent) is expect_temperature


def test_provider_extracts_safe_error_code_without_leaking_key() -> None:
    def responder(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            401,
            json={"error": {"message": f"Invalid key {API_KEY}", "type": "invalid_request_error", "code": "invalid_api_key"}},
        )

    with pytest.raises(LLMProviderError) as exc_info:
        run_with_transport(responder, messages=[{"role": "user", "content": "hi"}])

    assert exc_info.value.status_code == 401
    assert exc_info.value.error_code == "invalid_api_key"
    assert API_KEY not in str(exc_info.value)
