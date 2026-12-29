"""OpenAI Chat Completions provider using httpx (no external OpenAI SDK required)."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Protocol

import httpx

from app.parts_assistant.config import PartsAssistantSettings

logger = logging.getLogger(__name__)

CHAT_COMPLETIONS_PATH = "/chat/completions"
DEFAULT_TEMPERATURE = 0.2
_FIXED_TEMPERATURE_MODEL_PREFIXES = ("o1", "o3", "o4", "gpt-5")
_MAX_ERROR_CODE_LENGTH = 64


class LLMProviderError(Exception):
    """Base error for failures communicating with the LLM provider."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        error_code: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code


class LLMNotConfiguredError(LLMProviderError):
    """Raised when OPENAI_API_KEY or OPENAI_MODEL is missing."""


class LLMTimeoutError(LLMProviderError):
    """Raised when the LLM provider does not answer in time."""


class LLMConnectionError(LLMProviderError):
    """Raised when the LLM provider cannot be reached."""


class LLMRateLimitError(LLMProviderError):
    """Raised when the LLM provider responds with HTTP 429."""


class LLMResponseError(LLMProviderError):
    """Raised when the LLM provider returns an unexpected response shape."""


@dataclass(frozen=True)
class LLMToolCall:
    id: str
    name: str
    arguments_raw: str


@dataclass(frozen=True)
class LLMReply:
    content: str | None
    tool_calls: tuple[LLMToolCall, ...] = ()


class LLMProvider(Protocol):
    @property
    def is_configured(self) -> bool: ...

    async def generate_reply(
        self,
        messages: list[dict[str, Any]],
        *,
        tools: list[dict[str, Any]] | None = None,
    ) -> LLMReply: ...


def _supports_custom_temperature(model: str) -> bool:
    normalized = model.strip().lower()
    return not normalized.startswith(_FIXED_TEMPERATURE_MODEL_PREFIXES)


def _extract_error_code(response: httpx.Response) -> str | None:
    try:
        payload = response.json()
    except ValueError:
        return None
    if not isinstance(payload, dict):
        return None
    error_obj = payload.get("error")
    if not isinstance(error_obj, dict):
        return None
    raw = error_obj.get("code") or error_obj.get("type")
    if not isinstance(raw, str):
        return None
    cleaned = "".join(ch for ch in raw.strip() if ch.isalnum() or ch in {"_", "-", "."})
    return cleaned[:_MAX_ERROR_CODE_LENGTH] or None


def _parse_chat_completion(payload: Any) -> LLMReply:
    if not isinstance(payload, dict):
        raise LLMResponseError("LLM provider returned a non-object JSON payload")
    choices = payload.get("choices")
    if not isinstance(choices, list) or not choices or not isinstance(choices[0], dict):
        raise LLMResponseError("LLM provider response is missing choices")
    message = choices[0].get("message")
    if not isinstance(message, dict):
        raise LLMResponseError("LLM provider response is missing choice message")

    raw_content = message.get("content")
    if raw_content is not None and not isinstance(raw_content, str):
        raise LLMResponseError("LLM provider returned non-text message content")

    raw_tool_calls = message.get("tool_calls")
    parsed_calls: list[LLMToolCall] = []
    if raw_tool_calls is not None:
        if not isinstance(raw_tool_calls, list):
            raise LLMResponseError("LLM provider returned invalid tool_calls")
        for item in raw_tool_calls:
            if not isinstance(item, dict) or item.get("type") != "function":
                raise LLMResponseError("LLM provider returned an unsupported tool call entry")
            call_id = item.get("id")
            function_spec = item.get("function")
            if not isinstance(call_id, str) or not call_id.strip() or not isinstance(function_spec, dict):
                raise LLMResponseError("LLM provider returned an incomplete tool call")
            name = function_spec.get("name")
            arguments = function_spec.get("arguments")
            if not isinstance(name, str) or not name.strip() or not isinstance(arguments, str):
                raise LLMResponseError("LLM provider returned invalid tool call function details")
            parsed_calls.append(LLMToolCall(id=call_id.strip(), name=name.strip(), arguments_raw=arguments))

    if (raw_content is None or not raw_content.strip()) and not parsed_calls:
        raise LLMResponseError("LLM provider returned an empty reply with no tool calls")

    return LLMReply(content=raw_content, tool_calls=tuple(parsed_calls))


class OpenAIProvider:
    """Async OpenAI Chat Completions client built on httpx.AsyncClient."""

    def __init__(
        self,
        settings: PartsAssistantSettings,
        *,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self._settings = settings
        self._base_url = settings.openai_base_url.rstrip("/")
        self._timeout = httpx.Timeout(settings.openai_timeout_seconds)
        self._client = client
        self._owns_client = client is None

    @classmethod
    def from_settings(
        cls,
        settings: PartsAssistantSettings,
        *,
        client: httpx.AsyncClient | None = None,
    ) -> "OpenAIProvider":
        return cls(settings, client=client)

    @property
    def is_configured(self) -> bool:
        return bool(self._settings.openai_api_key and self._settings.openai_model)

    async def __aenter__(self) -> "OpenAIProvider":
        if self._client is None:
            self._client = httpx.AsyncClient(
                headers={"Accept": "application/json"},
                follow_redirects=False,
            )
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        await self.aclose()

    async def aclose(self) -> None:
        if self._client is not None and self._owns_client:
            await self._client.aclose()
        self._client = None

    def _http_client(self) -> httpx.AsyncClient:
        if self._client is None:
            raise RuntimeError(
                "OpenAIProvider is not open; use 'async with OpenAIProvider(...)' or pass an httpx.AsyncClient"
            )
        return self._client

    async def generate_reply(
        self,
        messages: list[dict[str, Any]],
        *,
        tools: list[dict[str, Any]] | None = None,
    ) -> LLMReply:
        if not self.is_configured:
            raise LLMNotConfiguredError("OpenAI provider is not configured")
        api_key = (self._settings.openai_api_key or "").strip()
        if not api_key or not all(33 <= ord(char) <= 126 for char in api_key):
            raise LLMNotConfiguredError("OpenAI API key is invalid")

        model = self._settings.openai_model or ""
        body: dict[str, Any] = {
            "model": model,
            "messages": messages,
        }
        if _supports_custom_temperature(model):
            body["temperature"] = DEFAULT_TEMPERATURE
        if tools:
            body["tools"] = tools
            body["tool_choice"] = "auto"

        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        }
        client = self._http_client()
        try:
            response = await client.post(
                f"{self._base_url}{CHAT_COMPLETIONS_PATH}",
                json=body,
                headers=headers,
                timeout=self._timeout,
            )
        except httpx.TimeoutException as exc:
            raise LLMTimeoutError(f"OpenAI API timed out after {self._timeout.read} seconds") from exc
        except httpx.RequestError as exc:
            raise LLMConnectionError("Could not reach OpenAI API") from exc

        logger.debug("openai_api POST %s status=%s", CHAT_COMPLETIONS_PATH, response.status_code)

        if response.status_code == 429:
            raise LLMRateLimitError(
                "OpenAI API rate limit exceeded",
                status_code=429,
                error_code=_extract_error_code(response),
            )
        if not response.is_success:
            raise LLMProviderError(
                f"OpenAI API responded with HTTP {response.status_code}",
                status_code=response.status_code,
                error_code=_extract_error_code(response),
            )

        try:
            payload = response.json()
        except ValueError as exc:
            raise LLMResponseError("OpenAI API returned a non-JSON body", status_code=response.status_code) from exc

        return _parse_chat_completion(payload)
