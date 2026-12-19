"""Structured Parts Backend payloads.

Fields mirror the DTOs of backend/parts-service; JSON keys are camelCase.
"""

from __future__ import annotations

from decimal import Decimal
from enum import Enum
from typing import Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict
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


T = TypeVar("T")


class Page(_CamelModel, Generic[T]):
    content: list[T]
    page: int
    size: int
    total_elements: int
    total_pages: int
    first: bool
    last: bool
