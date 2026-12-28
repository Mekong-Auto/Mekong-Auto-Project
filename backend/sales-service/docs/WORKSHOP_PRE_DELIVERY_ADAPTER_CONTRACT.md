# Contract HTTP Adapter Sales → Workshop (Lắp phụ kiện trước bàn giao)

## 1. Cấu hình Opt-in (`application.yml`)
* `sales.workshop.pre-delivery-enabled` (`SALES_WORKSHOP_PRE_DELIVERY_ENABLED`, mặc định `false`)
* `sales.workshop.base-url` (`WORKSHOP_SERVICE_BASE_URL`, mặc định rỗng)
* `sales.workshop.connect-timeout-ms` (`SALES_WORKSHOP_CONNECT_TIMEOUT_MS`, mặc định `2000`, hợp lệ `1..15000`)
* `sales.workshop.read-timeout-ms` (`SALES_WORKSHOP_READ_TIMEOUT_MS`, mặc định `10000`, hợp lệ `1..15000`)
* Khi `pre-delivery-enabled=false`: đăng ký `UnavailableWorkshopPreDeliveryClient`, mọi lời gọi trả `503 WORKSHOP_SERVICE_UNAVAILABLE` và không phát HTTP.
* Khi `pre-delivery-enabled=true`: bắt buộc `base-url` là origin `http`/`https` hợp lệ (không userInfo, query, fragment, path). Không hardcode URL deployment.

## 2. Endpoints, Headers & Bảo mật truyền tải
| Thao tác | Method & Path phía Workshop | Headers |
|---|---|---|
| Submit (ACK) | `PUT /api/v1/services/pre-delivery-accessories/{salesRequestId}` | `Authorization: Bearer <jwt>`, `Idempotency-Key: <salesOperationId>` |
| Sync | `GET /api/v1/services/pre-delivery-accessories/{salesRequestId}` | `Authorization: Bearer <jwt>` |
| Cancel | `POST /api/v1/services/pre-delivery-accessories/{salesRequestId}/cancel` | `Authorization: Bearer <jwt>`, `Idempotency-Key: <salesOperationId>` |

* **Bearer forwarding:** Lấy trực tiếp từ `JwtAuthenticationToken` trong `SecurityContextHolder`; không lưu/log token, không dùng dev-header fallback, không dùng service token giả. Thiếu JWT trả `401 WORKSHOP_AUTH_REQUIRED` trước khi gọi HTTP.
* **Chống redirect & retry:** Tắt `instanceFollowRedirects` để không làm lộ Bearer sang host khác; không tự động retry sinh operation mới; `RestWorkshopPreDeliveryClient` kiểm tra `ensureNonTransactional()` để bảo đảm mọi lệnh HTTP chạy ngoài transaction DB.
* **Phạm vi transaction phía nguồn bàn giao (`WorkshopDeliverySourceService`):** `listCompleted` và `getCompleted` đọc projection bàn giao và biển số mới nhất trong cùng snapshot DB `REPEATABLE_READ` (`readOnly = true`), đóng transaction trước khi gọi `VehicleClient` qua HTTP.

## 3. Mẫu JSON (Đã xác nhận vs Đề xuất)

### 3.1. `PUT` Response — **Đề xuất chờ Workshop xác nhận**
*(Hai tài liệu thống nhất ngày 17/12 chưa có mẫu JSON/envelope đầy đủ cho response của `PUT`.)*
```json
{
  "salesRequestId": "550e8400-e29b-41d4-a716-446655440001",
  "requestVersion": 1,
  "workItemsHash": "sha256:8efc38174160751765b4bdec7b941b09ec3d24dc4c76df2bddefcd8b64e1cea2",
  "contractId": "550e8400-e29b-41d4-a716-446655440002",
  "vin": "RL4BZ3CDX00000001",
  "eventSequence": 1,
  "confirmationStatus": "PENDING_CONFIRMATION",
  "executionStatus": "RECEIVED",
  "acknowledgedAt": "2026-12-17T04:50:00Z"
}
```
* Sales bắt buộc đối chiếu `salesRequestId`, `requestVersion`, `workItemsHash` (và `contractId`/`vin` nếu có mặt). ACK không mở gate bàn giao.

### 3.2. `GET` & `POST .../cancel` Response — **Theo `WorkshopSummarySnapshot` đã chốt**
```json
{
  "salesRequestId": "550e8400-e29b-41d4-a716-446655440001",
  "requestVersion": 1,
  "contractId": "550e8400-e29b-41d4-a716-446655440002",
  "vin": "RL4BZ3CDX00000001",
  "eventSequence": 4,
  "workItemsHash": "sha256:8efc38174160751765b4bdec7b941b09ec3d24dc4c76df2bddefcd8b64e1cea2",
  "confirmation": {
    "status": "CONFIRMED",
    "confirmedBy": "11111111-1111-4111-8111-111111111106",
    "confirmedAt": "2026-12-17T04:55:00Z",
    "estimatedStartAt": null,
    "estimatedCompletionAt": null,
    "reason": "OK",
    "advisorNotes": null
  },
  "sourcedPricing": null,
  "executionStatus": "COMPLETED",
  "mandatoryItemsCompleted": true,
  "qcStatus": "PASSED",
  "jobCardId": "770e8400-e29b-41d4-a716-446655440001",
  "qcInspectionId": "880e8400-e29b-41d4-a716-446655440001",
  "verifiedVersion": 1,
  "verifiedWorkItemsHash": "sha256:8efc38174160751765b4bdec7b941b09ec3d24dc4c76df2bddefcd8b64e1cea2",
  "completedAt": "2026-12-17T05:30:00Z",
  "qcInspectedAt": "2026-12-17T05:45:00Z",
  "cancellation": null
}
```
* Không dùng fallback nhiều envelope để che sai contract.

## 4. Mapping lỗi, Replay Snapshot & State Machine
| Phản hồi / Tình huống | Mapping trong `RestWorkshopPreDeliveryClient` | Xử lý phía `PreDeliveryAccessoryService` |
|---|---|---|
| Thiếu JWT local | `401 WORKSHOP_AUTH_REQUIRED` | Retryable (`SUBMIT_PENDING` / `CANCEL_PENDING`) |
| `401` upstream | `401 WORKSHOP_UNAUTHORIZED` | Retryable (`SUBMIT_PENDING` / `CANCEL_PENDING`) |
| `403` upstream | `403 WORKSHOP_FORBIDDEN` | Retryable (`SUBMIT_PENDING` / `CANCEL_PENDING`) |
| `404` (`PRE_DELIVERY_ACCESSORY_NOT_FOUND`) | `404 WORKSHOP_REQUEST_NOT_FOUND` | Retryable (`SUBMIT_PENDING` / `CANCEL_PENDING`) |
| `404` khác (sai route/proxy) | `404 WORKSHOP_ENDPOINT_NOT_FOUND` | Retryable (`SUBMIT_PENDING` / `CANCEL_PENDING`) |
| Timeout (`SocketTimeoutException`) | `504 WORKSHOP_TIMEOUT` | Retryable (`SUBMIT_PENDING` / `CANCEL_PENDING`) |
| `408` upstream (HTTP 408 trong response) | `502 WORKSHOP_INVALID_RESPONSE` | `502 >= 500` → retryable (`SUBMIT_PENDING` / `CANCEL_PENDING`) |
| `5xx` / lỗi kết nối | `503 WORKSHOP_SERVICE_UNAVAILABLE` | Retryable (`SUBMIT_PENDING` / `CANCEL_PENDING`) |
| `409` upstream | `409 WORKSHOP_CONFLICT` (kèm `details.upstreamCode` nếu có) | Submit: giữ request ở `SUBMIT_PENDING`, lưu operation là `FAILED_TERMINAL` và dùng `/sync` để đối soát; Cancel: giữ `CANCEL_PENDING` và cho retry |
| `400` / `422` upstream | `400`/`422 WORKSHOP_REQUEST_REJECTED` (kèm `details.upstreamCode` nếu có) | `recoverSubmitRejected` / `recoverCancelRejected` |
| `3xx` / body rỗng / JSON lỗi / thiếu khóa định danh | `502 WORKSHOP_INVALID_RESPONSE` | `502 >= 500` → retryable; không mở gate |

* **Replay snapshot (`PreDeliveryAccessoryService`):** Khi `incomingSeq == currentSeq` và đã có `lastSummarySnapshot`, `isSameSnapshot` so sánh JSON theo ngữ nghĩa (`jsonNodesEqual`: không phụ thuộc thứ tự thuộc tính object và scale số `BigDecimal` như `100` với `100.00`); chỉ khi khác mới coi là xung đột sequence.
* **Phục hồi thao tác kẹt & replay legacy (`FAILED_TERMINAL`):**
  * Replay legacy chỉ áp dụng cho `FAILED_TERMINAL` do HTTP `404`, snapshot rỗng, đúng `Idempotency-Key`, đúng payload và đúng operation hiện hành trong trạng thái pending tương ứng (`SUBMIT_PENDING` / `CANCEL_PENDING`).
  * Với operation hủy cũ bị từ chối dứt khoát (`400`/`422`), operation thay thế lấy `targetVersion` từ operation cũ đó.
* Không đưa raw upstream body, token hoặc contact PII vào lỗi trả về.
* **Giới hạn nghiệm thu:** Các test sử dụng `HttpServer` loopback nội bộ (mock HTTP) và `PlatformTransactionManager` giả lập trong unit test, **không** thay thế kiểm thử tích hợp end-to-end với `workshop-service` và `identity-service` thật.
