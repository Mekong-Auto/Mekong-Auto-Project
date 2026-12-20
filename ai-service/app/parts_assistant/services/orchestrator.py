"""Conversation orchestration and bounded read-only tool calling for AI Parts Assistant."""

from __future__ import annotations

import json
import logging
from typing import Any
from uuid import uuid4

from app.parts_assistant.api.schemas import ChatResponse
from app.parts_assistant.config import PartsAssistantSettings
from app.parts_assistant.llm.provider import (
    LLMConnectionError,
    LLMProvider,
    LLMProviderError,
    LLMRateLimitError,
    LLMTimeoutError,
    LLMToolCall,
)
from app.parts_assistant.services.memory import ConversationMemoryStore, derive_owner_key
from app.parts_assistant.tools.base import ToolStatus, error_result
from app.parts_assistant.tools.registry import ToolRegistry, UnknownToolError

logger = logging.getLogger(__name__)

PLACEHOLDER_ANSWER = (
    "AI Parts Assistant skeleton is active. LLM and Parts Backend integration is not implemented yet."
)
PLACEHOLDER_STATUS = "placeholder"
OK_STATUS = "ok"
MAX_TOOL_CALLS_REACHED_STATUS = "max_tool_calls_reached"

MAX_TOOL_CALLS_PER_TURN = 8

SYSTEM_PROMPT = (
    "Bạn là trợ lý AI tra cứu phụ tùng của đại lý ô tô 3S Mekong Auto (chế độ chỉ đọc).\n"
    "Quy tắc bắt buộc:\n"
    "1. Chỉ sử dụng dữ liệu trả về từ các công cụ tra cứu; không tự bịa mã phụ tùng, tồn kho, vị trí kho hay giá bán.\n"
    "2. Chỉ hỗ trợ tra cứu (read-only). Từ chối mọi yêu cầu tạo, sửa, xóa, xuất kho hoặc đặt hàng.\n"
    "3. Khi công cụ trả về lỗi (UNAUTHORIZED, PERMISSION_DENIED, NOT_FOUND, RATE_LIMITED, TIMEOUT, "
    "BACKEND_ERROR, BACKEND_UNAVAILABLE), phải báo trung thực đúng tình trạng lỗi cho người dùng — "
    "tuyệt đối không biến lỗi xác thực/phân quyền/hệ thống thành 'không tìm thấy phụ tùng' hoặc 'hết hàng'.\n"
    "4. Không suy đoán hay tiết lộ giá nhập/giá vốn hoặc ghi chú nội bộ.\n"
    "5. Trả lời ngắn gọn, rõ ràng bằng tiếng Việt."
)

_LLM_ERROR_RESPONSES: tuple[tuple[type[LLMProviderError], str, str], ...] = (
    (LLMTimeoutError, "llm_timeout", "Trợ lý AI phản hồi quá thời gian cho phép. Vui lòng thử lại sau."),
    (LLMRateLimitError, "llm_rate_limited", "Hệ thống AI đang quá tải yêu cầu. Vui lòng thử lại sau ít phút."),
    (LLMConnectionError, "llm_unavailable", "Không thể kết nối tới dịch vụ AI. Vui lòng thử lại sau."),
    (LLMProviderError, "llm_error", "Dịch vụ AI tạm thời gặp lỗi. Vui lòng thử lại sau."),
)
MAX_ITERATIONS_ANSWER = "Yêu cầu cần quá nhiều bước tra cứu. Vui lòng nêu rõ hơn mã hoặc tên phụ tùng cần kiểm tra."


def _parse_tool_arguments(arguments_raw: str) -> dict[str, Any] | None:
    try:
        parsed = json.loads(arguments_raw)
    except ValueError:
        return None
    if not isinstance(parsed, dict):
        return None
    return parsed


def _assistant_tool_call_message(content: str | None, tool_calls: tuple[LLMToolCall, ...]) -> dict[str, Any]:
    return {
        "role": "assistant",
        "content": content,
        "tool_calls": [
            {
                "id": call.id,
                "type": "function",
                "function": {"name": call.name, "arguments": call.arguments_raw},
            }
            for call in tool_calls
        ],
    }


def _map_llm_error(exc: LLMProviderError) -> tuple[str, str]:
    for error_type, status, message in _LLM_ERROR_RESPONSES:
        if isinstance(exc, error_type):
            return status, message
    return "llm_error", "Dịch vụ AI tạm thời gặp lỗi. Vui lòng thử lại sau."


class PartsAssistantOrchestrator:
    """Coordinates conversation memory, read-only tools, and bounded LLM tool calling without storing JWTs."""

    def __init__(
        self,
        settings: PartsAssistantSettings,
        *,
        tool_registry: ToolRegistry | None = None,
        memory: ConversationMemoryStore | None = None,
        llm_provider: LLMProvider | None = None,
    ) -> None:
        self._settings = settings
        self._tool_registry = tool_registry
        self._memory = memory
        self._llm_provider = llm_provider

    def tool_schemas(self) -> list[dict[str, Any]]:
        if self._tool_registry is None:
            return []
        return self._tool_registry.export_tool_schemas()

    def get_conversation_history(
        self,
        conversation_id: str,
        *,
        access_token: str | None = None,
        user_id: str | None = None,
    ) -> list[dict[str, str]]:
        if self._memory is None:
            return []
        owner_key = derive_owner_key(user_id=user_id, access_token=access_token)
        messages = self._memory.get_messages(
            owner_key,
            conversation_id,
            ttl_seconds=self._settings.conversation_ttl_seconds,
        )
        return [message.to_llm_dict() for message in messages]

    async def execute_tool(
        self,
        name: str,
        arguments: Any,
        *,
        access_token: str | None,
    ) -> dict[str, Any]:
        if self._tool_registry is None:
            raise RuntimeError("Tool registry is not configured on PartsAssistantOrchestrator")
        return await self._tool_registry.execute(name, arguments, access_token=access_token or "")

    async def _invoke_tool_call(self, call: LLMToolCall, *, access_token: str | None) -> dict[str, Any]:
        arguments = _parse_tool_arguments(call.arguments_raw)
        if arguments is None:
            return error_result(ToolStatus.INVALID_ARGUMENTS, "Tool arguments must be a valid JSON object.")
        if self._tool_registry is None:
            return error_result(ToolStatus.BACKEND_UNAVAILABLE, "Parts tools are not configured.")
        try:
            return await self.execute_tool(call.name, arguments, access_token=access_token)
        except UnknownToolError:
            return error_result(ToolStatus.INVALID_ARGUMENTS, "Requested tool is not available.")

    async def chat(
        self,
        message: str,
        conversation_id: str | None = None,
        *,
        access_token: str | None = None,
        user_id: str | None = None,
    ) -> ChatResponse:
        resolved_conversation_id = conversation_id or str(uuid4())
        owner_key = derive_owner_key(user_id=user_id, access_token=access_token)

        prior_messages: list[dict[str, Any]] = []
        if self._memory is not None:
            stored = self._memory.get_messages(
                owner_key,
                resolved_conversation_id,
                ttl_seconds=self._settings.conversation_ttl_seconds,
            )
            prior_messages = [entry.to_llm_dict() for entry in stored]

        if self._llm_provider is None or not self._llm_provider.is_configured:
            if self._memory is not None:
                self._memory.append_turn(
                    owner_key,
                    resolved_conversation_id,
                    user_message=message,
                    assistant_message=PLACEHOLDER_ANSWER,
                    ttl_seconds=self._settings.conversation_ttl_seconds,
                    max_messages=self._settings.max_conversation_messages,
                )
            return ChatResponse(
                conversation_id=resolved_conversation_id,
                answer=PLACEHOLDER_ANSWER,
                status=PLACEHOLDER_STATUS,
            )

        llm_messages: list[dict[str, Any]] = [
            {"role": "system", "content": SYSTEM_PROMPT},
            *prior_messages,
            {"role": "user", "content": message},
        ]
        tools = self.tool_schemas() or None

        for iteration in range(self._settings.max_tool_iterations):
            try:
                reply = await self._llm_provider.generate_reply(llm_messages, tools=tools)
            except LLMProviderError as exc:
                status, fallback_answer = _map_llm_error(exc)
                logger.warning("parts_assistant llm_error status=%s", status)
                return ChatResponse(
                    conversation_id=resolved_conversation_id,
                    answer=fallback_answer,
                    status=status,
                )

            if not reply.tool_calls:
                answer = (reply.content or "").strip()
                if not answer:
                    return ChatResponse(
                        conversation_id=resolved_conversation_id,
                        answer="Dịch vụ AI tạm thời gặp lỗi. Vui lòng thử lại sau.",
                        status="llm_error",
                    )
                if self._memory is not None:
                    self._memory.append_turn(
                        owner_key,
                        resolved_conversation_id,
                        user_message=message,
                        assistant_message=answer,
                        ttl_seconds=self._settings.conversation_ttl_seconds,
                        max_messages=self._settings.max_conversation_messages,
                    )
                return ChatResponse(
                    conversation_id=resolved_conversation_id,
                    answer=answer,
                    status=OK_STATUS,
                )

            if iteration == self._settings.max_tool_iterations - 1:
                break

            bounded_calls = reply.tool_calls[:MAX_TOOL_CALLS_PER_TURN]
            llm_messages.append(_assistant_tool_call_message(reply.content, bounded_calls))
            for call in bounded_calls:
                result = await self._invoke_tool_call(call, access_token=access_token)
                llm_messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": call.id,
                        "content": json.dumps(result, ensure_ascii=False),
                    }
                )

        return ChatResponse(
            conversation_id=resolved_conversation_id,
            answer=MAX_ITERATIONS_ANSWER,
            status=MAX_TOOL_CALLS_REACHED_STATUS,
        )
