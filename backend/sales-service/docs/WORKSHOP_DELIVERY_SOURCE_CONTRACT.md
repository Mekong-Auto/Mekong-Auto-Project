# Contract API nguồn bàn giao Sales → Workshop (Chỉ đọc)

## 1. Endpoints
* `GET /api/v1/sales/integrations/workshop/deliveries`
  * Query params:
    * `page`: số nguyên `>= 1`, mặc định `1`
    * `pageSize`: số nguyên `1..100`, mặc định `20`
    * `vin`: tùy chọn, khớp `[A-HJ-NPR-Z0-9]{17}`
    * `updatedFrom`: tùy chọn, ISO-8601 có offset (inclusive: `handoverUpdatedAt >= updatedFrom`)
    * `updatedTo`: tùy chọn, ISO-8601 có offset (exclusive: `handoverUpdatedAt < updatedTo`)
    * Nếu truyền cả hai thì bắt buộc `updatedFrom < updatedTo` (nếu không trả `400`).
  * Sort server cố định: `handoverUpdatedAt ASC, handoverId ASC`.
  * Trang rỗng trả `200` với `data: []` và không thực hiện lookup sang Vehicle.
* `GET /api/v1/sales/integrations/workshop/deliveries/{handoverId}`
  * `handoverId`: UUID hợp lệ (sai định dạng trả `400`).
  * Chỉ trả hồ sơ bàn giao `COMPLETED` đã commit; không tồn tại hoặc chưa `COMPLETED` trả `404 HANDOVER_NOT_FOUND`.

## 2. Xác thực & Quyền truy cập
* Yêu cầu JWT RS256 hợp lệ từ Identity (`Authorization: Bearer <token>`) thỏa validator hiện hữu (`sub` UUID, `issuer`, `audience`, không nới lỏng hoặc cấp tài khoản/token giả).
* Chỉ cho phép role `SERVICE_ADVISOR` hoặc `FOREMAN_QC`.
* Không mở `permitAll`, không cho phép dùng `X-Dev-Role` giả role Workshop, và không mở rộng quyền đọc sang các API Sales khác (`/api/v1/sales/contracts/**`, `/api/v1/sales/vehicle-handovers/**`).

## 3. Payload, Nullability & Ngữ nghĩa dữ liệu
* **Envelope chuẩn Sales:**
  * List: `{ "data": [ ... ], "meta": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 } }`
  * Detail: `{ "data": { ... } }`
  * Error: `{ "status", "code", "message", "details", "timestamp", "path" }`
* **Các trường của mỗi item:**
  * `handoverId` (`UUID`, non-null)
  * `contractId` (`UUID`, non-null)
  * `handoverStatus` (`String`, luôn `"COMPLETED"`)
  * `vin` (`String`, 17 ký tự, non-null)
  * `handoverDate` (`OffsetDateTime`, non-null — thời điểm bàn giao nghiệp vụ)
  * `odometerAtHandover` (`int`, non-null)
  * `handoverUpdatedAt` (`OffsetDateTime`, non-null — `updated_at` của `vehicle_handovers`)
  * `contractBuyer`:
    * `salesCustomerId` (`UUID`, non-null — ID khách hàng lịch sử của hợp đồng Sales)
    * `identityUserId` (`UUID`, **nullable** — mapping `customers.user_id` **hiện tại**; không đồng nhất với `salesCustomerId`)
    * `fullName` (`String`, non-null — tên Customer **hiện tại**, không phải snapshot lịch sử lúc bàn giao)
    * `phone` (`String`, non-null — số điện thoại Customer **hiện tại**, không phải snapshot lịch sử lúc bàn giao)
  * `licensePlate` (`String`, **nullable** — từ hồ sơ `registration_expenses` mới nhất theo `createdAt DESC, id DESC`, có thể `null`)
  * `vehicleInfo` (**bắt buộc có nguồn Vehicle catalog khi trả `200`**): `{ modelId, modelCode, modelName, variantId, variantName }`
    * `modelCode` là mã model chuẩn từ Vehicle catalog, **bắt buộc** cho mọi hồ sơ trả thành công (`200`).
    * Nếu `VehicleClient` không khả dụng, không tìm thấy VIN hoặc thiếu `modelCode`, API trả `503 VEHICLE_SERVICE_UNAVAILABLE` (không bỏ âm thầm bản ghi, không trả `total` sai và không trả `modelCode` giả/`null`).
  * `ownershipStatus`: cố định `"BUYER_AT_HANDOVER_ONLY"`
  * `warrantyPolicyStatus`: cố định `"NOT_AVAILABLE_IN_SALES"`
* **Dữ liệu KHÔNG trả:** chỉ trả `fullName` và `phone` trong `contractBuyer`; không trả `identityNumber`, `email`, `address`, tiền hợp đồng, chữ ký, checklist hoặc `currentOwner`. Không log PII hoặc token.
* **Giới hạn nghiệp vụ:** API này **không** hỗ trợ chuyển chủ hiện tại và **không** tính chính sách/hạn bảo hành (phần bảo hành do Workshop xử lý theo chính sách `modelCode`).

## 4. Live Projection, giới hạn `updatedFrom` & Trách nhiệm Workshop
* Đây là **live projection** (không phải snapshot lịch sử bất biến, không phải event feed/outbox): `contractBuyer.fullName`, `contractBuyer.phone`, `contractBuyer.identityUserId`, `licensePlate` và `vehicleInfo` phản ánh trạng thái hiện tại tại thời điểm đọc.
* `handoverUpdatedAt` chỉ phản ánh thay đổi trên bảng `vehicle_handovers`; các cập nhật sau đó trên `customers` (`full_name`, `phone`, `user_id`), `registration_expenses` hoặc Vehicle **không** nhất thiết làm đổi `handoverUpdatedAt`.
* Khoảng lookback hữu hạn theo `updatedFrom` cũng không bảo đảm bắt mọi giao dịch commit muộn hoặc cập nhật xuyên bảng.
* **Trách nhiệm phía Workshop:** Tự tổ chức poll, checkpoint, retry, idempotent upsert vào `customer_vehicles`, và **chạy full reconciliation định kỳ** ngoài luồng poll/lookback để đồng bộ đầy đủ. Sales không gửi outbound HTTP, webhook, broker hay nhận ACK.
