"""Read-only Parts Backend tools exposed to the AI Parts Assistant."""

from __future__ import annotations

from functools import partial
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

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
    sanitize_items,
    sanitize_page,
    sanitize_part_detail,
    sanitize_part_inventory,
    sanitize_part_summary,
    sanitize_substitute,
)

MAX_PART_NUMBER_LENGTH = 64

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
)

class _ToolArguments(BaseModel):
    model_config = ConfigDict(extra="forbid")


class _PartNumberArguments(_ToolArguments):
    part_number: str = Field(min_length=1, max_length=MAX_PART_NUMBER_LENGTH)

    @field_validator("part_number")
    @classmethod
    def reject_invalid_part_number(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized or normalized in {".", ".."} or any(ord(char) < 32 or ord(char) == 127 for char in normalized):
            raise ValueError("part_number must be a valid non-empty identifier")
        return normalized


class SearchPartsArguments(_ToolArguments):
    keyword: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    status: CommercialStatus | None = None
    page: int | None = Field(default=None, ge=0)
    size: int = Field(default=DEFAULT_TOOL_PAGE_SIZE, ge=1, le=MAX_TOOL_PAGE_SIZE)


class GetPartByCodeArguments(_PartNumberArguments):
    pass


class GetPartByIdArguments(_ToolArguments):
    part_id: UUID


class CheckInventoryArguments(_ToolArguments):
    keyword: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    status: InventoryStatus | None = None
    location: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    page: int | None = Field(default=None, ge=0)
    size: int = Field(default=DEFAULT_TOOL_PAGE_SIZE, ge=1, le=MAX_TOOL_PAGE_SIZE)


class ListLowStockPartsArguments(_ToolArguments):
    keyword: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    location: str | None = Field(default=None, max_length=MAX_TEXT_ARGUMENT_LENGTH)
    page: int | None = Field(default=None, ge=0)
    size: int = Field(default=DEFAULT_TOOL_PAGE_SIZE, ge=1, le=MAX_TOOL_PAGE_SIZE)


class ListSubstitutesByIdArguments(_ToolArguments):
    part_id: UUID
    in_stock_only: bool | None = None


class GetSubstitutesArguments(_PartNumberArguments):
    in_stock_only: bool | None = None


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


def register_parts_tools(registry: ToolRegistry, client: PartsApiClient) -> None:
    """Bind all read-only Parts tools to a registry; the JWT never reaches the registry."""

    registry.bind(
        "search_parts",
        make_tool_handler(SearchPartsArguments, partial(_search_parts, client)),
        parameters_model=SearchPartsArguments,
    )
    registry.bind(
        "get_part_by_code",
        make_tool_handler(GetPartByCodeArguments, partial(_get_part_by_code, client)),
        parameters_model=GetPartByCodeArguments,
    )
    registry.bind(
        "get_part_by_id",
        make_tool_handler(GetPartByIdArguments, partial(_get_part_by_id, client)),
        parameters_model=GetPartByIdArguments,
    )
    registry.bind(
        "check_inventory",
        make_tool_handler(CheckInventoryArguments, partial(_check_inventory, client)),
        parameters_model=CheckInventoryArguments,
    )
    registry.bind(
        "list_low_stock_parts",
        make_tool_handler(ListLowStockPartsArguments, partial(_list_low_stock_parts, client)),
        parameters_model=ListLowStockPartsArguments,
    )
    registry.bind(
        "list_substitutes_by_id",
        make_tool_handler(ListSubstitutesByIdArguments, partial(_list_substitutes_by_id, client)),
        parameters_model=ListSubstitutesByIdArguments,
    )
    registry.bind(
        "get_substitutes",
        make_tool_handler(GetSubstitutesArguments, partial(_get_substitutes, client)),
        parameters_model=GetSubstitutesArguments,
    )


def build_parts_tool_registry(client: PartsApiClient) -> ToolRegistry:
    """Create a read-only ToolRegistry with all 7 executable Parts tools bound."""

    registry = ToolRegistry(READ_ONLY_PARTS_TOOLS)
    register_parts_tools(registry, client)
    return registry
