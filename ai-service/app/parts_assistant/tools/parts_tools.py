"""Read-only Parts Backend tools exposed to the AI Parts Assistant."""

from __future__ import annotations

from functools import partial
from typing import Any, Awaitable, Callable
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.parts_assistant._normalization import normalize_part_number
from app.parts_assistant.clients.models import CommercialStatus, InventoryStatus
from app.parts_assistant.clients.parts_client import PartsApiClient
from app.parts_assistant.tools.base import (
    DEFAULT_TOOL_PAGE_SIZE,
    MAX_TEXT_ARGUMENT_LENGTH,
    MAX_TOOL_PAGE_SIZE,
    make_tool_handler,
)
from app.parts_assistant.tools.registry import ToolDefinition, ToolRegistry
from app.parts_assistant.tools.sanitizer import (
    sanitize_backorder,
    sanitize_items,
    sanitize_job_card_part,
    sanitize_job_card_preview,
    sanitize_page,
    sanitize_part_detail,
    sanitize_part_inventory,
    sanitize_part_summary,
    sanitize_reorder_suggestion,
    sanitize_substitute,
)

MAX_PART_NUMBER_LENGTH = 64
PAGE_FIELD_DESCRIPTION = "0-based page index (0 is the first page). Omit or pass 0 for the first page."
SIZE_FIELD_DESCRIPTION = f"Number of items per page (1..{MAX_TOOL_PAGE_SIZE}, default {DEFAULT_TOOL_PAGE_SIZE})."

READ_ONLY_PARTS_TOOLS: tuple[ToolDefinition, ...] = (
    ToolDefinition(
        name="search_parts",
        description="Search the parts catalog by keyword.",
        http_method="GET",
        path_template="/api/v1/parts",
    ),
    ToolDefinition(
        name="get_part_by_id",
        description="Get part details by part UUID.",
        http_method="GET",
        path_template="/api/v1/parts/{id}",
    ),
    ToolDefinition(
        name="get_part_by_code",
        description="Get part details by part number.",
        http_method="GET",
        path_template="/api/v1/parts/code/{partNumber}",
    ),
    ToolDefinition(
        name="check_inventory",
        description="Check inventory quantities and warehouse location.",
        http_method="GET",
        path_template="/api/v1/parts/inventory",
    ),
    ToolDefinition(
        name="list_low_stock_parts",
        description="List parts at or below safety stock.",
        http_method="GET",
        path_template="/api/v1/parts/inventory/low-stock",
    ),
    ToolDefinition(
        name="list_reorder_suggestions",
        description=(
            "List read-only OEM reorder suggestions including incoming OEM quantity, "
            "suggested order quantity, and reorder reason."
        ),
        http_method="GET",
        path_template="/api/v1/parts/inventory/reorder-suggestions",
    ),
    ToolDefinition(
        name="list_substitutes_by_id",
        description="List substitute parts by part UUID.",
        http_method="GET",
        path_template="/api/v1/parts/{partId}/substitutes",
    ),
    ToolDefinition(
        name="get_substitutes",
        description="Get substitute parts by part number.",
        http_method="GET",
        path_template="/api/v1/parts/code/{partNumber}/substitutes",
    ),
    ToolDefinition(
        name="get_job_card_parts",
        description="List parts requested and issued for a workshop job card UUID.",
        http_method="GET",
        path_template="/api/v1/parts/job-cards/{jobCardId}",
    ),
    ToolDefinition(
        name="preview_job_card_parts",
        description=(
            "Preview read-only stock sufficiency and shortages for a workshop job card UUID "
            "without modifying inventory."
        ),
        http_method="GET",
        path_template="/api/v1/parts/job-cards/{jobCardId}/preview",
    ),
    ToolDefinition(
        name="get_job_card_backorders",
        description="List OEM backorders and expected delivery dates linked to a workshop job card UUID.",
        http_method="GET",
        path_template="/api/v1/parts/job-cards/{jobCardId}/backorders",
    ),
)

class _ToolArguments(BaseModel):
    model_config = ConfigDict(extra="forbid")


class _PartNumberArguments(_ToolArguments):
    part_number: str = Field(min_length=1, max_length=MAX_PART_NUMBER_LENGTH)

    @field_validator("part_number")
    @classmethod
    def reject_invalid_part_number(cls, value: str) -> str:
        return normalize_part_number(value)


class SearchPartsArguments(_ToolArguments):
    keyword: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    status: CommercialStatus | None = None
    page: int | None = Field(default=None, ge=0, description=PAGE_FIELD_DESCRIPTION)
    size: int = Field(default=DEFAULT_TOOL_PAGE_SIZE, ge=1, le=MAX_TOOL_PAGE_SIZE, description=SIZE_FIELD_DESCRIPTION)


class GetPartByCodeArguments(_PartNumberArguments):
    pass


class GetPartByIdArguments(_ToolArguments):
    part_id: UUID


class CheckInventoryArguments(_ToolArguments):
    keyword: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    status: InventoryStatus | None = None
    location: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    page: int | None = Field(default=None, ge=0, description=PAGE_FIELD_DESCRIPTION)
    size: int = Field(default=DEFAULT_TOOL_PAGE_SIZE, ge=1, le=MAX_TOOL_PAGE_SIZE, description=SIZE_FIELD_DESCRIPTION)


class ListLowStockPartsArguments(_ToolArguments):
    keyword: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    location: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    page: int | None = Field(default=None, ge=0, description=PAGE_FIELD_DESCRIPTION)
    size: int = Field(default=DEFAULT_TOOL_PAGE_SIZE, ge=1, le=MAX_TOOL_PAGE_SIZE, description=SIZE_FIELD_DESCRIPTION)


class ListReorderSuggestionsArguments(_ToolArguments):
    keyword: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    location: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    only_suggested: bool = True
    page: int | None = Field(default=None, ge=0, description=PAGE_FIELD_DESCRIPTION)
    size: int = Field(default=DEFAULT_TOOL_PAGE_SIZE, ge=1, le=MAX_TOOL_PAGE_SIZE, description=SIZE_FIELD_DESCRIPTION)


class ListSubstitutesByIdArguments(_ToolArguments):
    part_id: UUID
    in_stock_only: bool | None = None


class GetSubstitutesArguments(_PartNumberArguments):
    in_stock_only: bool | None = None


class JobCardIdArguments(_ToolArguments):
    job_card_id: UUID


async def _search_parts(client: PartsApiClient, arguments: SearchPartsArguments, access_token: str) -> dict[str, Any]:
    page = await client.search_parts(
        access_token=access_token,
        keyword=arguments.keyword,
        status=arguments.status,
        page=arguments.page,
        size=arguments.size,
    )
    return sanitize_page(page, sanitize_part_summary, MAX_TOOL_PAGE_SIZE)


async def _get_part_by_code(
    client: PartsApiClient, arguments: GetPartByCodeArguments, access_token: str
) -> dict[str, Any]:
    part = await client.get_part_by_code(part_number=arguments.part_number, access_token=access_token)
    return sanitize_part_detail(part)


async def _get_part_by_id(client: PartsApiClient, arguments: GetPartByIdArguments, access_token: str) -> dict[str, Any]:
    part = await client.get_part_by_id(part_id=arguments.part_id, access_token=access_token)
    return sanitize_part_detail(part)


async def _check_inventory(
    client: PartsApiClient, arguments: CheckInventoryArguments, access_token: str
) -> dict[str, Any]:
    page = await client.check_inventory(
        access_token=access_token,
        status=arguments.status,
        location=arguments.location,
        keyword=arguments.keyword,
        page=arguments.page,
        size=arguments.size,
    )
    return sanitize_page(page, sanitize_part_inventory, MAX_TOOL_PAGE_SIZE)


async def _list_low_stock_parts(
    client: PartsApiClient, arguments: ListLowStockPartsArguments, access_token: str
) -> dict[str, Any]:
    page = await client.list_low_stock_parts(
        access_token=access_token,
        location=arguments.location,
        keyword=arguments.keyword,
        page=arguments.page,
        size=arguments.size,
    )
    return sanitize_page(page, sanitize_part_inventory, MAX_TOOL_PAGE_SIZE)


async def _list_reorder_suggestions(
    client: PartsApiClient, arguments: ListReorderSuggestionsArguments, access_token: str
) -> dict[str, Any]:
    page = await client.list_reorder_suggestions(
        access_token=access_token,
        location=arguments.location,
        keyword=arguments.keyword,
        only_suggested=arguments.only_suggested,
        page=arguments.page,
        size=arguments.size,
    )
    return sanitize_page(page, sanitize_reorder_suggestion, MAX_TOOL_PAGE_SIZE)


async def _list_substitutes_by_id(
    client: PartsApiClient, arguments: ListSubstitutesByIdArguments, access_token: str
) -> dict[str, Any]:
    items = await client.list_substitutes_by_id(
        part_id=arguments.part_id,
        access_token=access_token,
        in_stock_only=arguments.in_stock_only,
    )
    return sanitize_items(items, sanitize_substitute, MAX_TOOL_PAGE_SIZE)


async def _get_substitutes(
    client: PartsApiClient, arguments: GetSubstitutesArguments, access_token: str
) -> dict[str, Any]:
    items = await client.get_substitutes(
        part_number=arguments.part_number,
        access_token=access_token,
        in_stock_only=arguments.in_stock_only,
    )
    return sanitize_items(items, sanitize_substitute, MAX_TOOL_PAGE_SIZE)


async def _get_job_card_parts(
    client: PartsApiClient, arguments: JobCardIdArguments, access_token: str
) -> dict[str, Any]:
    items = await client.get_job_card_parts(job_card_id=arguments.job_card_id, access_token=access_token)
    return sanitize_items(items, sanitize_job_card_part, MAX_TOOL_PAGE_SIZE)


async def _preview_job_card_parts(
    client: PartsApiClient, arguments: JobCardIdArguments, access_token: str
) -> dict[str, Any]:
    preview = await client.preview_job_card_parts(job_card_id=arguments.job_card_id, access_token=access_token)
    return sanitize_job_card_preview(preview, MAX_TOOL_PAGE_SIZE)


async def _get_job_card_backorders(
    client: PartsApiClient, arguments: JobCardIdArguments, access_token: str
) -> dict[str, Any]:
    orders = await client.get_job_card_backorders(job_card_id=arguments.job_card_id, access_token=access_token)
    return sanitize_items(orders, lambda order: sanitize_backorder(order, MAX_TOOL_PAGE_SIZE), MAX_TOOL_PAGE_SIZE)


_TOOL_BINDINGS: tuple[tuple[str, type[BaseModel], Callable[..., Awaitable[dict[str, Any]]]], ...] = (
    ("search_parts", SearchPartsArguments, _search_parts),
    ("get_part_by_code", GetPartByCodeArguments, _get_part_by_code),
    ("get_part_by_id", GetPartByIdArguments, _get_part_by_id),
    ("check_inventory", CheckInventoryArguments, _check_inventory),
    ("list_low_stock_parts", ListLowStockPartsArguments, _list_low_stock_parts),
    ("list_reorder_suggestions", ListReorderSuggestionsArguments, _list_reorder_suggestions),
    ("list_substitutes_by_id", ListSubstitutesByIdArguments, _list_substitutes_by_id),
    ("get_substitutes", GetSubstitutesArguments, _get_substitutes),
    ("get_job_card_parts", JobCardIdArguments, _get_job_card_parts),
    ("preview_job_card_parts", JobCardIdArguments, _preview_job_card_parts),
    ("get_job_card_backorders", JobCardIdArguments, _get_job_card_backorders),
)


def register_parts_tools(registry: ToolRegistry, client: PartsApiClient) -> None:
    """Bind all read-only Parts tools to a registry; the JWT never reaches the registry."""

    for tool_name, arguments_model, fn in _TOOL_BINDINGS:
        registry.bind(
            tool_name,
            make_tool_handler(arguments_model, partial(fn, client)),
            parameters_model=arguments_model,
        )


def build_parts_tool_registry(client: PartsApiClient) -> ToolRegistry:
    """Create a read-only ToolRegistry with all 11 executable Parts tools bound."""

    registry = ToolRegistry(READ_ONLY_PARTS_TOOLS)
    register_parts_tools(registry, client)
    return registry
