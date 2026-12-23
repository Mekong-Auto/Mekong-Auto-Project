from __future__ import annotations

import asyncio
import logging
import traceback
from decimal import Decimal
from typing import Any, Awaitable, Callable

import httpx
import pytest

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
    JobCardOutboundPreview,
    JobCardPartItem,
    Page,
    PartBackorder,
    PartDetail,
    PartInventory,
    PartReorderSuggestion,
    PartSubstituteItem,
    PartSummary,
)
from app.parts_assistant.clients.parts_client import PartsApiClient
from app.parts_assistant.config import PartsAssistantSettings

BASE_URL = "http://parts-service:8085"
TOKEN = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1LTEifQ.c2lnbmF0dXJl"
SECOND_TOKEN = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1LTIifQ.c2Vjb25k"
PART_ID = "9e78e888-c107-4125-ac04-92748a6fd217"

Responder = Callable[[httpx.Request], httpx.Response]
Action = Callable[[PartsApiClient], Awaitable[Any]]


def envelope(data: Any) -> dict[str, Any]:
    return {"success": True, "message": "Thành công", "data": data, "timestamp": "2026-12-15T10:00:00"}


def error_body(message: str) -> dict[str, Any]:
    return {"success": False, "message": message, "data": None, "timestamp": "2026-12-15T10:00:00"}


def page_payload(content: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "content": content,
        "page": 0,
        "size": 20,
        "totalElements": len(content),
        "totalPages": 1,
        "first": True,
        "last": True,
    }


def part_summary_payload() -> dict[str, Any]:
    return {
        "partId": PART_ID,
        "partNumber": "PT-000001",
        "partName": "Lọc gió điều hòa",
        "unit": "Cái",
        "retailPrice": 180000.00,
        "quantityOnHand": 12,
        "quantityReserved": 2,
        "quantityAvailable": 10,
        "minSafetyStock": 5,
        "stockStatus": "IN_STOCK",
        "status": "ACTIVE",
    }


def part_detail_payload() -> dict[str, Any]:
    return {
        "partId": PART_ID,
        "partNumber": "PT-000001",
        "partName": "Lọc gió điều hòa",
        "unit": "Cái",
        "unitCost": 120000.00,
        "retailPrice": 180000.00,
        "warrantyMonths": 6,
        "warehouseLocation": "KHO-A1-02",
        "quantityOnHand": 12,
        "quantityReserved": 2,
        "quantityAvailable": 10,
        "minSafetyStock": 5,
        "stockStatus": "IN_STOCK",
        "status": "ACTIVE",
    }


def part_inventory_payload() -> dict[str, Any]:
    return {
        "partId": PART_ID,
        "partNumber": "PT-000001",
        "partName": "Lọc gió điều hòa",
        "unit": "Cái",
        "retailPrice": 180000.00,
        "warehouseLocation": "KHO-A1-02",
        "quantityOnHand": 12,
        "quantityReserved": 2,
        "quantityAvailable": 10,
        "minSafetyStock": 5,
        "stockStatus": "LOW_STOCK",
    }


def substitute_payload() -> dict[str, Any]:
    return {
        "substitutePartId": "0f4b6a5e-2c3d-4f6a-9b7c-1d2e3f4a5b6c",
        "substitutePartNumber": "PT-000002",
        "substitutePartName": "Lọc gió điều hòa (tương đương)",
        "unit": "Cái",
        "retailPrice": 175000.00,
        "warrantyMonths": 6,
        "warehouseLocation": "KHO-A1-03",
        "quantityOnHand": 4,
        "quantityReserved": 0,
        "quantityAvailable": 4,
        "stockStatus": "LOW_STOCK",
        "commercialStatus": "ACTIVE",
        "notes": "Tương đương OEM",
    }


def json_responder(payload: Any, status_code: int = 200) -> Responder:
    return lambda request: httpx.Response(status_code, json=payload)


def timeout_responder(request: httpx.Request) -> httpx.Response:
    raise httpx.ReadTimeout("timed out", request=request)


def connection_error_responder(request: httpx.Request) -> httpx.Response:
    raise httpx.ConnectError("connection refused", request=request)


class _Harness:
    def __init__(self, responder: Responder) -> None:
        self.requests: list[httpx.Request] = []
        self.client: PartsApiClient | None = None
        self._responder = responder

    def _handler(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        return self._responder(request)

    def run(self, action: Action) -> Any:
        async def scenario() -> Any:
            http = httpx.AsyncClient(transport=httpx.MockTransport(self._handler))
            self.client = PartsApiClient(BASE_URL, 5.0, client=http)
            try:
                return await action(self.client)
            finally:
                await http.aclose()

        return asyncio.run(scenario())


def test_search_parts_sends_expected_request() -> None:
    harness = _Harness(json_responder(envelope(page_payload([part_summary_payload()]))))

    result = harness.run(
        lambda client: client.search_parts(
            access_token=TOKEN,
            keyword="lọc gió",
            status=CommercialStatus.ACTIVE,
            page=1,
            size=50,
            sort="retailPrice,desc",
        )
    )

    assert len(harness.requests) == 1
    request = harness.requests[0]
    assert request.method == "GET"
    assert request.url.path == "/api/v1/parts"
    assert dict(request.url.params) == {
        "keyword": "lọc gió",
        "status": "ACTIVE",
        "page": "1",
        "size": "50",
        "sort": "retailPrice,desc",
    }
    assert isinstance(result, Page)
    assert isinstance(result.content[0], PartSummary)
    assert result.content[0].part_number == "PT-000001"
    assert result.content[0].retail_price == Decimal("180000.00")
    assert result.content[0].quantity_available == 10
    assert result.total_elements == 1
    assert result.first is True


def test_search_parts_omits_unset_parameters() -> None:
    harness = _Harness(json_responder(envelope(page_payload([]))))

    harness.run(lambda client: client.search_parts(access_token=TOKEN))

    assert str(harness.requests[0].url) == f"{BASE_URL}/api/v1/parts"


def test_get_part_by_code_requests_code_path() -> None:
    harness = _Harness(json_responder(envelope(part_detail_payload())))

    result = harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))

    request = harness.requests[0]
    assert request.method == "GET"
    assert str(request.url) == f"{BASE_URL}/api/v1/parts/code/PT-000001"
    assert isinstance(result, PartDetail)
    assert result.part_number == "PT-000001"
    assert result.unit_cost == Decimal("120000.00")
    assert result.warranty_months == 6


def test_part_number_is_url_encoded() -> None:
    harness = _Harness(json_responder(envelope(part_detail_payload())))

    harness.run(lambda client: client.get_part_by_code(part_number="../admin", access_token=TOKEN))

    assert harness.requests[0].url.raw_path == b"/api/v1/parts/code/..%2Fadmin"


def test_get_part_by_id_requests_uuid_path() -> None:
    harness = _Harness(json_responder(envelope(part_detail_payload())))

    result = harness.run(lambda client: client.get_part_by_id(part_id=PART_ID.upper(), access_token=TOKEN))

    assert str(harness.requests[0].url) == f"{BASE_URL}/api/v1/parts/{PART_ID}"
    assert isinstance(result, PartDetail)


def test_check_inventory_sends_filters() -> None:
    harness = _Harness(json_responder(envelope(page_payload([part_inventory_payload()]))))

    result = harness.run(
        lambda client: client.check_inventory(
            access_token=TOKEN,
            status="LOW_STOCK",
            location="KHO-A",
            keyword="PT-000001",
            page=0,
            size=20,
            sort="quantityAvailable",
        )
    )

    request = harness.requests[0]
    assert request.url.path == "/api/v1/parts/inventory"
    assert dict(request.url.params) == {
        "status": "LOW_STOCK",
        "location": "KHO-A",
        "keyword": "PT-000001",
        "page": "0",
        "size": "20",
        "sort": "quantityAvailable,asc",
    }
    assert isinstance(result.content[0], PartInventory)
    assert result.content[0].warehouse_location == "KHO-A1-02"


def test_list_low_stock_parts_sends_filters() -> None:
    harness = _Harness(json_responder(envelope(page_payload([part_inventory_payload()]))))

    result = harness.run(
        lambda client: client.list_low_stock_parts(
            access_token=TOKEN,
            location="KHO-A",
            keyword="lọc gió",
            page=0,
            size=10,
            sort="quantityAvailable,asc",
        )
    )

    request = harness.requests[0]
    assert request.method == "GET"
    assert request.url.path == "/api/v1/parts/inventory/low-stock"
    assert dict(request.url.params) == {
        "location": "KHO-A",
        "keyword": "lọc gió",
        "page": "0",
        "size": "10",
        "sort": "quantityAvailable,asc",
    }
    assert isinstance(result.content[0], PartInventory)
    assert result.content[0].stock_status == "LOW_STOCK"


def test_list_substitutes_by_id_sends_in_stock_only() -> None:
    harness = _Harness(json_responder(envelope([substitute_payload()])))

    result = harness.run(
        lambda client: client.list_substitutes_by_id(part_id=PART_ID.upper(), access_token=TOKEN, in_stock_only=True)
    )

    request = harness.requests[0]
    assert request.method == "GET"
    assert request.url.path == f"/api/v1/parts/{PART_ID}/substitutes"
    assert dict(request.url.params) == {"inStockOnly": "true"}
    assert isinstance(result[0], PartSubstituteItem)
    assert result[0].substitute_part_number == "PT-000002"


def test_get_substitutes_sends_in_stock_only() -> None:
    harness = _Harness(json_responder(envelope([substitute_payload()])))

    result = harness.run(
        lambda client: client.get_substitutes(part_number="PT-000001", access_token=TOKEN, in_stock_only=True)
    )

    request = harness.requests[0]
    assert request.url.path == "/api/v1/parts/code/PT-000001/substitutes"
    assert dict(request.url.params) == {"inStockOnly": "true"}
    assert isinstance(result[0], PartSubstituteItem)
    assert result[0].substitute_part_number == "PT-000002"
    assert result[0].quantity_available == 4


def test_get_substitutes_omits_in_stock_only_by_default() -> None:
    harness = _Harness(json_responder(envelope([])))

    harness.run(lambda client: client.get_substitutes(part_number="PT-000001", access_token=TOKEN))

    assert str(harness.requests[0].url) == f"{BASE_URL}/api/v1/parts/code/PT-000001/substitutes"


def test_access_token_is_forwarded_as_bearer_header() -> None:
    harness = _Harness(json_responder(envelope(part_detail_payload())))

    harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))

    assert harness.requests[0].headers["authorization"] == f"Bearer {TOKEN}"


def test_bearer_prefix_is_not_duplicated() -> None:
    harness = _Harness(json_responder(envelope(part_detail_payload())))

    harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=f"Bearer {TOKEN}"))

    assert harness.requests[0].headers["authorization"] == f"Bearer {TOKEN}"


def test_each_call_uses_its_own_token() -> None:
    harness = _Harness(json_responder(envelope(part_detail_payload())))

    async def action(client: PartsApiClient) -> None:
        await client.get_part_by_code(part_number="PT-000001", access_token=TOKEN)
        await client.get_part_by_code(part_number="PT-000002", access_token=SECOND_TOKEN)

    harness.run(action)

    assert [request.headers["authorization"] for request in harness.requests] == [
        f"Bearer {TOKEN}",
        f"Bearer {SECOND_TOKEN}",
    ]


def test_client_does_not_store_token() -> None:
    harness = _Harness(json_responder(envelope(part_detail_payload())))

    harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))

    assert TOKEN not in str(harness.client.__dict__)


@pytest.mark.parametrize("token", ["", "   ", "Bearer ", "abc def", "abc\ndef", None])
def test_request_is_not_sent_without_valid_token(token: Any) -> None:
    harness = _Harness(json_responder(envelope(part_detail_payload())))

    with pytest.raises(MissingAccessTokenError):
        harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=token))

    assert harness.requests == []


@pytest.mark.parametrize(
    ("status_code", "expected_error"),
    [
        (400, PartsApiBadRequestError),
        (401, PartsApiAuthenticationError),
        (403, PartsApiPermissionError),
        (404, PartsApiNotFoundError),
        (429, PartsApiRateLimitError),
        (500, PartsApiServerError),
        (502, PartsApiServerError),
        (503, PartsApiServerError),
    ],
)
def test_http_errors_are_mapped(status_code: int, expected_error: type[PartsApiError]) -> None:
    harness = _Harness(json_responder(error_body("Lỗi từ backend"), status_code))

    with pytest.raises(expected_error) as exc_info:
        harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))

    error = exc_info.value
    assert error.status_code == status_code
    assert error.backend_message == "Lỗi từ backend"
    assert len(harness.requests) == 1


def test_timeout_is_reported() -> None:
    harness = _Harness(timeout_responder)

    with pytest.raises(PartsApiTimeoutError):
        harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))


def test_connection_error_is_reported() -> None:
    harness = _Harness(connection_error_responder)

    with pytest.raises(PartsApiConnectionError):
        harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))


def test_non_json_body_is_reported() -> None:
    harness = _Harness(lambda request: httpx.Response(200, text="<html>gateway</html>"))

    with pytest.raises(PartsApiInvalidResponseError):
        harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))


def test_unsuccessful_envelope_is_reported() -> None:
    harness = _Harness(json_responder(error_body("Lỗi nghiệp vụ")))

    with pytest.raises(PartsApiInvalidResponseError):
        harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))


def test_unexpected_payload_is_reported() -> None:
    harness = _Harness(json_responder(envelope({"partId": "PT-000001"})))

    with pytest.raises(PartsApiInvalidResponseError):
        harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))


def test_token_is_not_logged_or_included_in_errors(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG, logger="app.parts_assistant.clients.parts_client")

    for responder in (
        json_responder(error_body("Lỗi hệ thống"), 500),
        timeout_responder,
        connection_error_responder,
        lambda request: httpx.Response(200, text="not json"),
    ):
        harness = _Harness(responder)
        with pytest.raises(PartsApiError) as exc_info:
            harness.run(lambda client: client.get_part_by_code(part_number="PT-000001", access_token=TOKEN))
        assert TOKEN not in str(exc_info.value)
        assert TOKEN not in repr(exc_info.value)
        assert TOKEN not in "".join(traceback.format_exception(exc_info.value))

    assert TOKEN not in caplog.text


@pytest.mark.parametrize(
    "kwargs",
    [
        {"page": -1},
        {"size": 0},
        {"size": 101},
        {"sort": "unknownField,asc"},
        {"sort": "partNumber,sideways"},
        {"status": "ALL"},
    ],
)
def test_invalid_search_arguments_are_rejected_locally(kwargs: dict[str, Any]) -> None:
    harness = _Harness(json_responder(envelope(page_payload([]))))

    with pytest.raises(ValueError):
        harness.run(lambda client: client.search_parts(access_token=TOKEN, **kwargs))

    assert harness.requests == []


def test_invalid_part_identifiers_are_rejected_locally() -> None:
    harness = _Harness(json_responder(envelope(part_detail_payload())))

    for bad_code in ("   ", ".", "..", " .. ", "PT\n001"):
        with pytest.raises(ValueError):
            harness.run(lambda client, code=bad_code: client.get_part_by_code(part_number=code, access_token=TOKEN))
        with pytest.raises(ValueError):
            harness.run(lambda client, code=bad_code: client.get_substitutes(part_number=code, access_token=TOKEN))
    with pytest.raises(ValueError):
        harness.run(lambda client: client.get_part_by_id(part_id="not-a-uuid", access_token=TOKEN))

    assert harness.requests == []


def test_owned_client_is_closed_on_exit() -> None:
    async def scenario() -> None:
        client = PartsApiClient(BASE_URL, 5.0)
        async with client as opened:
            assert opened._client is not None
        assert client._client is None

    asyncio.run(scenario())


def test_injected_client_is_reused_and_not_closed() -> None:
    async def scenario() -> None:
        http = httpx.AsyncClient(transport=httpx.MockTransport(json_responder(envelope(part_detail_payload()))))
        async with PartsApiClient(BASE_URL, 5.0, client=http) as client:
            await client.get_part_by_code(part_number="PT-000001", access_token=TOKEN)
            await client.get_part_by_code(part_number="PT-000002", access_token=TOKEN)
        assert not http.is_closed
        await http.aclose()

    asyncio.run(scenario())


def test_unopened_client_raises_before_sending_request() -> None:
    async def scenario() -> None:
        client = PartsApiClient(BASE_URL, 5.0)
        with pytest.raises(RuntimeError):
            await client.get_part_by_code(part_number="PT-000001", access_token=TOKEN)

    asyncio.run(scenario())


def test_from_settings_uses_configured_url_and_timeout() -> None:
    settings = PartsAssistantSettings(parts_service_url="http://parts-service:8085/", parts_api_timeout_seconds=2.5)

    client = PartsApiClient.from_settings(settings)

    assert client.base_url == "http://parts-service:8085"
    assert client._timeout.read == 2.5


def test_list_reorder_suggestions_parses_page_and_params() -> None:
    payload = page_payload(
        [
            {
                "partId": PART_ID,
                "partNumber": "PT-000001",
                "partName": "Lọc gió điều hòa",
                "unit": "Cái",
                "commercialStatus": "ACTIVE",
                "quantityOnHand": 3,
                "quantityReserved": 1,
                "quantityAvailable": 2,
                "minSafetyStock": 10,
                "incomingQuantity": 4,
                "suggestedOrderQuantity": 4,
                "warehouseLocation": "KHO-A1-02",
                "reason": "Tồn khả dụng dưới mức an toàn",
            }
        ]
    )
    harness = _Harness(json_responder(envelope(payload)))

    page = harness.run(
        lambda client: client.list_reorder_suggestions(
            access_token=TOKEN,
            location="KHO-A",
            keyword="lọc",
            only_suggested=True,
            page=0,
            size=10,
        )
    )

    assert isinstance(page, Page)
    assert len(page.content) == 1
    item = page.content[0]
    assert isinstance(item, PartReorderSuggestion)
    assert item.incoming_quantity == 4
    assert item.suggested_order_quantity == 4
    req = harness.requests[0]
    assert req.url.path == "/api/v1/parts/inventory/reorder-suggestions"
    assert req.url.params["onlySuggested"] == "true"
    assert req.url.params["location"] == "KHO-A"
    assert req.url.params["keyword"] == "lọc"
    assert req.headers["authorization"] == f"Bearer {TOKEN}"


def test_job_card_read_methods_parse_and_validate_uuid() -> None:
    job_card_id = "11111111-2222-3333-4444-555555555555"
    item_id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    po_id = "99999999-8888-7777-6666-555555555555"

    def responder(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/preview"):
            return httpx.Response(
                200,
                json=envelope(
                    {
                        "jobCardId": job_card_id,
                        "totalItems": 1,
                        "eligibleItemsCount": 1,
                        "sufficientItemsCount": 0,
                        "insufficientItemsCount": 1,
                        "completedItemsCount": 0,
                        "allSufficient": False,
                        "canProceedToIssue": False,
                        "items": [
                            {
                                "itemId": item_id,
                                "jobCardId": job_card_id,
                                "partId": PART_ID,
                                "partNumber": "PT-000001",
                                "partName": "Lọc gió điều hòa",
                                "unit": "Cái",
                                "unitPrice": 180000.00,
                                "quantityRequested": 3,
                                "quantityIssued": 0,
                                "quantityRemaining": 3,
                                "quantityOnHand": 1,
                                "quantityReserved": 0,
                                "quantityAvailable": 1,
                                "status": "PENDING",
                                "fulfillmentStatus": "INSUFFICIENT_STOCK",
                                "shortageQuantity": 2,
                                "canFulfill": False,
                                "message": "Thiếu 2 cái",
                            }
                        ],
                        "previewAt": "2026-12-23T10:00:00",
                        "note": "Thiếu tồn kho cho 1 phụ tùng",
                    }
                ),
            )
        if request.url.path.endswith("/backorders"):
            return httpx.Response(
                200,
                json=envelope(
                    [
                        {
                            "poId": po_id,
                            "poNumber": "PO-BO-2026-001",
                            "orderStatus": "ORDERED_FACTORY",
                            "expectedDeliveryDate": "2026-12-28",
                            "createdBy": item_id,
                            "createdAt": "2026-12-23T09:00:00",
                            "targetJobCardId": job_card_id,
                            "totalItems": 1,
                            "totalQuantityOrdered": 2,
                            "totalQuantityReceived": 0,
                            "items": [
                                {
                                    "poItemId": 10,
                                    "partId": PART_ID,
                                    "partNumber": "PT-000001",
                                    "partName": "Lọc gió điều hòa",
                                    "quantityOrdered": 2,
                                    "quantityReceived": 0,
                                    "quantityPending": 2,
                                    "targetJobCardId": job_card_id,
                                    "targetPartRequestId": item_id,
                                }
                            ],
                        }
                    ]
                ),
            )
        return httpx.Response(
            200,
            json=envelope(
                [
                    {
                        "itemId": item_id,
                        "jobCardId": job_card_id,
                        "partId": PART_ID,
                        "partNumber": "PT-000001",
                        "partName": "Lọc gió điều hòa",
                        "unit": "Cái",
                        "quantityRequested": 3,
                        "quantityIssued": 1,
                        "unitPrice": 180000.00,
                        "totalAmount": 540000.00,
                        "status": "PARTIALLY_ISSUED",
                        "issuedBy": item_id,
                        "issuedAt": "2026-12-23T09:30:00",
                    }
                ]
            ),
        )

    harness = _Harness(responder)
    parts = harness.run(lambda client: client.get_job_card_parts(job_card_id=job_card_id, access_token=TOKEN))
    preview = harness.run(lambda client: client.preview_job_card_parts(job_card_id=job_card_id, access_token=TOKEN))
    backorders = harness.run(lambda client: client.get_job_card_backorders(job_card_id=job_card_id, access_token=TOKEN))

    assert len(parts) == 1 and isinstance(parts[0], JobCardPartItem)
    assert parts[0].quantity_requested == 3
    assert isinstance(preview, JobCardOutboundPreview)
    assert preview.insufficient_items_count == 1
    assert preview.items[0].shortage_quantity == 2
    assert len(backorders) == 1 and isinstance(backorders[0], PartBackorder)
    assert backorders[0].po_number == "PO-BO-2026-001"
    assert [req.url.path for req in harness.requests] == [
        f"/api/v1/parts/job-cards/{job_card_id}",
        f"/api/v1/parts/job-cards/{job_card_id}/preview",
        f"/api/v1/parts/job-cards/{job_card_id}/backorders",
    ]

    with pytest.raises(ValueError):
        harness.run(lambda client: client.get_job_card_parts(job_card_id="bad-uuid", access_token=TOKEN))
    with pytest.raises(ValueError):
        harness.run(lambda client: client.preview_job_card_parts(job_card_id="bad-uuid", access_token=TOKEN))
    with pytest.raises(ValueError):
        harness.run(lambda client: client.get_job_card_backorders(job_card_id="bad-uuid", access_token=TOKEN))
    assert len(harness.requests) == 3
