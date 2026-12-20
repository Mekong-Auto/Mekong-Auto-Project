from __future__ import annotations

import asyncio
import json
from decimal import Decimal
from typing import Any
from uuid import uuid4

import pytest

from app.parts_assistant.clients.exceptions import (
    MissingAccessTokenError,
    PartsApiAuthenticationError,
    PartsApiBadRequestError,
    PartsApiConnectionError,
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
from app.parts_assistant.tools.base import DEFAULT_TOOL_PAGE_SIZE, MAX_TOOL_PAGE_SIZE, ToolStatus
from app.parts_assistant.tools.parts_tools import (
    READ_ONLY_PARTS_TOOLS,
    build_parts_tool_registry,
    register_parts_tools,
)
from app.parts_assistant.tools.registry import ToolDefinition, ToolRegistry, UnknownToolError

TOKEN = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1LTEifQ.c2lnbmF0dXJl"
PART_ID = uuid4()
SUBSTITUTE_ID = uuid4()


def make_part_summary(index: int = 1) -> PartSummary:
    return PartSummary(
        part_id=uuid4(),
        part_number=f"PT-{index:06d}",
        part_name=f"Lọc gió điều hòa {index}",
        unit="Cái",
        retail_price=Decimal("180000.00"),
        quantity_on_hand=12,
        quantity_reserved=2,
        quantity_available=10,
        min_safety_stock=5,
        stock_status="IN_STOCK",
        status="ACTIVE",
    )


def make_part_detail() -> PartDetail:
    return PartDetail(
        part_id=PART_ID,
        part_number="PT-000001",
        part_name="Lọc gió điều hòa",
        unit="Cái",
        unit_cost=Decimal("120000.00"),
        retail_price=Decimal("180000.00"),
        warranty_months=6,
        warehouse_location="KHO-A1-02",
        quantity_on_hand=12,
        quantity_reserved=2,
        quantity_available=10,
        min_safety_stock=5,
        stock_status="IN_STOCK",
        status="ACTIVE",
    )


def make_part_inventory() -> PartInventory:
    return PartInventory(
        part_id=PART_ID,
        part_number="PT-000001",
        part_name="Lọc gió điều hòa",
        unit="Cái",
        retail_price=Decimal("180000.00"),
        warehouse_location="KHO-A1-02",
        quantity_on_hand=12,
        quantity_reserved=2,
        quantity_available=10,
        min_safety_stock=5,
        stock_status="LOW_STOCK",
    )


def make_substitute() -> PartSubstituteItem:
    return PartSubstituteItem(
        substitute_part_id=SUBSTITUTE_ID,
        substitute_part_number="PT-000002",
        substitute_part_name="Lọc gió điều hòa (tương đương)",
        unit="Cái",
        retail_price=Decimal("175000.00"),
        warranty_months=6,
        warehouse_location="KHO-A1-03",
        quantity_on_hand=4,
        quantity_reserved=0,
        quantity_available=4,
        stock_status="LOW_STOCK",
        commercial_status="ACTIVE",
        notes="Ghi chú nội bộ",
    )


def make_page(content: list[Any]) -> Page[Any]:
    return Page(
        content=content,
        page=0,
        size=10,
        total_elements=len(content),
        total_pages=1,
        first=True,
        last=True,
    )


class RecordingPartsClient:
    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, Any]]] = []
        self.error: Exception | None = None
        self.search_result: Page[PartSummary] = make_page([make_part_summary()])
        self.inventory_result: Page[PartInventory] = make_page([make_part_inventory()])
        self.substitutes_result: list[PartSubstituteItem] = [make_substitute()]

    def _record(self, name: str, kwargs: dict[str, Any]) -> Any:
        self.calls.append((name, kwargs))
        if self.error is not None:
            raise self.error
        if name == "search_parts":
            return self.search_result
        if name in {"check_inventory", "list_low_stock_parts"}:
            return self.inventory_result
        if name in {"get_substitutes", "list_substitutes_by_id"}:
            return self.substitutes_result
        return make_part_detail()

    async def search_parts(self, **kwargs: Any) -> Page[PartSummary]:
        return self._record("search_parts", kwargs)

    async def get_part_by_code(self, **kwargs: Any) -> PartDetail:
        return self._record("get_part_by_code", kwargs)

    async def get_part_by_id(self, **kwargs: Any) -> PartDetail:
        return self._record("get_part_by_id", kwargs)

    async def check_inventory(self, **kwargs: Any) -> Page[PartInventory]:
        return self._record("check_inventory", kwargs)

    async def list_low_stock_parts(self, **kwargs: Any) -> Page[PartInventory]:
        return self._record("list_low_stock_parts", kwargs)

    async def list_substitutes_by_id(self, **kwargs: Any) -> list[PartSubstituteItem]:
        return self._record("list_substitutes_by_id", kwargs)

    async def get_substitutes(self, **kwargs: Any) -> list[PartSubstituteItem]:
        return self._record("get_substitutes", kwargs)


class SilentPartsClient:
    async def search_parts(self, **kwargs: Any) -> Page[PartSummary]:
        return make_page([])

    async def get_part_by_code(self, **kwargs: Any) -> PartDetail:
        return make_part_detail()

    async def get_part_by_id(self, **kwargs: Any) -> PartDetail:
        return make_part_detail()

    async def check_inventory(self, **kwargs: Any) -> Page[PartInventory]:
        return make_page([])

    async def list_low_stock_parts(self, **kwargs: Any) -> Page[PartInventory]:
        return make_page([])

    async def list_substitutes_by_id(self, **kwargs: Any) -> list[PartSubstituteItem]:
        return []

    async def get_substitutes(self, **kwargs: Any) -> list[PartSubstituteItem]:
        return []


def build_registry(client: Any) -> ToolRegistry:
    registry = ToolRegistry(READ_ONLY_PARTS_TOOLS)
    register_parts_tools(registry, client)
    return registry


def execute(registry: ToolRegistry, name: str, arguments: Any) -> dict[str, Any]:
    return asyncio.run(registry.execute(name, arguments, access_token=TOKEN))


def test_register_list_get_and_has() -> None:
    registry = ToolRegistry(READ_ONLY_PARTS_TOOLS)

    assert len(registry.list_tools()) == len(READ_ONLY_PARTS_TOOLS)
    assert registry.has("search_parts") is True
    assert registry.get("search_parts") == READ_ONLY_PARTS_TOOLS[0]
    assert registry.has("issue_parts") is False
    assert registry.get("issue_parts") is None


def test_duplicate_registration_is_rejected() -> None:
    registry = ToolRegistry(READ_ONLY_PARTS_TOOLS)

    with pytest.raises(ValueError):
        registry.register(READ_ONLY_PARTS_TOOLS[0])


def test_write_tool_registration_is_rejected() -> None:
    registry = ToolRegistry()

    with pytest.raises(ValueError):
        registry.register(
            ToolDefinition(
                name="issue_parts",
                description="Issue stock.",
                http_method="POST",
                path_template="/api/v1/parts/job-cards/{jobCardId}/issue",
            )
        )


def test_bind_requires_a_registered_tool() -> None:
    registry = ToolRegistry(READ_ONLY_PARTS_TOOLS)

    async def handler(arguments: Any, access_token: str) -> dict[str, Any]:
        return {}

    with pytest.raises(UnknownToolError):
        registry.bind("issue_parts", handler)

    registry.bind("search_parts", handler)
    with pytest.raises(ValueError):
        registry.bind("search_parts", handler)


@pytest.mark.parametrize(
    "name",
    ["issue_parts", "delete_part", "create_order", "__init__", "getattr", "", "SEARCH_PARTS"],
)
def test_only_allowlisted_tools_can_be_executed(name: str) -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    with pytest.raises(UnknownToolError):
        execute(registry, name, {})

    assert client.calls == []


def test_registry_binds_all_seven_read_only_tools() -> None:
    registry = build_registry(RecordingPartsClient())
    expected = {
        "search_parts",
        "get_part_by_code",
        "get_part_by_id",
        "check_inventory",
        "list_low_stock_parts",
        "list_substitutes_by_id",
        "get_substitutes",
    }

    assert {tool.name for tool in registry.list_executable_tools()} == expected
    assert set(registry._handlers) == expected
    assert all(tool.http_method == "GET" for tool in registry.list_tools())
    assert {tool.name for tool in registry.list_tools()} == {tool.name for tool in READ_ONLY_PARTS_TOOLS}


def test_registry_does_not_store_the_token() -> None:
    registry = build_registry(SilentPartsClient())

    execute(registry, "search_parts", {"keyword": "lọc gió"})

    state = [str(registry.__dict__)]
    for handler in registry._handlers.values():
        state.append(str(handler))
        state.extend(str(cell.cell_contents) for cell in handler.__closure__ or ())
    assert TOKEN not in " ".join(state)


def test_access_token_argument_from_llm_is_rejected() -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    result = execute(registry, "search_parts", {"keyword": "lọc gió", "access_token": "forged.token.value"})

    assert result["success"] is False
    assert result["status"] == ToolStatus.INVALID_ARGUMENTS.value
    assert "access_token" in result["error"]["message"]
    assert client.calls == []


def test_search_parts_calls_client_with_expected_arguments() -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    result = execute(
        registry,
        "search_parts",
        {"keyword": "lọc gió", "status": "ACTIVE", "page": 2, "size": 5},
    )

    assert client.calls == [
        (
            "search_parts",
            {
                "access_token": TOKEN,
                "keyword": "lọc gió",
                "status": CommercialStatus.ACTIVE,
                "page": 2,
                "size": 5,
            },
        )
    ]
    assert result["success"] is True
    assert result["status"] == ToolStatus.OK.value
    assert result["error"] is None
    assert result["data"]["content"][0] == {
        "partId": client.search_result.content[0].part_id.__str__(),
        "partNumber": "PT-000001",
        "partName": "Lọc gió điều hòa 1",
        "unit": "Cái",
        "retailPrice": "180000.00",
        "quantityOnHand": 12,
        "quantityReserved": 2,
        "quantityAvailable": 10,
        "minSafetyStock": 5,
        "stockStatus": "IN_STOCK",
        "status": "ACTIVE",
    }
    assert result["data"]["totalElements"] == 1
    assert result["data"]["truncated"] is False


def test_search_parts_defaults_to_a_bounded_page_size() -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    execute(registry, "search_parts", {})

    assert client.calls == [
        (
            "search_parts",
            {
                "access_token": TOKEN,
                "keyword": None,
                "status": None,
                "page": None,
                "size": DEFAULT_TOOL_PAGE_SIZE,
            },
        )
    ]


def test_get_part_by_code_calls_client_and_hides_unit_cost() -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    result = execute(registry, "get_part_by_code", {"part_number": " PT-000001 "})

    assert client.calls == [("get_part_by_code", {"part_number": "PT-000001", "access_token": TOKEN})]
    assert result["success"] is True
    data = result["data"]
    assert "unitCost" not in data
    assert data == {
        "partId": str(PART_ID),
        "partNumber": "PT-000001",
        "partName": "Lọc gió điều hòa",
        "unit": "Cái",
        "retailPrice": "180000.00",
        "warrantyMonths": 6,
        "warehouseLocation": "KHO-A1-02",
        "quantityOnHand": 12,
        "quantityReserved": 2,
        "quantityAvailable": 10,
        "minSafetyStock": 5,
        "stockStatus": "IN_STOCK",
        "status": "ACTIVE",
    }
    serialized = json.dumps(result)
    assert "unitCost" not in serialized
    assert "120000" not in serialized
    assert TOKEN not in serialized


def test_get_part_by_id_calls_client_and_hides_unit_cost() -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    result = execute(registry, "get_part_by_id", {"part_id": str(PART_ID)})

    assert client.calls == [("get_part_by_id", {"part_id": PART_ID, "access_token": TOKEN})]
    assert result["success"] is True
    assert "unitCost" not in result["data"]
    assert result["data"]["partId"] == str(PART_ID)
    assert result["data"]["quantityAvailable"] == 10


def test_check_inventory_calls_client_with_expected_arguments() -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    result = execute(
        registry,
        "check_inventory",
        {"keyword": "PT-000001", "status": "LOW_STOCK", "location": "KHO-A", "page": 0, "size": 20},
    )

    assert client.calls == [
        (
            "check_inventory",
            {
                "access_token": TOKEN,
                "status": InventoryStatus.LOW_STOCK,
                "location": "KHO-A",
                "keyword": "PT-000001",
                "page": 0,
                "size": 20,
            },
        )
    ]
    assert result["data"]["content"][0] == {
        "partId": str(PART_ID),
        "partNumber": "PT-000001",
        "partName": "Lọc gió điều hòa",
        "unit": "Cái",
        "retailPrice": "180000.00",
        "warehouseLocation": "KHO-A1-02",
        "quantityOnHand": 12,
        "quantityReserved": 2,
        "quantityAvailable": 10,
        "minSafetyStock": 5,
        "stockStatus": "LOW_STOCK",
    }


def test_get_substitutes_calls_client_and_keeps_substitute_data() -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    result = execute(registry, "get_substitutes", {"part_number": "PT-000001", "in_stock_only": True})

    assert client.calls == [
        (
            "get_substitutes",
            {"part_number": "PT-000001", "access_token": TOKEN, "in_stock_only": True},
        )
    ]
    assert result["success"] is True
    assert result["data"]["items"][0] == {
        "substitutePartId": str(SUBSTITUTE_ID),
        "substitutePartNumber": "PT-000002",
        "substitutePartName": "Lọc gió điều hòa (tương đương)",
        "unit": "Cái",
        "retailPrice": "175000.00",
        "warrantyMonths": 6,
        "warehouseLocation": "KHO-A1-03",
        "quantityOnHand": 4,
        "quantityReserved": 0,
        "quantityAvailable": 4,
        "stockStatus": "LOW_STOCK",
        "commercialStatus": "ACTIVE",
    }
    assert "notes" not in result["data"]["items"][0]
    assert result["data"]["truncated"] is False


def test_get_substitutes_omits_in_stock_only_by_default() -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    execute(registry, "get_substitutes", {"part_number": "PT-000001"})

    assert client.calls == [("get_substitutes", {"part_number": "PT-000001", "access_token": TOKEN, "in_stock_only": None})]


def test_results_are_truncated_to_the_tool_limit() -> None:
    client = RecordingPartsClient()
    client.search_result = make_page([make_part_summary(index) for index in range(1, MAX_TOOL_PAGE_SIZE + 6)])
    client.substitutes_result = [make_substitute() for _ in range(MAX_TOOL_PAGE_SIZE + 1)]
    registry = build_registry(client)

    search = execute(registry, "search_parts", {})
    substitutes = execute(registry, "get_substitutes", {"part_number": "PT-000001"})

    assert len(search["data"]["content"]) == MAX_TOOL_PAGE_SIZE
    assert search["data"]["truncated"] is True
    assert search["data"]["totalElements"] == MAX_TOOL_PAGE_SIZE + 5
    assert len(substitutes["data"]["items"]) == MAX_TOOL_PAGE_SIZE
    assert substitutes["data"]["truncated"] is True


@pytest.mark.parametrize(
    ("error", "expected_status"),
    [
        (PartsApiAuthenticationError("401 internal-detail"), ToolStatus.UNAUTHORIZED),
        (MissingAccessTokenError("no token internal-detail"), ToolStatus.UNAUTHORIZED),
        (PartsApiPermissionError("403 internal-detail"), ToolStatus.PERMISSION_DENIED),
        (PartsApiNotFoundError("404 internal-detail"), ToolStatus.NOT_FOUND),
        (PartsApiBadRequestError("400 internal-detail"), ToolStatus.INVALID_ARGUMENTS),
        (PartsApiRateLimitError("429 internal-detail"), ToolStatus.RATE_LIMITED),
        (PartsApiTimeoutError("timeout internal-detail"), ToolStatus.TIMEOUT),
        (PartsApiConnectionError("connection internal-detail"), ToolStatus.BACKEND_UNAVAILABLE),
        (PartsApiServerError("500 internal-detail"), ToolStatus.BACKEND_ERROR),
        (PartsApiInvalidResponseError("bad json internal-detail"), ToolStatus.BACKEND_ERROR),
    ],
)
def test_backend_errors_keep_their_meaning(error: Exception, expected_status: ToolStatus) -> None:
    client = RecordingPartsClient()
    client.error = error
    registry = build_registry(client)

    result = execute(registry, "get_part_by_code", {"part_number": "PT-000001"})

    assert result["success"] is False
    assert result["status"] == expected_status.value
    assert result["data"] is None
    assert result["error"]["status"] == expected_status.value
    serialized = json.dumps(result, ensure_ascii=False)
    assert TOKEN not in serialized
    assert str(error) not in serialized
    assert "Traceback" not in serialized


@pytest.mark.parametrize(
    ("tool_name", "arguments"),
    [
        ("search_parts", {"size": MAX_TOOL_PAGE_SIZE + 1}),
        ("search_parts", {"size": 0}),
        ("search_parts", {"page": -1}),
        ("search_parts", {"status": "ALL"}),
        ("search_parts", {"keyword": "x" * 101}),
        ("search_parts", {"unknown_field": 1}),
        ("search_parts", {"size": "ten"}),
        ("search_parts", "not a dict"),
        ("search_parts", None),
        ("get_part_by_code", {"part_number": "   "}),
        ("get_part_by_code", {"part_number": "."}),
        ("get_part_by_code", {"part_number": ".."}),
        ("get_part_by_code", {"part_number": "PT\n001"}),
        ("get_part_by_code", {"part_number": "P" * 65}),
        ("get_part_by_code", {}),
        ("get_part_by_id", {"part_id": "not-a-uuid"}),
        ("check_inventory", {"status": "UNKNOWN_STATUS"}),
        ("check_inventory", {"location": 5}),
        ("get_substitutes", {"part_number": ".."}),
        ("get_substitutes", {"part_number": "PT-000001", "in_stock_only": "maybe"}),
    ],
)
def test_invalid_arguments_never_reach_the_client(tool_name: str, arguments: Any) -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    result = execute(registry, tool_name, arguments)

    assert result["success"] is False
    assert result["status"] == ToolStatus.INVALID_ARGUMENTS.value
    assert result["data"] is None
    assert result["error"]["message"].startswith("Invalid tool arguments:")
    assert client.calls == []


def test_export_tool_schemas_includes_all_seven_bound_tools() -> None:
    registry = build_parts_tool_registry(RecordingPartsClient())

    schemas = registry.export_tool_schemas()
    names = [entry["function"]["name"] for entry in schemas]

    assert names == [
        "search_parts",
        "get_part_by_id",
        "get_part_by_code",
        "check_inventory",
        "list_low_stock_parts",
        "list_substitutes_by_id",
        "get_substitutes",
    ]

    serialized = json.dumps(schemas)
    assert "access_token" not in serialized
    assert "unitCost" not in serialized

    by_name = {entry["function"]["name"]: entry for entry in schemas}
    for entry in schemas:
        assert entry["type"] == "function"
        fn = entry["function"]
        assert fn["description"]
        params = fn["parameters"]
        assert params["type"] == "object"
        assert params["additionalProperties"] is False

    assert by_name["get_part_by_code"]["function"]["parameters"]["required"] == ["part_number"]
    assert by_name["get_part_by_id"]["function"]["parameters"]["required"] == ["part_id"]
    assert by_name["list_substitutes_by_id"]["function"]["parameters"]["required"] == ["part_id"]
    assert by_name["get_substitutes"]["function"]["parameters"]["required"] == ["part_number"]
    assert set(by_name["list_low_stock_parts"]["function"]["parameters"]["properties"]) == {
        "keyword",
        "location",
        "page",
        "size",
    }
    assert set(by_name["search_parts"]["function"]["parameters"]["properties"]) == {"keyword", "status", "page", "size"}
    assert set(by_name["check_inventory"]["function"]["parameters"]["properties"]) == {
        "keyword",
        "status",
        "location",
        "page",
        "size",
    }


def test_list_low_stock_parts_and_list_substitutes_by_id_execute_and_sanitize() -> None:
    client = RecordingPartsClient()
    registry = build_registry(client)

    low_stock = execute(registry, "list_low_stock_parts", {"location": "KHO-A", "keyword": "lọc", "size": 5})
    assert low_stock["success"] is True
    assert low_stock["data"]["content"][0]["stockStatus"] == "LOW_STOCK"
    assert client.calls[0] == (
        "list_low_stock_parts",
        {"access_token": TOKEN, "location": "KHO-A", "keyword": "lọc", "page": None, "size": 5},
    )

    subs = execute(registry, "list_substitutes_by_id", {"part_id": str(PART_ID), "in_stock_only": True})
    assert subs["success"] is True
    assert "notes" not in subs["data"]["items"][0]
    assert subs["data"]["items"][0]["substitutePartNumber"] == "PT-000002"
    assert client.calls[1] == (
        "list_substitutes_by_id",
        {"part_id": PART_ID, "access_token": TOKEN, "in_stock_only": True},
    )

    invalid_uuid = execute(registry, "list_substitutes_by_id", {"part_id": "not-a-uuid"})
    assert invalid_uuid["success"] is False
    assert invalid_uuid["status"] == ToolStatus.INVALID_ARGUMENTS.value
    assert invalid_uuid["data"] is None
    assert len(client.calls) == 2


def test_unbound_registered_tool_is_excluded_from_schemas_and_rejected() -> None:
    registry = ToolRegistry([READ_ONLY_PARTS_TOOLS[0], READ_ONLY_PARTS_TOOLS[1]])

    async def handler(arguments: Any, access_token: str) -> dict[str, Any]:
        return {}

    registry.bind("search_parts", handler)

    assert [t.name for t in registry.list_executable_tools()] == ["search_parts"]
    assert [s["function"]["name"] for s in registry.export_tool_schemas()] == ["search_parts"]
    with pytest.raises(UnknownToolError):
        execute(registry, "get_part_by_id", {})


def test_export_tool_schemas_defaults_to_empty_object_without_model() -> None:
    registry = ToolRegistry([READ_ONLY_PARTS_TOOLS[0]])

    async def handler(arguments: Any, access_token: str) -> dict[str, Any]:
        return {}

    registry.bind("search_parts", handler)

    schemas = registry.export_tool_schemas()
    assert len(schemas) == 1
    assert schemas[0]["function"]["parameters"] == {
        "type": "object",
        "properties": {},
        "additionalProperties": False,
    }
