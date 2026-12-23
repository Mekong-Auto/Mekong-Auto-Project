"""Structured Parts Backend payloads.

Fields mirror the DTOs of backend/parts-service; JSON keys are camelCase.
"""

from __future__ import annotations

from decimal import Decimal
from enum import Enum
from typing import Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CommercialStatus(str, Enum):
    ACTIVE = "ACTIVE"
    DISCONTINUED = "DISCONTINUED"


class InventoryStatus(str, Enum):
    IN_STOCK = "IN_STOCK"
    LOW_STOCK = "LOW_STOCK"
    OUT_OF_STOCK = "OUT_OF_STOCK"
    NO_INVENTORY_RECORD = "NO_INVENTORY_RECORD"


class _CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


# Response status fields stay plain strings so a new backend enum value cannot break parsing.


class PartSummary(_CamelModel):
    part_id: UUID
    part_number: str
    part_name: str
    unit: str | None = None
    retail_price: Decimal | None = None
    quantity_on_hand: int | None = None
    quantity_reserved: int | None = None
    quantity_available: int | None = None
    min_safety_stock: int | None = None
    stock_status: str | None = None
    status: str | None = None


class PartDetail(_CamelModel):
    part_id: UUID
    part_number: str
    part_name: str
    unit: str | None = None
    unit_cost: Decimal | None = None
    retail_price: Decimal | None = None
    warranty_months: int | None = None
    warehouse_location: str | None = None
    quantity_on_hand: int | None = None
    quantity_reserved: int | None = None
    quantity_available: int | None = None
    min_safety_stock: int | None = None
    stock_status: str | None = None
    status: str | None = None


class PartInventory(_CamelModel):
    part_id: UUID
    part_number: str
    part_name: str
    unit: str | None = None
    retail_price: Decimal | None = None
    warehouse_location: str | None = None
    quantity_on_hand: int | None = None
    quantity_reserved: int | None = None
    quantity_available: int | None = None
    min_safety_stock: int | None = None
    stock_status: str | None = None


class PartSubstituteItem(_CamelModel):
    substitute_part_id: UUID
    substitute_part_number: str
    substitute_part_name: str
    unit: str | None = None
    retail_price: Decimal | None = None
    warranty_months: int | None = None
    warehouse_location: str | None = None
    quantity_on_hand: int
    quantity_reserved: int
    quantity_available: int
    stock_status: str | None = None
    commercial_status: str | None = None
    notes: str | None = None


class PartReorderSuggestion(_CamelModel):
    part_id: UUID
    part_number: str
    part_name: str
    unit: str | None = None
    commercial_status: str | None = None
    quantity_on_hand: int | None = None
    quantity_reserved: int | None = None
    quantity_available: int | None = None
    min_safety_stock: int | None = None
    incoming_quantity: int | None = None
    suggested_order_quantity: int | None = None
    warehouse_location: str | None = None
    reason: str | None = None


class JobCardPartItem(_CamelModel):
    item_id: UUID
    job_card_id: UUID
    part_id: UUID
    part_number: str
    part_name: str
    unit: str | None = None
    quantity_requested: int | None = None
    quantity_issued: int | None = None
    unit_price: Decimal | None = None
    total_amount: Decimal | None = None
    status: str | None = None
    issued_by: UUID | None = None
    issued_at: str | None = None


class JobCardPartPreviewItem(_CamelModel):
    item_id: UUID
    job_card_id: UUID
    part_id: UUID
    part_number: str
    part_name: str
    unit: str | None = None
    unit_price: Decimal | None = None
    quantity_requested: int | None = None
    quantity_issued: int | None = None
    quantity_remaining: int | None = None
    quantity_on_hand: int | None = None
    quantity_reserved: int | None = None
    quantity_available: int | None = None
    status: str | None = None
    fulfillment_status: str | None = None
    shortage_quantity: int | None = None
    can_fulfill: bool | None = None
    message: str | None = None


class JobCardOutboundPreview(_CamelModel):
    job_card_id: UUID
    total_items: int
    eligible_items_count: int
    sufficient_items_count: int
    insufficient_items_count: int
    completed_items_count: int
    all_sufficient: bool
    can_proceed_to_issue: bool
    items: list[JobCardPartPreviewItem] = Field(default_factory=list)
    preview_at: str | None = None
    note: str | None = None


class PartBackorderItem(_CamelModel):
    po_item_id: int | None = None
    part_id: UUID
    part_number: str
    part_name: str
    quantity_ordered: int | None = None
    quantity_received: int | None = None
    quantity_pending: int | None = None
    target_job_card_id: UUID | None = None
    target_part_request_id: UUID | None = None


class PartBackorder(_CamelModel):
    po_id: UUID
    po_number: str
    order_status: str | None = None
    expected_delivery_date: str | None = None
    created_by: UUID | None = None
    created_at: str | None = None
    cancelled_at: str | None = None
    cancel_reason: str | None = None
    target_job_card_id: UUID | None = None
    total_items: int | None = None
    total_quantity_ordered: int | None = None
    total_quantity_received: int | None = None
    items: list[PartBackorderItem] = Field(default_factory=list)


T = TypeVar("T")


class Page(_CamelModel, Generic[T]):
    content: list[T]
    page: int
    size: int
    total_elements: int
    total_pages: int
    first: bool
    last: bool
