# Hướng dẫn FE Giám đốc đại lý

Màn điều hành của `GENERAL_MANAGER` nằm tại `/admin/executive` trong Admin Portal. Bản đầu gồm **báo cáo Sales, thực thu Finance, tổng hợp kho/PDI và tra cứu VIN**. Các chức năng trên màn phục vụ giám sát và tra cứu. Nguồn dữ liệu là ba BE Sales, Finance và Vehicle.

## 1. Route, session và API base URL

- Dùng route `executive` có sẵn và thay nội dung `AdminOverviewPage section="executive"` bằng các khối dữ liệu thật. Tái sử dụng `AdminLayout` và luồng đăng nhập hiện có. Tài khoản kiểm thử `gm.director` dùng token chỉ có `GENERAL_MANAGER`.
- Route hiện cho `GENERAL_MANAGER` và `SYSTEM_ADMIN` vào. Hai API báo cáo mới chỉ cho `GENERAL_MANAGER`. Kiểm role trước khi tải dữ liệu GM. Với `SYSTEM_ADMIN`, tiếp tục áp dụng quyền hiện có của portal và tránh gửi các request GM-only. BE quyết định quyền truy cập cuối cùng.
- Dùng `apiEndpoints.sales`, `.finance`, `.vehicle` từ `@mekong/api-client`. Cấu hình lần lượt qua `VITE_SALES_API_URL`, `VITE_FINANCE_API_URL`, `VITE_VEHICLE_API_URL`. Khi dùng Gateway, đặt origin đúng môi trường và nối path đầy đủ dưới đây. Gửi `Authorization: Bearer <accessToken>` từ `useAuth().session?.accessToken`.
- Analytics Sales cần BE bật `sales.features.analytics-enabled=true` trong môi trường tích hợp. `503 FEATURE_REALIGNING_IN_PROGRESS` nghĩa là tính năng chưa bật. Giữ các khối dữ liệu khác hoạt động khi một nguồn lỗi.

## 2. API và dữ liệu hiển thị

| Khối giao diện | API | Contract cần dùng |
| --- | --- | --- |
| Chuyển đổi theo nhân viên | `GET /api/v1/sales/analytics/staff-conversion` | `{data, meta}`. Mỗi hàng có `salesStaffId`, `totalLeads`, `closedLeads`, `handedOverLeads`, `conversionRate`. |
| Phân loại Lead | `GET /api/v1/sales/analytics/lead-classification` | `{data}` gồm `totalLeads`, `totalClosedLeads`, `totalHandedOverLeads`, `overallConversionRate`, `classifications` với nhóm `HOT`, `WARM`, `COLD`. |
| Thực thu Finance | `GET /api/v1/finance/reports/collections` | Object JSON phẳng gồm `from`, `to`, `currency`, `totalCollected`, `transactionCount`, `byPaymentMethod`, `byPaymentPurpose`. |
| Tổng hợp kho và PDI | `GET /api/v1/vehicles/inventory/summary` | `{data}` gồm `modelId`, `variantId`, `unit`, `totalVins`, `byInventoryStatus`, `byPdiStatus`. |
| Tra cứu VIN | `GET /api/v1/vehicles/{vin}` và `GET /api/v1/vehicles/{vin}/pdi-inspections` | `{data}` của xe và lịch sử PDI. Dùng `currentPdiStatus` để hiển thị kết quả PDI hiện hành. |
| Đối chiếu VIN bên Sales | `GET /api/v1/sales/vin-reservations?vin=...` và `GET /api/v1/sales/vehicle-handovers?vin=...` | Danh sách có phân trang. Hiển thị giữ xe và bàn giao theo phản hồi từng nguồn. |

### Báo cáo theo kỳ

- Cả Sales Analytics và Finance yêu cầu `from`, `to` là ISO-8601 có offset, `from < to` và khoảng tối đa 366 ngày. Hiển thị ngày theo `Asia/Ho_Chi_Minh`. Với kỳ chọn cả ngày 1–18/12, gửi từ `2026-12-01T00:00:00+07:00` đến `2026-12-19T00:00:00+07:00`. Khoảng lọc là `[from, to)`. Dùng `URLSearchParams` để encode dấu `+`. Finance trả mốc thời gian chuẩn UTC, FE đổi lại múi giờ hiển thị.
- `staff-conversion` hỗ trợ `page` bắt đầu từ 1, `pageSize` mặc định 20 và tối đa 100. Ví dụ `sort=conversionRate,desc`. Tỷ lệ đã ở đơn vị phần trăm, hiển thị `null` là `—`.
- Analytics Sales tính trên Lead **được tạo trong kỳ**. Nhãn nên dùng “Lead đã chốt trong nhóm Lead được tạo trong kỳ” và “Lead đã bàn giao trong nhóm Lead được tạo trong kỳ”. Báo cáo phân loại phản ánh nhóm đã lưu trên Lead.
- Finance hiển thị **thực thu đã xác nhận (VND)** và **số giao dịch**, cùng phân nhóm theo phương thức và mục đích thu. BE chỉ cộng giao dịch `CONFIRMED` bằng VND, mỗi giao dịch một lần. Phiếu thu Sales đã xác nhận vẫn được tính khi chờ đồng bộ. FE hiển thị nguyên giá trị các nhóm bằng `0` và định dạng tiền bằng `Intl.NumberFormat` với `vi-VN`, `currency: 'VND'`.

### Kho xe và tra cứu VIN

- `inventory/summary` là ảnh chụp trạng thái hiện tại, dùng bộ lọc riêng `modelId` và `variantId` dạng số nguyên dương. Lấy option từ `GET /api/v1/vehicles/catalog/models` và `GET /api/v1/vehicles/catalog/models/{modelId}/variants`. Khi đổi dòng, xóa phiên bản đã chọn rồi tải danh sách mới. Bỏ query của bộ lọc chưa chọn.
- Vẽ hai nhóm riêng. Trạng thái kho gồm `INCOMING`, `IN_WAREHOUSE`, `DISPLAY`, `TEST_DRIVE`, `HOLD`, `SOLD`, `DELIVERED`. PDI gồm `PENDING`, `PASSED`, `FAILED`. Hai nhóm cùng đếm một tập VIN, nên dùng `totalVins` làm tổng chung. Bộ lọc hợp lệ không khớp trả `200`, `totalVins=0` và đủ các nhóm bằng 0.
- Chuẩn hóa VIN bằng trim và viết hoa. Mở chi tiết Vehicle và PDI theo VIN, rồi tải riêng giữ xe và bàn giao từ Sales. Phân biệt VIN không tồn tại (`404`) với VIN có thật nhưng chưa phát sinh giữ xe hoặc bàn giao. Chỉ hiển thị dữ liệu đọc cho GM.

## 3. Trạng thái giao diện và nghiệm thu FE

1. Đăng nhập token chỉ có `GENERAL_MANAGER`, vào `/admin/executive`, tải đủ ba khối Sales, Finance và Vehicle. Hai API báo cáo mới trả `200` cho GM. Các role đối chứng bị từ chối tại API tương ứng.
2. Đổi kỳ có offset `+07:00`. Kiểm dữ liệu Finance bao gồm giao dịch đúng `from` và loại giao dịch đúng `to`. Kỳ trống hiện số 0. Thiếu hoặc sai tham số và khoảng quá 366 ngày hiện lỗi bên bộ lọc đang dùng.
3. Đổi dòng/phiên bản, kiểm bộ lọc kho không khớp và đối chiếu tổng của từng nhóm với `totalVins`. Đổi kỳ báo cáo giữ nguyên bộ lọc kho.
4. Tra một VIN có lịch sử PDI, giữ xe hoặc bàn giao. Nếu một trong các API tra cứu lỗi, giữ dữ liệu từ các nguồn đã tải thành công.
5. Kiểm `401` qua luồng xác thực hiện có, `403` hiển thị thiếu quyền, và lỗi mạng/`5xx` có nút thử lại trên khối lỗi. Khi đổi bộ lọc nhanh, bỏ qua phản hồi thuộc bộ lọc cũ. Màn chỉ có thao tác giám sát và tra cứu.

Kết quả BE tham chiếu đã đạt trong môi trường cô lập gồm Finance 58/58, Vehicle 16/16 và JWT Identity trên hai API báo cáo mới. FE cần nghiệm thu lại qua Gateway và môi trường triển khai được giao.

Đối chiếu [route Admin](frontend/apps/admin-portal/src/routes/admin-routes.tsx), [trang điều hành](frontend/apps/admin-portal/src/pages/AdminPages.tsx), [Analytics Sales](backend/sales-service/src/main/java/com/mekong/sales/controller/SalesAnalyticsController.java), [báo cáo Finance](backend/finance-service/src/main/java/com/mekong/finance/controller/FinanceReportController.java), [tổng hợp Vehicle](backend/vehicle-service/src/main/java/com/mekong/vehicle/controller/VehicleController.java) và [hướng dẫn FE Kho xe](HUONG_DAN_FE_VEHICLE.md).
