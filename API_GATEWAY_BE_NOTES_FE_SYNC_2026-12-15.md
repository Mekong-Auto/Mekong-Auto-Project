# Ghi chú cho BE — API Gateway & Identity Service (SV01) — đồng bộ FE dịch vụ

- Ngày kiểm tra: 15/12/2026
- Nhánh FE làm việc: `feature/sv07-staff-portal`, HEAD `728821fa65336b796d6b3118bae6a9d15e8f2c1e` (`chuyển role`)
- Phạm vi đợt này: chỉ sửa `frontend/` (`apps/staff-portal`, `packages/api-client`, `.env.example`) và tài liệu; **không sửa backend, schema, migration, cấu hình BE**; không commit/push.
- Tài liệu này chỉ ghi việc thuộc **API Gateway (`backend/api-gateway`, SV01)** và **Identity Service (`backend/identity-service`, SV01)**. Các điểm thuộc `workshop-service` (SV04) nằm ở `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md`; kết quả kiểm chứng đầy đủ ở `WORKSHOP_BE_FE_ALIGNMENT_VERIFICATION_2026-12-15.md`.
- Ghi chú: bản này được tái lập ngày 15/12/2026 sau khi phát hiện file bị thiếu khỏi working tree (file cũ chỉ được tham chiếu từ ghi chú workshop). Nội dung dưới đây dựa trên cấu hình/code hiện tại và bằng chứng runtime mới, thay thế mọi bản lưu ngoài repo nếu có.

## 1. Kết quả kiểm tra runtime mới (15/12/2026)

- Dựng lại image từ source hiện tại cho `identity-service`, `api-gateway`, `workshop-service`, `parts-service` (`docker compose -p mekong-verify ... build`, exit 0, 576s). Stack chạy trên project cô lập `mekong-verify`, volume mới `mekong-verify_postgres_data` / `mekong-verify_minio_data`; `mekong-database-init` và `mekong-minio-init` đều exit 0; gateway/identity/parts/workshop healthy.
- **Identity migration/seed:** migration `028_identity_warranty_specialist_role.sql` được áp dụng trên DB mới. `roles` có `ROLE_WARRANTY_SPECIALIST` (role_id 12), `ROLE_SYSTEM_ADMIN` (1), `ROLE_SERVICE_ADVISOR` (5); tài khoản `warranty` có role `ROLE_WARRANTY_SPECIALIST`; `permissions` có `WARRANTY_CLAIM_MANAGE`, `RECALL_CAMPAIGN_MANAGE` và được gán cho cả `ROLE_SYSTEM_ADMIN` lẫn `ROLE_WARRANTY_SPECIALIST`.
- **Luồng đăng nhập/claims qua Gateway** (`POST http://localhost:8080/api/v1/auth/internal/login` → `GET /api/v1/auth/me`, tài khoản mẫu theo `docs/auth/tai_khoan_mk_cho_tung_role.md`):

| Tài khoản | role trong `/auth/me` | defaultRoute | permissions trong `/auth/me` |
|---|---|---|---|
| `admin.system` | `SYSTEM_ADMIN` | `/admin/system` | `AI_REPORT_READ`, `AUDIT_READ`, `IDENTITY_MANAGE`, `RECALL_CAMPAIGN_MANAGE`, `WARRANTY_CLAIM_MANAGE` |
| `warranty` | `WARRANTY_SPECIALIST` | `/staff/service/warranty` | `PARTS_ISSUE`, `RECALL_CAMPAIGN_MANAGE`, `SERVICE_INTAKE`, `WARRANTY_CLAIM_MANAGE` |
| `service.advisor` | `SERVICE_ADVISOR` | `/staff/service/reception` | `CUSTOMER_APPROVE_SERVICE`, `PARTS_ISSUE`, `SERVICE_INTAKE`, `SERVICE_QUOTE_APPROVE` |
| `foreman.qc` | `FOREMAN_QC` | `/staff/service/kanban` | `JOB_CARD_DISPATCH`, `QC_INSPECT` |
| `gm.director` | `GENERAL_MANAGER` | `/admin/executive` | `AI_REPORT_READ`, `AUDIT_READ`, `INVOICE_CLEAR`, `SALES_LEAD_MANAGE`, `VEHICLE_INVENTORY_MANAGE` |
| `tech.staff01` | `TECHNICIAN` | `/staff/service/tasks` | `JOB_TASK_UPDATE` |
| `sales.manager` | `SALES_MANAGER` | `/admin/sales-manager` | `AI_REPORT_READ`, `SALES_DISCOUNT_APPROVE`, `SALES_LEAD_MANAGE`, `VIN_HOLD_OVERRIDE` |

- `kh.nguyenvanan` gọi `/auth/internal/login` trả 403 `FORBIDDEN` đúng thiết kế (tài khoản CUSTOMER không thuộc cổng nội bộ).
- JWT trả về có `roles` không tiền tố `ROLE_` (ví dụ `WARRANTY_SPECIALIST`), `aud` gồm `mekong-workshop`/`mekong-3s`/`mekong-sales`, `iss` là `http://identity-service:8081`. Gateway và workshop chấp nhận Bearer token này; gọi thiếu token vào `/api/v1/services/warranty-claims` qua Gateway hoặc trực tiếp workshop đều trả 401.
- **Gateway route** (`backend/api-gateway/src/main/resources/application.yml`): `/api/v1/auth/**`, `/.well-known/jwks.json`, `/api/v1/identity/**` → identity-service; `/api/v1/services/**`, `/api/v1/workshop/**`, `/api/v1/job-cards/**` → workshop-service; websocket `/ws-workshop/**`, `/ws/service-progress/**` → workshop. Runtime đã xác nhận forward đúng sang workshop (200 với token hợp lệ, 403/401 đúng trường hợp).
- **CORS:** preflight `OPTIONS http://localhost:8084/api/v1/services/warranty-claims` (và `/warranty-claims/10002/status`) với `Origin: http://localhost:5174` trả 200, `Access-Control-Allow-Origin: http://localhost:5174`, methods `GET,POST,PUT,PATCH,DELETE,OPTIONS`, headers `authorization,content-type`, `Access-Control-Allow-Credentials: true`, expose `X-Total-Count/X-Page/X-Page-Size/X-Total-Pages`. Gateway cấu hình CORS cho 5173/5174/5175.

## 2. Việc cần BE xử lý / xác nhận

### FE→API-01 — P0 (phối hợp Identity + Workshop): role `GENERAL_MANAGER` không được workshop nhận

- **Hiện trạng:** Identity phát role `GENERAL_MANAGER` cho `gm.director` (và có thể mọi tài khoản General Manager). Trong khi `backend/workshop-service/src/main/java/com/mekong/workshop/config/SecurityConfig.java` (JWT converter, khoảng dòng 308–310) chỉ chấp nhận tập `USER, CUSTOMER, SERVICE_ADVISOR, FOREMAN_QC, TECHNICIAN, ADMIN, SYSTEM_ADMIN, WARRANTY_SPECIALIST, MANAGER, GM, SERVICE_MANAGER`; **không có `GENERAL_MANAGER`**. Gateway/Identity không đổi claim khi forward.
- **Runtime xác nhận:** `gm.director` gọi `GET /api/v1/services/recalls/campaigns` (route SecurityConfig dự kiến mở cho `MANAGER`/`GM`) và `GET /api/v1/services/warranty-claims` đều nhận **403 `FORBIDDEN`**; trong khi `warranty`, `admin.system`, `service.advisor`, `foreman.qc` nhận 200 với recalls và các role được phép nhận 200 với warranty claims.
- **Hệ quả:** các route workshop dự kiến cho quản lý/GM (`/api/v1/services/vehicles/{vin}`, `warranty-policy`, `recalls/campaigns`, `job-cards/**`, `technicians`, ...) đều không truy cập được bằng tài khoản GM thật dù SecurityConfig khai báo `GM`/`MANAGER`.
- **Đề nghị:** chốt một trong hai hướng và bổ sung test hợp đồng giữa 2 service:
  1. Workshop JWT converter map `GENERAL_MANAGER` (và giữ tương thích `GM`/`MANAGER`) sang authority tương ứng; hoặc
  2. Identity đổi claim sang `GM`/`MANAGER` theo hợp đồng chung, cập nhật FE/admin-portal nếu đổi tên role.
- Đồng thời xác nhận phạm vi quyền GM trên các API workshop (chỉ đọc hay cả dispatch/handover) để hai bên khớp `SecurityConfig`.

### FE→API-02 — P2 (chờ chốt hợp đồng route cổng khách)

- Gateway hiện **chưa có route `/api/v1/customer/**`**; chỉ route `/api/v1/services/**`, `/api/v1/workshop/**`, `/api/v1/job-cards/**` sang workshop.
- Customer portal/staff portal hiện gọi qua proxy `/api/workshop` (dev) hoặc `/api/v1/services/**`; trong workshop-service cũng chưa thấy đủ các endpoint `/api/v1/customer/job-cards/**` như ghi chú workshop `BE-WS-41`.
- Nếu phía workshop chốt bổ sung prefix `/api/v1/customer/**` thật, cần thêm route ở Gateway + kiểm tra CORS/security cho prefix đó; nếu giữ `/api/v1/services/**` là chuẩn thì ghi rõ trong tài liệu hợp đồng để FE không đổi base URL.

### FE→API-03 — Đã khớp (không cần sửa): migration role/perms Warranty Specialist

- Migration 028 + seed Identity chạy sạch trên DB mới; tài khoản `warranty` đăng nhập 200 và `/auth/me` trả đúng role/defaultRoute/permissions như FE mong đợi; `admin.system` cũng có `WARRANTY_CLAIM_MANAGE`/`RECALL_CAMPAIGN_MANAGE`.
- Lưu ý phía BE workshop (không phải Identity): các endpoint admin master data/controller workshop vẫn chưa mở cho `SYSTEM_ADMIN` và một số method chỉ cho `ADMIN` — xem `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md` mục 13/14 và tài liệu kiểm chứng.

### FE→API-04 — Ghi chú vận hành (không phải lỗi)

- Token nội bộ dùng `roles` không tiền tố; workshop chuẩn hóa bỏ `ROLE_` nếu có, nên FE/staff-portal dùng role trần (`WARRANTY_SPECIALIST`, `SYSTEM_ADMIN`, ...) là khớp. FE cũng chuẩn hóa `ROLE_` ở `TasksPage`/`DashboardPage` để phòng dữ liệu cũ.
- Dev proxy Vite của staff portal (`/api/staff-workshop`) gắn Basic Auth `advisor:password` và bỏ header `Origin` (chỉ dùng local; credential nằm ở cấu hình Node). Runtime: `GET http://localhost:5174/api/staff-workshop/warranty-claims` trả 200 JSON claims. Đây không phải luồng production; production đi Bearer qua Gateway.
- Không thấy lỗi Gateway/Identity chặn các API warranty recall/claim của FE trong đợt kiểm này. Các lỗi 500 ở `/api/v1/services/admin/**` nằm ở workshop-service (xem tài liệu workshop).

## 3. Bằng chứng

- Log build/up/tokens/response: `%TEMP%\mekong-workshop-verify\` (trên máy kiểm tra), gồm `build.log`, `up2.log`, `tokens\*.me.json`, `login-*.out`, `resp-*.json`.
- DB kiểm chứng: PostgreSQL trong project `mekong-verify` (`mekong_identity`, `mekong_workshop`), không đụng volume `docker_postgres_data`/`docker_minio_data` của môi trường cũ.
