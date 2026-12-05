# Kiểm chứng sửa review PR90–93 — 05/12/2026

Phạm vi: nhánh `integration/sales-lead-customer`, sửa các mục còn sót sau tích hợp.

- Xóa migration `003_sales_lead_customer_conversion.sql` và `019_sales_customer_sales_staff.sql` bị giữ lại khi merge. Migration có guard `023`/`024` là đường nâng cấp chính thức cho metadata chuyển Customer và cột `customers.sales_staff_id`.
- Xóa overload cũ `LeadService.convertToCustomer(UUID)`; controller chỉ dùng request chọn Customer hoặc `createNew`.
- Khi bật dev-auth, danh bạ và kiểm UUID nhận Lead dùng chung danh sách fixture cấu hình `sales.security.dev-staff-ids`. Profile dev mặc định dùng hai UUID staff seed có đuôi `104`/`105`; có thể ghi đè bằng `SALES_DEV_STAFF_IDS` (UUID phân cách dấu phẩy). UUID ngoài danh sách bị từ chối. Đây là fixture local, không xác minh trạng thái tài khoản thật ở Identity.
- Khi tắt dev-auth, danh bạ và kiểm UUID luôn gọi Identity bằng JWT, bất kể cấu hình fixture. Startup guard vẫn bắt buộc profile dev, bind loopback và cấm production/staging khi dùng dev-auth.

## Bằng chứng

- Maven JDK 21: 471 test Sales, không failure/error/skipped; package JAR đạt.
- PostgreSQL `postgres:17-alpine`, hai container mới dùng tmpfs riêng: fresh và upgrade từ schema/migrations develop `94c39eb`.
- Trên mỗi DB chạy `03_sales.sql` + đúng tập migration `NNN_sales.sql`/`NNN_sales_*.sql` hai lần. Count và checksum toàn dòng các bảng Sales giữ nguyên sau replay; đủ cột contact address, conversion metadata và staff owner.
- JAR mới khởi động trên cả hai DB với `ddl-auto=validate`; `/health` và `/leads/assignees` bằng dev-auth trả 200.
- E2E HTTP thật trên DB fresh: tạo Lead chỉ tên/SĐT → xem matches → tạo Customer → replay giữ timestamp → tạo Lead legacy bằng `customerId` → lái thử → báo giá/submit → giữ VIN → Finance xác nhận cọc → tạo/ký hợp đồng → GET Lead trả `WON`.
- Fixture nghiệp vụ tạo qua API; Vehicle chỉ đọc seed trong DB cô lập. Không migration/cleanup trên DB cũ, không SQL dựng trạng thái tiền. Sau kiểm chứng đã xóa các container/tmpfs và network riêng.

Evidence ngoài repo: `%TEMP%\mekong-sales-baselines\reviewfix-20261205-200716\` (results, snapshot, JAR hash, startup logs, HTTP và manifest); Maven log `%TEMP%\mekong-reviewfix-maven-final.log`.

Giới hạn: dev-auth trong container chỉ bind loopback nội bộ, probe bằng `docker exec`; không expose dev-auth ra host. Kiểm JWT→Identity bằng HTTP mock trong test, chưa nghiệm thu Identity/JWT/HTTPS trên môi trường dùng chung. Không áp dụng migration lên DB hiện hữu. PostgreSQL upgrade dùng nền develop tại mốc review `94c39eb`.
