"""Read-only HTTP client for the Parts Backend REST API."""

from __future__ import annotations

import logging
from enum import Enum
from typing import Any, TypeVar
from urllib.parse import quote
from uuid import UUID

import httpx
from pydantic import TypeAdapter, ValidationError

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
from app.parts_assistant.clients.models import (
    CommercialStatus,
    InventoryStatus,
    Page,
    PartDetail,
    PartInventory,
    PartSubstituteItem,
    PartSummary,
)
from app.parts_assistant.config import PartsAssistantSettings

logger = logging.getLogger(__name__)

PARTS_BASE_PATH = "/api/v1/parts"
MAX_PAGE_SIZE = 100
MAX_BACKEND_MESSAGE_LENGTH = 500

CATALOG_SORT_PROPERTIES = frozenset(
    {"partNumber", "partName", "retailPrice", "unitCost", "warrantyMonths", "minSafetyStock", "unit", "partId"}
)
INVENTORY_SORT_PROPERTIES = frozenset(
    {
        "partNumber",
        "partName",
        "warehouseLocation",
        "quantityOnHand",
        "quantityReserved",
        "quantityAvailable",
        "retailPrice",
        "minSafetyStock",
        "incomingQuantity",
        "suggestedOrderQuantity",
    }
)

_STATUS_ERRORS: dict[int, type[PartsApiError]] = {
    400: PartsApiBadRequestError,
    401: PartsApiAuthenticationError,
    403: PartsApiPermissionError,
    404: PartsApiNotFoundError,
    429: PartsApiRateLimitError,
}

_T = TypeVar("_T")
_PART_SUMMARY_PAGE: TypeAdapter[Page[PartSummary]] = TypeAdapter(Page[PartSummary])
_PART_DETAIL: TypeAdapter[PartDetail] = TypeAdapter(PartDetail)
_PART_INVENTORY_PAGE: TypeAdapter[Page[PartInventory]] = TypeAdapter(Page[PartInventory])
_PART_SUBSTITUTES: TypeAdapter[list[PartSubstituteItem]] = TypeAdapter(list[PartSubstituteItem])


def _authorization_header(access_token: str) -> str:
    if not isinstance(access_token, str):
        raise MissingAccessTokenError("access_token must be a non-empty JWT string")
    token = access_token.strip()
    if token.lower() == "bearer":
        token = ""
    elif token[:7].lower() == "bearer ":
        token = token[7:].strip()
    if not token or not all(33 <= ord(char) <= 126 for char in token):
        raise MissingAccessTokenError("access_token must be a non-empty JWT string")
    return f"Bearer {token}"


def _part_number_segment(part_number: str) -> str:
    normalized = part_number.strip() if isinstance(part_number, str) else ""
    if not normalized or normalized in {".", ".."} or any(ord(char) < 32 or ord(char) == 127 for char in normalized):
        raise ValueError("part_number must be a valid non-empty identifier")
    return quote(normalized, safe="")


def _part_id_segment(part_id: str | UUID) -> str:
    try:
        return str(UUID(str(part_id)))
    except (AttributeError, TypeError, ValueError) as exc:
        raise ValueError("part_id must be a valid UUID") from exc


def _normalize_sort(sort: str, allowed_properties: frozenset[str]) -> str:
    parts = [part.strip() for part in sort.split(",")]
    if len(parts) > 2 or parts[0] not in allowed_properties:
        raise ValueError(f"sort property must be one of {sorted(allowed_properties)}")
    if len(parts) == 2 and parts[1].lower() not in ("asc", "desc"):
        raise ValueError("sort direction must be 'asc' or 'desc'")
    direction = parts[1].lower() if len(parts) == 2 else "asc"
    return f"{parts[0]},{direction}"


def _paging_params(
    *, page: int | None, size: int | None, sort: str | None, allowed_sort: frozenset[str]
) -> dict[str, Any]:
    params: dict[str, Any] = {}
    if page is not None:
        if page < 0:
            raise ValueError("page must be greater than or equal to 0")
        params["page"] = page
    if size is not None:
        if not 1 <= size <= MAX_PAGE_SIZE:
            raise ValueError(f"size must be between 1 and {MAX_PAGE_SIZE}")
        params["size"] = size
    if sort is not None:
        params["sort"] = _normalize_sort(sort, allowed_sort)
    return params


def _enum_value(enum_class: type[Enum], value: Any) -> str:
    try:
        return str(enum_class(value).value)
    except ValueError as exc:
        raise ValueError(f"invalid {enum_class.__name__}: {value!r}") from exc


def _backend_message(response: httpx.Response) -> str | None:
    try:
        payload = response.json()
    except ValueError:
        return None
    if not isinstance(payload, dict):
        return None
    message = payload.get("message")
    if not isinstance(message, str):
        return None
    return message[:MAX_BACKEND_MESSAGE_LENGTH]


def _raise_for_status(response: httpx.Response, path: str) -> None:
    if response.is_success:
        return
    status_code = response.status_code
    backend_message = _backend_message(response)
    detail = f"Parts Backend responded {status_code} for GET {path}"
    if backend_message:
        detail = f"{detail}: {backend_message}"
    error_class = _STATUS_ERRORS.get(status_code)
    if error_class is None:
        error_class = PartsApiServerError if status_code >= 500 else PartsApiError
    raise error_class(detail, status_code=status_code, backend_message=backend_message)


def _extract_data(response: httpx.Response, path: str) -> Any:
    try:
        payload = response.json()
    except ValueError as exc:
        raise PartsApiInvalidResponseError(
            f"Parts Backend returned a non-JSON body for GET {path} (status {response.status_code})"
        ) from exc
    if not isinstance(payload, dict) or payload.get("success") is not True or "data" not in payload:
        raise PartsApiInvalidResponseError(
            f"Parts Backend returned an unexpected envelope for GET {path} (status {response.status_code})"
        )
    return payload["data"]


def _parse(adapter: TypeAdapter[_T], data: Any, path: str) -> _T:
    try:
        return adapter.validate_python(data)
    except ValidationError as exc:
        raise PartsApiInvalidResponseError(f"Parts Backend returned an unexpected payload for GET {path}") from exc


class PartsApiClient:
    """Read-only client for the Parts Backend; the caller's JWT is passed per call and never stored."""

    def __init__(self, base_url: str, timeout_seconds: float, client: httpx.AsyncClient | None = None) -> None:
        self._base_url = base_url.rstrip("/")
        self._timeout = httpx.Timeout(timeout_seconds)
        self._client = client
        self._owns_client = client is None

    @classmethod
    def from_settings(
        cls, settings: PartsAssistantSettings, client: httpx.AsyncClient | None = None
    ) -> "PartsApiClient":
        return cls(settings.parts_service_url, settings.parts_api_timeout_seconds, client=client)

    @property
    def base_url(self) -> str:
        return self._base_url

    async def __aenter__(self) -> "PartsApiClient":
        if self._client is None:
            self._client = httpx.AsyncClient(headers={"Accept": "application/json"})
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        await self.aclose()

    async def aclose(self) -> None:
        if self._client is not None and self._owns_client:
            await self._client.aclose()
        self._client = None

    async def search_parts(
        self,
        *,
        access_token: str,
        keyword: str | None = None,
        status: CommercialStatus | str | None = None,
        page: int | None = None,
        size: int | None = None,
        sort: str | None = None,
    ) -> Page[PartSummary]:
        params = _paging_params(page=page, size=size, sort=sort, allowed_sort=CATALOG_SORT_PROPERTIES)
        if keyword is not None:
            params["keyword"] = keyword
        if status is not None:
            params["status"] = _enum_value(CommercialStatus, status)
        data = await self._get(PARTS_BASE_PATH, access_token=access_token, params=params)
        return _parse(_PART_SUMMARY_PAGE, data, PARTS_BASE_PATH)

    async def get_part_by_code(self, *, part_number: str, access_token: str) -> PartDetail:
        path = f"{PARTS_BASE_PATH}/code/{_part_number_segment(part_number)}"
        data = await self._get(path, access_token=access_token)
        return _parse(_PART_DETAIL, data, path)

    async def get_part_by_id(self, *, part_id: str | UUID, access_token: str) -> PartDetail:
        path = f"{PARTS_BASE_PATH}/{_part_id_segment(part_id)}"
        data = await self._get(path, access_token=access_token)
        return _parse(_PART_DETAIL, data, path)

    async def check_inventory(
        self,
        *,
        access_token: str,
        status: InventoryStatus | str | None = None,
        location: str | None = None,
        keyword: str | None = None,
        page: int | None = None,
        size: int | None = None,
        sort: str | None = None,
    ) -> Page[PartInventory]:
        path = f"{PARTS_BASE_PATH}/inventory"
        params = _paging_params(page=page, size=size, sort=sort, allowed_sort=INVENTORY_SORT_PROPERTIES)
        if status is not None:
            params["status"] = _enum_value(InventoryStatus, status)
        if location is not None:
            params["location"] = location
        if keyword is not None:
            params["keyword"] = keyword
        data = await self._get(path, access_token=access_token, params=params)
        return _parse(_PART_INVENTORY_PAGE, data, path)

    async def list_low_stock_parts(
        self,
        *,
        access_token: str,
        location: str | None = None,
        keyword: str | None = None,
        page: int | None = None,
        size: int | None = None,
        sort: str | None = None,
    ) -> Page[PartInventory]:
        path = f"{PARTS_BASE_PATH}/inventory/low-stock"
        params = _paging_params(page=page, size=size, sort=sort, allowed_sort=INVENTORY_SORT_PROPERTIES)
        if location is not None:
            params["location"] = location
        if keyword is not None:
            params["keyword"] = keyword
        data = await self._get(path, access_token=access_token, params=params)
        return _parse(_PART_INVENTORY_PAGE, data, path)

    async def list_substitutes_by_id(
        self, *, part_id: str | UUID, access_token: str, in_stock_only: bool | None = None
    ) -> list[PartSubstituteItem]:
        path = f"{PARTS_BASE_PATH}/{_part_id_segment(part_id)}/substitutes"
        params: dict[str, Any] = {}
        if in_stock_only is not None:
            params["inStockOnly"] = "true" if in_stock_only else "false"
        data = await self._get(path, access_token=access_token, params=params)
        return _parse(_PART_SUBSTITUTES, data, path)

    async def get_substitutes(
        self, *, part_number: str, access_token: str, in_stock_only: bool | None = None
    ) -> list[PartSubstituteItem]:
        path = f"{PARTS_BASE_PATH}/code/{_part_number_segment(part_number)}/substitutes"
        params: dict[str, Any] = {}
        if in_stock_only is not None:
            params["inStockOnly"] = "true" if in_stock_only else "false"
        data = await self._get(path, access_token=access_token, params=params)
        return _parse(_PART_SUBSTITUTES, data, path)

    def _http_client(self) -> httpx.AsyncClient:
        if self._client is None:
            raise RuntimeError(
                "PartsApiClient is not open; use 'async with PartsApiClient(...)' or pass an httpx.AsyncClient"
            )
        return self._client

    async def _get(self, path: str, *, access_token: str, params: dict[str, Any] | None = None) -> Any:
        headers = {"Accept": "application/json", "Authorization": _authorization_header(access_token)}
        client = self._http_client()
        try:
            response = await client.get(
                f"{self._base_url}{path}",
                params=params or None,
                headers=headers,
                timeout=self._timeout,
            )
        except httpx.TimeoutException as exc:
            raise PartsApiTimeoutError(
                f"Parts Backend timed out for GET {path} after {self._timeout.read} seconds"
            ) from exc
        except httpx.RequestError as exc:
            raise PartsApiConnectionError(f"Could not reach Parts Backend for GET {path}") from exc

        logger.debug("parts_api GET %s status=%s", path, response.status_code)
        _raise_for_status(response, path)
        return _extract_data(response, path)
