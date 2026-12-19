"""Shared execution contract for AI Parts Assistant tools."""

from __future__ import annotations

from enum import Enum
from typing import Any, Awaitable, Callable

from pydantic import BaseModel, ValidationError

from app.parts_assistant.clients.exceptions import (
    MissingAccessTokenError,
    PartsApiAuthenticationError,
    PartsApiBadRequestError,
    PartsApiConnectionError,
    PartsApiError,
    PartsApiInvalidResponseError,
    PartsApiNotFoundError,
    PartsApiPermissionError,
    PartsApiRateLimitError,
    PartsApiServerError,
    PartsApiTimeoutError,
)

MAX_TOOL_PAGE_SIZE = 20
DEFAULT_TOOL_PAGE_SIZE = 10
MAX_TEXT_ARGUMENT_LENGTH = 100
MAX_VALIDATION_ERRORS = 5

ToolHandler = Callable[[Any, str], Awaitable[dict[str, Any]]]


class ToolStatus(str, Enum):
    OK = "OK"
    INVALID_ARGUMENTS = "INVALID_ARGUMENTS"
    UNAUTHORIZED = "UNAUTHORIZED"
    PERMISSION_DENIED = "PERMISSION_DENIED"
    NOT_FOUND = "NOT_FOUND"
    RATE_LIMITED = "RATE_LIMITED"
    TIMEOUT = "TIMEOUT"
    BACKEND_ERROR = "BACKEND_ERROR"
    BACKEND_UNAVAILABLE = "BACKEND_UNAVAILABLE"


_ERROR_STATUS: tuple[tuple[type[PartsApiError], ToolStatus], ...] = (
    (MissingAccessTokenError, ToolStatus.UNAUTHORIZED),
    (PartsApiAuthenticationError, ToolStatus.UNAUTHORIZED),
    (PartsApiPermissionError, ToolStatus.PERMISSION_DENIED),
    (PartsApiNotFoundError, ToolStatus.NOT_FOUND),
    (PartsApiBadRequestError, ToolStatus.INVALID_ARGUMENTS),
    (PartsApiRateLimitError, ToolStatus.RATE_LIMITED),
    (PartsApiTimeoutError, ToolStatus.TIMEOUT),
    (PartsApiConnectionError, ToolStatus.BACKEND_UNAVAILABLE),
    (PartsApiServerError, ToolStatus.BACKEND_ERROR),
    (PartsApiInvalidResponseError, ToolStatus.BACKEND_ERROR),
)

_STATUS_MESSAGES: dict[ToolStatus, str] = {
    ToolStatus.INVALID_ARGUMENTS: "Invalid tool arguments.",
    ToolStatus.UNAUTHORIZED: "The request is not authenticated or the session has expired.",
    ToolStatus.PERMISSION_DENIED: "The current user is not allowed to access this parts data.",
    ToolStatus.NOT_FOUND: "The requested parts data was not found.",
    ToolStatus.RATE_LIMITED: "The parts service is rate limiting requests; try again later.",
    ToolStatus.TIMEOUT: "The parts service did not respond in time.",
    ToolStatus.BACKEND_ERROR: "The parts service returned an error.",
    ToolStatus.BACKEND_UNAVAILABLE: "The parts service is unreachable.",
}


def success_result(data: dict[str, Any]) -> dict[str, Any]:
    return {"success": True, "status": ToolStatus.OK.value, "data": data, "error": None}


def error_result(status: ToolStatus, message: str) -> dict[str, Any]:
    return {"success": False, "status": status.value, "data": None, "error": {"status": status.value, "message": message}}


def status_for_error(error: PartsApiError) -> ToolStatus:
    for error_type, status in _ERROR_STATUS:
        if isinstance(error, error_type):
            return status
    return ToolStatus.BACKEND_ERROR


def _validation_message(exc: ValidationError) -> str:
    problems = []
    for error in exc.errors(include_url=False, include_context=False)[:MAX_VALIDATION_ERRORS]:
        location = ".".join(str(part) for part in error["loc"]) or "arguments"
        problems.append(f"{location}: {error['msg']}")
    return f"Invalid tool arguments: {'; '.join(problems)}"


def make_tool_handler(
    arguments_model: type[BaseModel], call: Callable[[BaseModel, str], Awaitable[dict[str, Any]]]
) -> ToolHandler:
    """Wrap a client call with argument validation, error mapping and the result envelope."""

    async def handler(arguments: Any, access_token: str) -> dict[str, Any]:
        try:
            validated = arguments_model.model_validate(arguments)
        except ValidationError as exc:
            return error_result(ToolStatus.INVALID_ARGUMENTS, _validation_message(exc))
        try:
            data = await call(validated, access_token)
        except PartsApiError as exc:
            status = status_for_error(exc)
            return error_result(status, _STATUS_MESSAGES[status])
        return success_result(data)

    return handler
