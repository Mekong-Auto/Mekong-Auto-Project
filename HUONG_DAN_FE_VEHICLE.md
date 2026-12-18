# Hướng dẫn FE Vehicle — Kho xe và PDI

Tài liệu dành cho Staff Portal tại `/staff/vehicle/vins`. Thay dữ liệu mock và thao tác PDI local trong [VehiclesPage.tsx](frontend/apps/staff-portal/src/pages/vehicle/VehiclesPage.tsx) bằng API Vehicle. Contract được kiểm chứng với PostgreSQL 17 và JWT Identity trong môi trường cô lập. FE cần môi trường đã chạy bản BE tương ứng.

## Kết nối và phân quyền

- Dùng `apiEndpoints.vehicle` từ `@mekong/api-client`, cấu hình bằng `VITE_VEHICLE_API_URL`. Giá trị local mặc định là `http://localhost:8083`. Khi đi qua Gateway, dùng origin Gateway của môi trường. Nối prefix `/api/v1/vehicles` đúng một lần.
- Gửi `Authorization: Bearer <accessToken>` từ session Identity hiện tại (`useAuth().session?.accessToken`). Khi gọi thẳng Vehicle từ origin khác, môi trường BE cần cho phép origin của Staff Portal qua CORS.
- Response thành công có `{ data, message? }`. Lỗi có `status`, `code`, `message`, `details`, `timestamp`, `path`. Hiển thị riêng trạng thái tải, danh sách rỗng và lỗi kết nối.

| Vai trò | Quyền phía BE |
| --- | --- |
| `VEHICLE_WAREHOUSE` | Đọc danh mục, tồn kho, VIN và PDI. Tạo lô, đăng ký VIN, cập nhật kho và ghi PDI. |
| `CAR_SALES_STAFF`, `SALES_MANAGER`, `GENERAL_MANAGER`, `SERVICE_ADVISOR`, `FOREMAN_QC` | Đọc danh mục, tồn kho, VIN và PDI. |
| `FINANCE_CASHIER` | Đọc `GET /inventory`. |

Route hiện có guard `VIN_VIEW`. FE kiểm tra thêm quyền theo từng thao tác, chỉ hiện chức năng ghi cho `VEHICLE_WAREHOUSE` và dùng `PDI_UPDATE` hiện có cho nút ghi PDI. Với tài khoản chỉ đọc danh sách, hiển thị các trường có sẵn trong bảng và không mở thao tác cần API chi tiết.

## Danh sách kho, chi tiết VIN và danh mục

Các path bên dưới tính từ `/api/v1/vehicles`.

| Method và path | Dữ liệu trong `data` |
| --- | --- |
| `GET /inventory` | Mảng `vin`, `modelId`, `modelName`, `variantId`, `variantName`, `color`, `status`, `pdiStatus`, `location`. |
| `GET /{vin}` | Chi tiết xe, gồm `modelCode`, `shipmentId`, `engineNumber`, `pdiCheckedBy`, `pdiCheckedAt`, `arrivalDate`, `expectedArrivalDate`, `createdAt`. |
| `GET /{vin}/pdi-inspections` | `vin`, `inventoryStatus`, `currentPdiStatus`, `pdiCheckedBy`, `pdiCheckedAt`, `history`. Biên bản có `pdiId`, `inspectedBy`, `inspectedAt`, `result`, checklist và ghi chú. |
| `GET /catalog/models` | Dòng xe đang hoạt động. Các trường `id`, `modelCode`, `modelName`, `segment`, `manufacturer`. |
| `GET /catalog/models/{modelId}/variants` | Phiên bản đang hoạt động thuộc dòng đang hoạt động. Các trường `id`, `modelId`, `name`, `price`. |
| `GET /catalog/variants/{variantId}` | Tra phiên bản theo ID, kể cả bản ghi lịch sử. Các trường `variantId`, `modelId`, `variantName`, `modelName`, `modelCode`, `listedPrice`. |
| `POST /batch-lookup` | Body `{ "vins": ["..."] }`, tối đa 100 VIN mỗi lần. Kết quả là map theo VIN có thông tin dòng và phiên bản. |

- Hiển thị hai cột riêng cho `status` và `pdiStatus`. Kho dùng `INCOMING`, `IN_WAREHOUSE`, `DISPLAY`, `TEST_DRIVE`, `HOLD`, `SOLD`, `DELIVERED`. PDI dùng `PENDING`, `PASSED`, `FAILED`.
- Đổi bộ lọc mock `IN_STOCK` thành `IN_WAREHOUSE`. Tab “Chờ PDI” lọc `pdiStatus === 'PENDING'`. API tồn kho trả toàn bộ mảng, FE có thể tìm, lọc và phân trang local.
- Dùng VIN làm khóa dòng, chuẩn hóa bỏ khoảng trắng đầu/cuối và viết hoa. Ngày dùng `YYYY-MM-DD`, thời điểm dùng ISO-8601 có offset.
- Giá và năm xe trong màn mock chưa có trong response tồn kho. Nếu cần giá, lấy `listedPrice` từ chi tiết phiên bản và định dạng VND trên giao diện. Năm xe cần contract dữ liệu riêng.

## Ghi biên bản PDI

Thủ kho gửi `POST /{vin}/pdi-inspections`. Nếu dùng `POST /pdi-inspections`, bổ sung `vin` vào body.

```json
{
  "pdiType": "PRE_DELIVERY_PDI",
  "result": "FAILED",
  "batteryVoltage": 11.4,
  "tirePressureOk": true,
  "exteriorInteriorOk": true,
  "fluidLevelsOk": true,
  "checklistDetails": { "battery": "FAILED" },
  "notes": "Cần kiểm tra lại ắc quy"
}
```

- `pdiType` phải là `PRE_DELIVERY_PDI`, `result` là `PASSED` hoặc `FAILED`. BE lấy người kiểm tra từ JWT. Có thể bỏ `inspectedAt` để dùng giờ server. Nếu nhập giờ thực tế, gửi ISO-8601 kèm offset. Ghi chú tối đa 1.000 ký tự.
- Khóa nút gửi trong lúc xử lý. Sau `201`, dùng `currentPdiStatus`, `currentPdiCheckedAt` và `appliedToInventory`, rồi tải lại hàng trên bảng và lịch sử. Nếu `appliedToInventory=false`, báo “Đã lưu biên bản. Kết quả PDI hiện hành vẫn theo lần kiểm tra mới hơn.” Ghi PDI giữ nguyên trạng thái kho.
- Bàn giao do Sales xử lý. Khi Sales trả `HANDOVER_PDI_NOT_PASSED`, hiển thị rằng xe chưa đạt PDI. Workshop quản lý QC lắp phụ kiện qua luồng riêng.

## Nhập lô, đăng ký VIN và cập nhật kho

| Method và path | Body |
| --- | --- |
| `POST /shipments` | `shipmentCode`, `oemOrderRef`, `departureDate`, `expectedArrivalDate`, `status`. Dùng `PLANNED` hoặc `IN_TRANSIT` cho lô mới. Ngày đến dự kiến từ ngày xuất phát trở đi. Dùng `data.shipmentId` sau `201` để tiếp tục nhập VIN. |
| `POST /inventory` | `vin`, `variantId`, `engineNumber`, `color`, `location`, `status`. Có thể gửi `shipmentId`, `arrivalDate`, `expectedArrivalDate`. Trạng thái ban đầu là `INCOMING` hoặc `IN_WAREHOUSE`. |
| `PATCH /{vin}/location` | `{ "location": "Bãi A - Ô 03" }`. |
| `PATCH /{vin}/status` | `{ "targetStatus": "IN_WAREHOUSE" }`. Ví dụ xác nhận xe từ `INCOMING` vào kho. |

BE chưa có API riêng để liệt kê lô đã tồn tại. FE có thể tiếp tục nhập VIN theo `shipmentId` vừa tạo. Hiển thị `HOLD`, `SOLD`, `DELIVERED` theo dữ liệu trả về. Luồng Sales tự đồng bộ ba trạng thái này sang Vehicle vẫn chờ contract.

## Xử lý lỗi và checklist

| HTTP | Cách xử lý trên FE |
| --- | --- |
| `400` | Giữ dữ liệu đã nhập và báo lỗi theo `code`, như `INVALID_VIN`, `INVALID_PDI_REQUEST`. |
| `401` / `403` | `401` đi theo luồng đăng nhập lại. `403` báo thiếu quyền. |
| `404` | Báo VIN, phiên bản hoặc lô không tìm thấy. |
| `409` | Báo trùng VIN, số máy hoặc mã lô theo `code`. |
| `422` | Báo điều kiện nghiệp vụ, như ngày lô sai, chuyển trạng thái không hợp lệ hoặc xe đã bàn giao. |
| `5xx` / mất kết nối | Cho tải lại. Khi một thao tác ghi bị timeout, kiểm tra VIN hoặc lịch sử trước khi gửi lại để tránh tạo trùng. |

- Kiểm bảng kho ở trạng thái tải, rỗng, lỗi và có dữ liệu. Bộ lọc kho và PDI dùng hai trường độc lập.
- Kiểm thủ kho được ghi, người chỉ đọc không thấy nút ghi. Thu ngân đọc tồn kho được và nhận `403` nếu gọi API ghi.
- Kiểm ghi PDI đạt, không đạt và bản ghi cũ đến sau. Tải lại để đối chiếu lịch sử, kết quả hiện hành và trạng thái kho.
- Kiểm nhập VIN trùng, đổi dòng xe để lọc phiên bản, giá VND và tên xe tiếng Việt.
- FE Sales dùng các endpoint Sales hiện có, ví dụ `/api/v1/sales/vehicle-catalog/models` và `/api/v1/sales/vin-reservations/inventory`. Catalog qua Sales cần môi trường bật báo giá và Vehicle HTTP adapter.

Đối chiếu [route FE](frontend/apps/staff-portal/src/routes/vehicle-routes.tsx), [cấu hình URL](frontend/packages/config/src/env.ts), [controller Vehicle](backend/vehicle-service/src/main/java/com/mekong/vehicle/controller/VehicleController.java) và [phân quyền BE](backend/vehicle-service/src/main/java/com/mekong/vehicle/security/SecurityConfig.java).
