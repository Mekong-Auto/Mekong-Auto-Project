"""Filters Parts Backend payloads before they are handed to the AI layer."""

from __future__ import annotations

from typing import Any, Callable, Sequence, TypeVar

from pydantic import BaseModel

from app.parts_assistant.clients.models import (
    JobCardOutboundPreview,
    JobCardPartItem,
    JobCardPartPreviewItem,
    Page,
    PartBackorder,
    PartBackorderItem,
    PartDetail,
    PartInventory,
    PartReorderSuggestion,
    PartSubstituteItem,
    PartSummary,
)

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
REORDER_SUGGESTION_FIELDS = (
    "partId",
    "partNumber",
    "partName",
    "unit",
    "commercialStatus",
    "quantityOnHand",
    "quantityReserved",
    "quantityAvailable",
    "minSafetyStock",
    "incomingQuantity",
    "suggestedOrderQuantity",
    "warehouseLocation",
    "reason",
)
JOB_CARD_PART_FIELDS = (
    "itemId",
    "jobCardId",
    "partId",
    "partNumber",
    "partName",
    "unit",
    "quantityRequested",
    "quantityIssued",
    "unitPrice",
    "totalAmount",
    "status",
    "issuedAt",
)
JOB_CARD_PREVIEW_SUMMARY_FIELDS = (
    "jobCardId",
    "totalItems",
    "eligibleItemsCount",
    "sufficientItemsCount",
    "insufficientItemsCount",
    "completedItemsCount",
    "allSufficient",
    "canProceedToIssue",
    "previewAt",
    "note",
)
JOB_CARD_PREVIEW_ITEM_FIELDS = (
    "itemId",
    "partId",
    "partNumber",
    "partName",
    "unit",
    "unitPrice",
    "quantityRequested",
    "quantityIssued",
    "quantityRemaining",
    "quantityOnHand",
    "quantityReserved",
    "quantityAvailable",
    "status",
    "fulfillmentStatus",
    "shortageQuantity",
    "canFulfill",
    "message",
)
BACKORDER_SUMMARY_FIELDS = (
    "poId",
    "poNumber",
    "orderStatus",
    "expectedDeliveryDate",
    "createdAt",
    "cancelledAt",
    "cancelReason",
    "targetJobCardId",
    "totalItems",
    "totalQuantityOrdered",
    "totalQuantityReceived",
)
BACKORDER_ITEM_FIELDS = (
    "partId",
    "partNumber",
    "partName",
    "quantityOrdered",
    "quantityReceived",
    "quantityPending",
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


def sanitize_reorder_suggestion(item: PartReorderSuggestion) -> dict[str, Any]:
    return _pick(item, REORDER_SUGGESTION_FIELDS)


def sanitize_job_card_part(item: JobCardPartItem) -> dict[str, Any]:
    return _pick(item, JOB_CARD_PART_FIELDS)


def sanitize_job_card_preview_item(item: JobCardPartPreviewItem) -> dict[str, Any]:
    return _pick(item, JOB_CARD_PREVIEW_ITEM_FIELDS)


def sanitize_job_card_preview(preview: JobCardOutboundPreview, max_items: int) -> dict[str, Any]:
    sanitized = _pick(preview, JOB_CARD_PREVIEW_SUMMARY_FIELDS)
    sanitized["items"] = [sanitize_job_card_preview_item(item) for item in preview.items[:max_items]]
    sanitized["truncated"] = len(preview.items) > max_items
    return sanitized


def sanitize_backorder_item(item: PartBackorderItem) -> dict[str, Any]:
    return _pick(item, BACKORDER_ITEM_FIELDS)


def sanitize_backorder(order: PartBackorder, max_items: int) -> dict[str, Any]:
    sanitized = _pick(order, BACKORDER_SUMMARY_FIELDS)
    sanitized["items"] = [sanitize_backorder_item(item) for item in order.items[:max_items]]
    sanitized["itemsTruncated"] = len(order.items) > max_items
    return sanitized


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
