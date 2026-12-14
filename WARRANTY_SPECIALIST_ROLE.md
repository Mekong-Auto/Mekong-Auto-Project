# Đặc tả vai trò `WARRANTY_SPECIALIST`

## 1. Mã vai trò và phạm vi nghiệp vụ

| Nội dung | Giá trị |
|---|---|
| Role code nghiệp vụ | `WARRANTY_SPECIALIST` |
| Role code trong JWT/Spring Security | `ROLE_WARRANTY_SPECIALIST` |
| Phạm vi chính | Tiếp nhận và xử lý claim bảo hành; tra cứu chính sách bảo hành theo VIN/km/thời hạn; tra cứu/giám sát chiến dịch triệu hồi và VIN bị ảnh hưởng; mời xử lý VIN triệu hồi; xem thông tin xe, lịch sử dịch vụ, Job Card, hạng mục, QC và backorder liên quan |

Vai trò này **không có quyền mặc định quản trị catalog `/api/v1/services/admin/**`**. Quyền tạo/sửa chính sách bảo hành và chiến dịch/VIN triệu hồi thuộc Admin; phần endpoint phía xưởng chỉ cho phép tra cứu và mời xử lý.

## 2. Endpoint Workshop API có thể truy cập

### Bảo hành và VIN

| Method | Endpoint | Quyền sử dụng |
|---|---|---|
| `POST` | `/api/v1/services/warranty-claims` | Tạo warranty claim |
| `GET` | `/api/v1/services/warranty-claims/**` | Xem danh sách claim, xem theo VIN và xem claim liên quan |
| `PATCH` | `/api/v1/services/warranty-claims/{id}/status` | Cập nhật trạng thái/rà soát/phê duyệt claim theo quy tắc nghiệp vụ |
| `GET` | `/api/v1/services/vehicles/{vin}/warranty-policy` | Kiểm tra eligibility, ngày hết hạn, giới hạn km và km còn lại |
| `GET` | `/api/v1/services/vehicles/{vin}` | Xem hồ sơ xe theo VIN |
| `GET` | `/api/v1/services/vehicles/{vin}/service-history` | Xem lịch sử dịch vụ của xe |
| `GET` | `/api/v1/services/maintenance-packages` | Xem danh mục gói bảo dưỡng |
| `GET` | `/api/v1/services/service-operations` | Xem danh mục công việc dịch vụ |
| `GET` | `/api/v1/services/inspection-packages` | Xem danh mục gói kiểm tra |
| `GET` | `/api/v1/services/inspection-groups` | Xem danh mục nhóm kiểm tra |

### Triệu hồi

| Method | Endpoint | Quyền sử dụng |
|---|---|---|
| `GET` | `/api/v1/services/recalls/check/{vin}` | Tra cứu VIN thuộc chiến dịch triệu hồi |
| `GET` | `/api/v1/services/public/recalls/check/{vin}` | Tra cứu công khai; endpoint này không yêu cầu đăng nhập |
| `GET` | `/api/v1/services/recalls/campaigns` | Xem danh sách chiến dịch triệu hồi |
| `GET` | `/api/v1/services/recalls/campaigns/{id}/affected-vehicles` | Xem danh sách VIN bị ảnh hưởng |
| `POST` | `/api/v1/services/recalls/campaigns/{id}/invite` | Gửi lời mời/nhắc VIN triệu hồi |

### Job Card và hạng mục liên quan

| Method | Endpoint | Quyền sử dụng |
|---|---|---|
| `GET` | `/api/v1/services/job-cards/**` | Xem danh sách/chi tiết Job Card, change logs và route con cho phép theo wildcard |
| `GET` | `/api/v1/services/job-cards/{id}/tasks` | Xem task của Job Card |
| `GET` | `/api/v1/services/job-cards/{id}/tasks/**` | Xem dữ liệu con của task |
| `GET` | `/api/v1/services/job-cards/{id}/backorders` | Xem backorder của Job Card |
| `GET` | `/api/v1/services/job-cards/{id}/qc-inspections/**` | Xem dữ liệu kiểm tra chất lượng |
| `GET` | `/api/v1/services/job-cards/{id}/quotations` | Xem báo giá của Job Card |
| `GET` | `/api/v1/services/job-cards/{id}/quotations/**` | Xem dữ liệu con của báo giá |
| `GET` | `/api/v1/services/quotations/{id}` | Xem chi tiết báo giá |

## 3. Quyền quản trị không cấp cho `WARRANTY_SPECIALIST`

Các API quản trị danh mục dưới `/api/v1/services/admin/**` yêu cầu `ADMIN`, kể cả:

| Nhóm | Ví dụ endpoint |
|---|---|
| Chính sách bảo hành | `GET/POST/PUT/PATCH /api/v1/services/admin/warranty-policies/**` |
| Chiến dịch triệu hồi | `GET/POST/PUT /api/v1/services/admin/recall-campaigns/**` |
| Danh sách VIN triệu hồi | `GET/POST/PUT/DELETE /api/v1/services/admin/recall-campaigns/{id}/vins/**` |

Tương ứng, trong `RecallCampaignController` hiện tại:

| Method | Endpoint | Role hiện tại |
|---|---|---|
| `POST` | `/api/v1/services/recalls/campaigns` | `ADMIN` |

## 4. Trạng thái tài khoản trong Identity và seed

### Identity database hiện tại

- Trong seed [01_identity.sql](C:/Users/Admin/Mekong-Auto-Project/Data%20Mekong-Auto/postgresql/01_identity.sql), chưa có role `ROLE_WARRANTY_SPECIALIST`.
- Seed hiện có 11 role, từ `ROLE_SYSTEM_ADMIN` đến `ROLE_CUSTOMER`; không có dòng seed cho `WARRANTY_SPECIALIST`.
- Chưa có tài khoản mẫu `warranty` trong danh sách `users`.
- Chưa có mapping `user_roles` cho tài khoản/vai trò này.
- [RoleRouteResolver.java](C:/Users/Admin/Mekong-Auto-Project/backend/identity-service/src/main/java/com/mekong/identity/service/RoleRouteResolver.java) chưa có route mặc định cho `WARRANTY_SPECIALIST`.

### Demo trong workshop-service

- Trong `SecurityConfig.java` của `workshop-service`, tài khoản dev/demo `warranty / password` đã được cấu hình với `ROLE_WARRANTY_SPECIALIST`.
- Đây là tài khoản `InMemoryUserDetailsManager` của workshop-service, không phải dữ liệu/tài khoản trong database `mekong_identity`.

### Việc Auth team cần bổ sung

1. Thêm role `ROLE_WARRANTY_SPECIALIST` vào bảng `roles` và seed.
2. Thêm tài khoản demo `warranty` vào `users` nếu môi trường demo yêu cầu đăng nhập qua Identity.
3. Gán role `ROLE_WARRANTY_SPECIALIST` cho user `warranty` trong `user_roles`.
4. Bổ sung permission/RBAC phù hợp nếu không dùng role mapping trực tiếp.
5. Bổ sung route mặc định trong `RoleRouteResolver`, ví dụ Staff Portal route xưởng bảo hành do FE thống nhất.
6. Đảm bảo JWT phát ra claim `roles` chứa `ROLE_WARRANTY_SPECIALIST` hoặc `WARRANTY_SPECIALIST`; `JwtAuthenticationConverter` của Workshop đã chuẩn hóa cả hai dạng.

**Kết luận:** Role đã được Workshop nhận diện và có demo account trong cấu hình dev của workshop, nhưng **chưa tồn tại trong Identity seed database**.
