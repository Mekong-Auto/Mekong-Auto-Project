"""Errors raised while calling the Parts Backend REST API."""

from __future__ import annotations


class PartsApiError(Exception):
    """Base error for every failure of a Parts Backend call."""

    def __init__(self, message: str, *, status_code: int | None = None, backend_message: str | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.backend_message = backend_message


class MissingAccessTokenError(PartsApiError):
    """No usable JWT was supplied, so no request was sent."""


class PartsApiBadRequestError(PartsApiError):
    """Parts Backend rejected the request (HTTP 400)."""


class PartsApiAuthenticationError(PartsApiError):
    """JWT is missing, invalid or expired (HTTP 401)."""


class PartsApiPermissionError(PartsApiError):
    """The caller is authenticated but not allowed (HTTP 403)."""


class PartsApiNotFoundError(PartsApiError):
    """The requested part or resource does not exist (HTTP 404)."""


class PartsApiRateLimitError(PartsApiError):
    """Parts Backend is rate limiting the caller (HTTP 429)."""


class PartsApiServerError(PartsApiError):
    """Parts Backend failed (HTTP 5xx)."""


class PartsApiTimeoutError(PartsApiError):
    """Parts Backend did not answer within PARTS_API_TIMEOUT_SECONDS."""


class PartsApiConnectionError(PartsApiError):
    """Parts Backend could not be reached."""


class PartsApiInvalidResponseError(PartsApiError):
    """Parts Backend answered with a body that does not match the expected contract."""
