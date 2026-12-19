"""Filters Parts Backend payloads before they are handed to the AI layer."""

from __future__ import annotations

from typing import Any, Callable, Sequence, TypeVar

from pydantic import BaseModel

from app.parts_assistant.clients.models import Page, PartDetail, PartInventory, PartSubstituteItem, PartSummary

PART_SUMMARY_FIELDS = (
    "partId",
    "partNumber",
    "partName",
    "unit",
    "retailPrice",
    "quantityOnHand",
    "quantityReserved",
    "quantityAvailable",
    "minSafetyStock",
    "stockStatus",
    "status",
)
PART_DETAIL_FIELDS = (
    "partId",
    "partNumber",
    "partName",
    "unit",
    "retailPrice",
    "warrantyMonths",
    "warehouseLocation",
    "quantityOnHand",
    "quantityReserved",
    "quantityAvailable",
    "minSafetyStock",
    "stockStatus",
    "status",
)
PART_INVENTORY_FIELDS = (
    "partId",
    "partNumber",
    "partName",
    "unit",
    "retailPrice",
    "warehouseLocation",
    "quantityOnHand",
    "quantityReserved",
    "quantityAvailable",
    "minSafetyStock",
    "stockStatus",
)
SUBSTITUTE_FIELDS = (
    "substitutePartId",
    "substitutePartNumber",
    "substitutePartName",
    "unit",
    "retailPrice",
    "warrantyMonths",
    "warehouseLocation",
    "quantityOnHand",
    "quantityReserved",
    "quantityAvailable",
    "stockStatus",
    "commercialStatus",
)

_ModelT = TypeVar("_ModelT", bound=BaseModel)


def _pick(model: _ModelT, fields: tuple[str, ...]) -> dict[str, Any]:
    dumped = model.model_dump(by_alias=True, mode="json")
    return {field: dumped[field] for field in fields if field in dumped}


def sanitize_part_summary(part: PartSummary) -> dict[str, Any]:
    return _pick(part, PART_SUMMARY_FIELDS)


def sanitize_part_detail(part: PartDetail) -> dict[str, Any]:
    return _pick(part, PART_DETAIL_FIELDS)


def sanitize_part_inventory(item: PartInventory) -> dict[str, Any]:
    return _pick(item, PART_INVENTORY_FIELDS)


def sanitize_substitute(item: PartSubstituteItem) -> dict[str, Any]:
    return _pick(item, SUBSTITUTE_FIELDS)


def sanitize_page(
    page: Page[_ModelT], sanitize_item: Callable[[_ModelT], dict[str, Any]], max_items: int
) -> dict[str, Any]:
    return {
        "content": [sanitize_item(item) for item in page.content[:max_items]],
        "page": page.page,
        "size": page.size,
        "totalElements": page.total_elements,
        "totalPages": page.total_pages,
        "first": page.first,
        "last": page.last,
        "truncated": len(page.content) > max_items,
    }


def sanitize_items(
    items: Sequence[_ModelT], sanitize_item: Callable[[_ModelT], dict[str, Any]], max_items: int
) -> dict[str, Any]:
    return {
        "items": [sanitize_item(item) for item in items[:max_items]],
        "truncated": len(items) > max_items,
    }
