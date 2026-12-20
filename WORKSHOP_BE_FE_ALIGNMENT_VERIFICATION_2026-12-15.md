# Kiểm chứng mới BE dịch vụ ↔ FE dịch vụ (Workshop Service / SV04) — 15/12/2026

- Ngày kiểm tra: 15/12/2026 (giờ Việt Nam)
- Nhánh làm việc: `feature/sv07-staff-portal`, HEAD `728821fa65336b796d6b3118bae6a9d15e8f2c1e` (`chuyển role`)
- Phạm vi thay đổi của đợt: chỉ `frontend/` (`apps/staff-portal`, `packages/api-client`, `.env.example`) và tài liệu; **không sửa backend/schema/migration/cấu hình BE**; chưa commit/push.
- Tài liệu liên quan:
  - `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md` — ghi chú backlog/điểm cần BE workshop xử lý (đã cập nhật mục 14 đính chính theo lần chạy này).
  - `API_GATEWAY_BE_NOTES_FE_SYNC_2026-12-15.md` — tách riêng phần API Gateway/Identity (SV01), đã tạo lại và cập nhật bằng chứng runtime.
- Đây là kiểm chứng **chạy dự án mới** (build image từ source hiện tại + DB/volume mới cô lập), không phải chạy lại JAR/DB cũ.

## 1. Kết luận nhanh

1. **File ghi chú BE workshop cũ (`WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md`) đã cũ một phần về bằng chứng runtime**, nhưng phần lớn backlog/khoảng trống BE vẫn còn giá trị vì backend chưa đổi từ `728821f`:
   - Mục kiểm thử FE ghi "29 file / 219 test PASS" và build PASS là mốc lịch sử trước đây; tại HEAD hiện tại có **44 file / 292 test**, chạy mới **291 pass / 1 fail** (test module parts không liên quan bảo hành, chạy riêng 11/11 pass), build staff-portal bị lỗi môi trường Windows `esbuild ... Access is denied`.
   - `FE→BE-38` dự đoán `SYSTEM_ADMIN` nhận **403**; runtime thực tế là **500** (do `GlobalExceptionHandler` bắt `AuthorizationDeniedException` của method-level `@PreAuthorize`).
   - `FE→BE-39` chưa phản ánh kết quả runtime cụ thể (advisor được `OPEN` nhưng 403 khi duyệt/từ chối; `admin.system` PATCH claim bị 500; `gm.director` 403 do `GENERAL_MANAGER` không được workshop nhận).
   - Seed mới có sẵn claim `10003` ở trạng thái legacy `PAID` — API không nhận trạng thái này (`400 WARRANTY_CLAIM_STATUS_INVALID`).
2. **BE dịch vụ và FE dịch vụ đã khớp hợp đồng cốt lõi** cho luồng Warranty Claim/Recall mới sửa (tên trường, tập trạng thái, chuyển trạng thái, bắt buộc `reason` khi từ chối, query param, endpoint, CORS, proxy dev), và API Gateway/Identity forward đúng token/route.
3. **Chưa thể coi là "thỏa hoàn toàn"** vì còn lỗi phía BE workshop chặn vận hành thật:
   - `SYSTEM_ADMIN` bị loại khỏi `AdminMasterDataController` và `WarrantyClaimController.updateStatus`; nhiều method admin chỉ `hasRole('ADMIN')` nên `warranty` cũng bị chặn.
   - Method-level `@PreAuthorize` từ chối quyền đang trả **500** (`code: null`) thay vì 403 do `GlobalExceptionHandler.handleUnexpected(Exception)` bắt `AuthorizationDeniedException`.
   - Role `GENERAL_MANAGER` của Identity không được workshop JWT converter nhận (`chỉ MANAGER/GM`), nên `gm.director` bị 403 trên các API workshop.
   - Seed claim `10003` mang trạng thái `PAID` ngoài tập trạng thái hợp lệ.
   - Một số endpoint admin/catalog và các khoảng trống nghiệp vụ trong ghi chú workshop cũ (QC/handover/Finance...) vẫn mở vì BE không được sửa trong đợt này.
4. **Phía FE** đạt type-check; test liên quan warranty/api-client đạt trong bộ test (1 fail thuộc parts test khi chạy cả bộ); Vite dev server hiện có trên 5174 phục vụ working tree hiện tại và proxy lấy claims thật từ workshop trả 200. Build production bị chặn bởi lỗi esbuild Windows ngoài source.

## 2. Trạng thái mã nguồn

- Backend: `git diff --name-only -- backend` → rỗng; `workshop-service`, `identity-service`, `api-gateway`, `parts-service` build từ source tại HEAD `728821f`.
- Working tree FE/tài liệu (chưa commit/push):
  - `frontend/packages/api-client/src/staff-workshop.ts` (+ metadata `statusReason/statusUpdatedBy/statusUpdatedAt` trên `StaffWarrantyClaim`; `updateStaffWarrantyClaimStatus(claimId, status, reason?)` gửi `reason` đã trim dạng query param).
  - `frontend/packages/api-client/src/staff-workshop.test.ts` (+1 test cho status/reason).
  - `frontend/apps/staff-portal/src/shared/lib/warranty-status.ts` (mới; mapping 8 trạng thái backend chấp nhận).
  - `frontend/apps/staff-portal/src/pages/service/WarrantyPage.tsx` (dùng chung client, `Promise.allSettled`, action theo trạng thái, prompt lý do khi từ chối, hiển thị metadata/lý do, link sang trang quản lý theo quyền).
  - `frontend/apps/staff-portal/src/pages/service/WarrantyClaimsPage.tsx` (bỏ `UNDER_REVIEW`/`PAID`, luồng `SUBMITTED → OPEN → PENDING_APPROVAL → APPROVED/REJECTED`, bắt buộc nhập lý do khi từ chối, hiển thị lý do/người/thời điểm, khóa thao tác trạng thái cuối).
  - `frontend/apps/staff-portal/src/app/nav.ts` (bỏ nhóm trùng `warranty-records`, gom lối vào `/staff/service/warranty`).
  - `frontend/apps/staff-portal/src/pages/service/TasksPage.tsx`, `DashboardPage.tsx` (chuẩn hóa tiền tố `ROLE_`).
  - `frontend/.env.example` (+ `VITE_CUSTOMER_PORTAL_URL`, `VITE_STAFF_PORTAL_URL`, `VITE_ADMIN_PORTAL_URL`).
  - Tài liệu: `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md` (cập nhật), `API_GATEWAY_BE_NOTES_FE_SYNC_2026-12-15.md` (tạo lại), file này.

## 3. Dựng mới & chạy dự án

### 3.1 Build image từ source hiện tại

```powershell
docker compose -p mekong-verify -f devops/docker/docker-compose.yml `
  build workshop-service identity-service api-gateway parts-service
```

- Kết quả: exit 0, thời gian 576s; Maven `BUILD SUCCESS` cho common-library + workshop-service (log `%TEMP%\mekong-workshop-verify\build.log`).
- Image mới tạo:
  - `mekong-verify-workshop-service:latest` — 2026-12-15 21:53:27 +0700
  - `mekong-verify-identity-service:latest` — 21:52:44
  - `mekong-verify-api-gateway:latest` — 21:52:26
  - `mekong-verify-parts-service:latest` — 21:51:57

### 3.2 Khởi chạy cô lập

- Project Compose: `mekong-verify`; volume mới `mekong-verify_postgres_data`, `mekong-verify_minio_data`; network mới `mekong-verify_mekong-net`.
- Do `docker-compose.yml` dùng `container_name` cố định (`mekong-postgres-17`, `mekong-workshop-service`, ...), đã phải gỡ các container cũ (kể cả đang dừng) để giải phóng tên. **Không xóa volume cũ** `docker_postgres_data`, `docker_minio_data` (và các volume khác); dữ liệu cũ còn nguyên trong volume, chỉ container cũ không còn.
- Lệnh chạy:

```powershell
docker compose -p mekong-verify -f devops/docker/docker-compose.yml up -d `
  postgres database-init redis mockoon-oem minio minio-init `
  identity-service parts-service workshop-service api-gateway
```

- Kết quả: exit 0, 85s (log `up2.log`; lần `up.log` đầu lỗi trùng tên container trước khi gỡ container cũ).

### 3.3 Trạng thái stack kiểm chứng

| Container | Image | Trạng thái | Cổng |
|---|---|---|---|
| `mekong-api-gateway` | `mekong-verify-api-gateway` | Up (healthy) | 8080 |
| `mekong-identity-service` | `mekong-verify-identity-service` | Up (healthy) | 8081 |
| `mekong-workshop-service` | `mekong-verify-workshop-service` | Up (healthy) | 8084 |
| `mekong-parts-service` | `mekong-verify-parts-service` | Up (healthy) | 8085 |
| `mekong-postgres-17` | `postgres:17-alpine` | Up (healthy) | 5432 |
| `mekong-redis` | `redis:7-alpine` | Up (healthy) | 6379 |
| `mekong-mockoon-oem` | `mockoon/cli` | Up (healthy) | 3001 |
| `mekong-minio` | `minio` | Up (healthy) | 9000–9001 |
| `mekong-database-init` | `postgres:17-alpine` | Exited (0) | — |
| `mekong-minio-init` | `minio` | Exited (0) | — |

- Health: `GET http://localhost:8080/health` → 200; `http://localhost:8081/api/v1/auth/health` → 200; `http://localhost:8085/api/v1/parts/health` → 200; `http://localhost:8084/` → 401 (yêu cầu auth, đúng).
- Stack kiểm chứng **đang được để chạy** (chiếm container name `mekong-*`); nếu cần dừng: `docker compose -p mekong-verify -f devops/docker/docker-compose.yml down` (không dùng `-v` để giữ volume kiểm chứng; không đụng volume cũ).

## 4. Kiểm chứng DB & Identity

- Identity DB `mekong_identity` trên DB mới:
  - `roles`: 1 `ROLE_SYSTEM_ADMIN`, 5 `ROLE_SERVICE_ADVISOR`, 12 `ROLE_WARRANTY_SPECIALIST` (và đủ 12 role khác theo seed/migration 028).
  - `users/roles`: `admin.system` → `ROLE_SYSTEM_ADMIN`; `warranty` → `ROLE_WARRANTY_SPECIALIST`; `gm.director` → `ROLE_GENERAL_MANAGER`; `service.advisor` → `ROLE_SERVICE_ADVISOR`; `foreman.qc` → `ROLE_FOREMAN_QC`.
  - `permissions`: có `WARRANTY_CLAIM_MANAGE`, `RECALL_CAMPAIGN_MANAGE`.
- Workshop DB `mekong_workshop` (seed/migration mới, gồm 032–035):
  - `job_cards=3000`, `recall_campaigns=1`, `recall_campaign_vins=2`, `receptions=0`, `service_appointments=3`, `service_bays=25`, `warranty_claims=3`, `warranty_policies=0`, `workshop_personnel=4`.
  - 3 warranty claim seed: `10001` (VIN `RL4BZ3CDX00000001`, `SUBMITTED`), `10002` (`RL4BZ3CDX00000002`, `APPROVED`), `10003` (`RL4BZ3CDX00000003`, **`PAID`** — trạng thái legacy ngoài tập hợp lệ hiện tại).
- Đăng nhập qua Gateway `POST http://localhost:8080/api/v1/auth/internal/login` (tài khoản mẫu/mật khẩu seed theo `docs/auth/tai_khoan_mk_cho_tung_role.md`) và `GET /api/v1/auth/me`: kết quả như bảng tài khoản ở `API_GATEWAY_BE_NOTES_FE_SYNC_2026-12-15.md` mục 1. Token `warranty` có `roles:["WARRANTY_SPECIALIST"]`, `aud` gồm `mekong-workshop`, `permissions` gồm `WARRANTY_CLAIM_MANAGE`/`RECALL_CAMPAIGN_MANAGE`.
- Lưu ý: đây là DB cô lập `mekong-verify`; các thao tác PATCH thử nghiệm bên dưới chỉ thay đổi claim trên volume kiểm chứng, không tác động DB gốc.

## 5. Ma trận API runtime workshop (qua Gateway `http://localhost:8080`)

### 5.1 Warranty Claims

| Endpoint | Role | Kết quả |
|---|---|---|
| `GET /api/v1/services/warranty-claims` | `warranty` | 200, array 3 |
| | `admin.system` | 200, array 3 |
| | `service.advisor` | 200, array 3 |
| | `foreman.qc` | 200, array 3 |
| | `tech.staff01` | 403 `FORBIDDEN` |
| | `gm.director` | 403 `FORBIDDEN` (role `GENERAL_MANAGER` không được workshop converter nhận) |
| `GET .../warranty-claims?vin=RL4BZ3CDX00000001` | `warranty` | 200, array 1 |
| `PATCH .../warranty-claims/10002/status?status=OPEN` | `admin.system` | **500**, `code:null`, message chung ("Hệ thống đang gặp sự cố...") |
| | `gm.director` | 403 |

### 5.2 Admin master data (`/api/v1/services/admin/**`)

| Endpoint | `admin.system` | `warranty` | `service.advisor` |
|---|---|---|---|
| `GET /admin/warranty-policies` | **500** | 200, array 0 | 403 |
| `GET /admin/recall-campaigns` | **500** | 200, array 1 | 403 |
| `GET /admin/service-bays` | **500** | **500** | 403 |
| `GET /admin/maintenance-packages` | **500** | **500** | 403 |
| `GET /admin/technicians` | **500** | **500** | 403 |

Nguyên nhân (đối chiếu code + log workshop):
- `AdminMasterDataController` class-level `@PreAuthorize("hasAnyRole('ADMIN','WARRANTY_SPECIALIST')")` không có `SYSTEM_ADMIN`; nhiều method `@PreAuthorize("hasRole('ADMIN')")` không cho `WARRANTY_SPECIALIST`.
- Khi method-level `@PreAuthorize` từ chối, Spring ném `AuthorizationDeniedException`; `GlobalExceptionHandler` chỉ có `@ExceptionHandler(Exception.class)` bắt và trả **500** (`code:null`) — xem log `Unhandled workshop API exception ... AuthorizationDeniedException: Access Denied`. Filter-level (như advisor gọi admin) lại đi qua `workshopAccessDeniedHandler` nên trả 403 `FORBIDDEN` bình thường.
- `warranty-policies`/`recall-campaigns` dùng `hasAnyRole('ADMIN','WARRANTY_SPECIALIST')` nên `warranty` được 200; các endpoint còn lại `hasRole('ADMIN')` nên `warranty` bị 500.

### 5.3 Recall, vehicle, danh mục khác

- `GET /api/v1/services/recalls/campaigns`: `warranty`, `admin.system`, `service.advisor`, `foreman.qc` → 200 array 1; `gm.director` → 403.
- `GET /api/v1/services/recalls/campaigns/{id}/affected-vehicles`: `warranty` → 200 array 2.
- `GET /api/v1/services/recalls/check/RL4BZ3CDX00000001`: `warranty`, `service.advisor` → 200, keys `vin,recallFound,campaigns`.
- `GET /api/v1/services/vehicles/RL4BZ3CDX00000001`: `service.advisor` → 200 (keys `vin,brand,model,variant,licensePlate,productionYear,...`).
- `GET /api/v1/services/vehicles/RL4BZ3CDX00000001/service-history`: `service.advisor` → 200 array 60.
- `GET /api/v1/services/vehicles/RL4BZ3CDX00000001/warranty-policy`: `warranty` → 200.
- `GET /api/v1/services/dashboard/summary`: `service.advisor` → 200 (keys `totalJobCards,jobCardsByStatus,baysByStatus,totalRevenue,averageCsat,csatCount`).
- `GET /api/v1/services/appointments`: `service.advisor` → 200 array 3.
- `GET /api/v1/services/service-bays`: `service.advisor` → 200 array 25.
- `GET /api/v1/services/technicians`: `service.advisor` → 200 array 2.
- `GET /api/v1/services/maintenance-packages`: `service.advisor` → 200 array 4.
- `GET /api/v1/services/service-operations`: `service.advisor` → 200 array 7.
- `GET /api/v1/services/inspection-packages`: `service.advisor` → 200 array 3.
- `GET /api/v1/services/inspection-groups`: `service.advisor` → 200 array 9.
- `GET /api/v1/services/job-cards?page=0&size=2`: `service.advisor` → 200 array 2; `warranty` → 200 array 0.
- `GET /api/v1/services/job-cards/technician-tasks?page=0&size=2`: `service.advisor` → 200 array 2.
- `GET /api/v1/services/quotations`: `service.advisor` → 200 array 2999 (chưa có phân trang server; FE phải phân trang client).
- `GET /api/v1/services/receptions?page=1&size=2`: `service.advisor` → 200 `{data,totalElements,meta}`.
- `GET /api/v1/services/customers`: `service.advisor` → 400 `CUSTOMER_SEARCH_REQUIRED` (bắt buộc tham số tìm kiếm).

### 5.4 Xác thực, CORS, proxy

- Gọi trực tiếp `http://localhost:8084/api/v1/services/warranty-claims` với Bearer token hợp lệ → 200; không token (trực tiếp và qua Gateway) → 401.
- CORS preflight `OPTIONS http://localhost:8084/api/v1/services/warranty-claims` (và `/warranty-claims/10002/status`) với `Origin: http://localhost:5174` → 200, `Access-Control-Allow-Origin: http://localhost:5174`, `Access-Control-Allow-Methods: GET,POST,PUT,PATCH,DELETE,OPTIONS`, `Access-Control-Allow-Headers: authorization,content-type`, `Access-Control-Allow-Credentials: true`, expose `X-Total-Count, X-Page, X-Page-Size, X-Total-Pages`.
- FE dev server hiện có (khởi động từ trước, không bị kill): staff `http://localhost:5174` 200, customer `5173` 200, admin `5175` 200.
- Proxy dev staff: `GET http://localhost:5174/api/staff-workshop/warranty-claims` → 200, trả JSON claims thật từ workshop (có claim 10002 `APPROVED`, 10003 `PAID`; evidence lưu `proxy-claims.json`). Proxy gắn Basic Auth `advisor:password` phía Node và bỏ header `Origin` (chỉ dùng local).

## 6. Kiểm chứng luồng cập nhật trạng thái Warranty Claim

Thực hiện tuần tự trên DB kiểm chứng (claim `10001` bắt đầu `SUBMITTED`):

| Thao tác | Role | HTTP | Chi tiết |
|---|---|---|---|
| `PATCH /warranty-claims/10001/status?status=OPEN` | `service.advisor` | 200 | claim chuyển `OPEN` |
| `PATCH .../10001/status?status=APPROVED` | `service.advisor` | 403 | `WARRANTY_CLAIM_DECISION_FORBIDDEN` |
| `PATCH .../10001/status?status=REJECTED&reason=...` | `service.advisor` | 403 | `WARRANTY_CLAIM_DECISION_FORBIDDEN` |
| `PATCH .../10001/status?status=REJECTED` (không reason) | `warranty` | 400 | `WARRANTY_CLAIM_REJECTION_REASON_REQUIRED` |
| `PATCH .../10001/status?status=REJECTED&reason=Thieu%20ho%20so%20chung%20minh` | `warranty` | 200 | DB: `REJECTED`, `status_reason='Thieu ho so chung minh'`, `status_updated_by='warranty'`, `status_updated_at` được set |
| `PATCH .../10001/status?status=OPEN` (sau `REJECTED`) | `warranty` | 409 | `WARRANTY_CLAIM_INVALID_TRANSITION` |
| `PATCH .../10001/status?status=UNDER_REVIEW` | `warranty` | 400 | `WARRANTY_CLAIM_STATUS_INVALID` |
| `PATCH .../10001/status?status=PAID` | `warranty` | 400 | `WARRANTY_CLAIM_STATUS_INVALID` |
| `PATCH .../10002/status?status=OPEN` | `admin.system` | **500** | method-level `@PreAuthorize` không gồm `SYSTEM_ADMIN` → `AuthorizationDeniedException` → `GlobalExceptionHandler` trả 500 `code:null` |
| `PATCH .../10002/status?status=OPEN` | `gm.director` | 403 | `GENERAL_MANAGER` không được converter nhận |
| `PATCH .../10003/status?status=OPEN` | `warranty` | 400 | `WARRANTY_CLAIM_STATUS_INVALID` (trạng thái hiện tại `PAID` không có trong `normalizeStatus`) |

- `validTransition` hiện tại khớp với FE đã sửa cho các trạng thái hợp lệ: `SUBMITTED → OPEN`, `SUBMITTED/OPEN → PENDING_APPROVAL`, `SUBMITTED/OPEN/PENDING_APPROVAL → APPROVED/REJECTED`, các trạng thái cuối không có bước tiếp theo.
- Claim `10001` sau kiểm chứng ở `REJECTED`; `10002` vẫn `APPROVED`; `10003` vẫn `PAID`.

## 7. Đối chiếu FE dịch vụ với BE

### 7.1 Hợp đồng dữ liệu/API đã khớp

- **Trạng thái:** `frontend/apps/staff-portal/src/shared/lib/warranty-status.ts` map đúng 8 trạng thái backend chấp nhận (`SUBMITTED, OPEN, PENDING_APPROVAL, APPROVED, REJECTED, COMPLETED, CLOSED, CANCELLED`), có fallback raw; `WarrantyClaimsPage` đã bỏ `UNDER_REVIEW`/`PAID`, flow/action bám đúng `validTransition`.
- **Từ chối bắt buộc lý do:** cả `WarrantyPage` và `WarrantyClaimsPage` prompt bắt buộc nhập lý do, gửi `reason` qua query param; client `updateStaffWarrantyClaimStatus` trim và chỉ gửi khi có; đúng với BE (`WARRANTY_CLAIM_REJECTION_REASON_REQUIRED`, lưu `status_reason/status_updated_by/status_updated_at`).
- **Metadata mới:** `StaffWarrantyClaim` bổ sung `statusReason/statusUpdatedBy/statusUpdatedAt`; UI hiển thị lý do/người/thời điểm — khớp DTO `WarrantyClaimResponseDTO` runtime trả về.
- **Endpoint client dùng trong trang bảo hành/triệu hồi:** `/warranty-claims` (GET/POST), `/warranty-claims/{id}/status` (PATCH), `/recalls/campaigns` (GET), `/recalls/campaigns/{id}/affected-vehicles` (GET), `/recalls/campaigns/{id}/invite` (POST), `/recalls/check/{vin}` (GET), `/vehicles/{vin}` (GET) — khớp controller workshop và đã gọi được runtime 200 qua proxy/gateway với role phù hợp (trừ các case 403/500 nêu trên do BE).
- **Phân trang đầu vào:** `WarrantyClaimsPage` lọc/phân trang client trên `listStaffWarrantyClaims()` (BE trả toàn bộ array) — phù hợp; các trang khác (`Quotations`...) cũng lọc/phân trang client do BE chưa có phân trang server.
- **Quyền FE:** FE ghép permission từ session Identity với `permissionsForRoles(roles)` (`frontend/packages/auth/src/session.tsx`), nên role `WARRANTY_SPECIALIST` có `WARRANTY_VIEW`/`RECALL_VIEW` dù JWT backend chỉ có `WARRANTY_CLAIM_MANAGE`/`RECALL_CAMPAIGN_MANAGE`; route `/staff/service/warranty-claims` và link quản lý hiển thị đúng cho role này. Không có lỗi runtime do tên permission.

### 7.2 Kiểm thử/build FE mới

| Hạng mục | Lệnh | Kết quả | Log |
|---|---|---|---|
| Type-check | `npm run type-check` (`frontend/`) | **PASS**, 68s | `%TEMP%\mekong-workshop-verify\fe-type-check.log` |
| Full test (lần 1 & 2) | `npm run test -- --run` | **44 test files: 43 pass / 1 fail; 292 tests: 291 pass / 1 fail** (cả 2 lần) | `fe-test.log`, `fe-test-run2.log` |
| Test file fail chạy riêng | `npx vitest run apps/staff-portal/src/features/parts/__tests__/qa-fixes.test.tsx` | **11/11 PASS** (7.5s) | kết quả terminal |
| Build staff-portal | `npm run build --workspace=apps/staff-portal` | **FAIL** ở `vite:esbuild-transpile` — `remove ...\esbuild-xxxx: Access is denied` (cả khi đặt TEMP/TMP riêng) | `fe-build-staff.log`, `fe-build-staff2.log` |
| Dev proxy staff | `GET http://localhost:5174/api/staff-workshop/warranty-claims` | **200**, JSON claims thật | `proxy-claims.json` |

- Test fail duy nhất: `apps/staff-portal/src/features/parts/__tests__/qa-fixes.test.tsx` > `Parts QA PR #73 Bug Fixes` > `3. Read-only RBAC for GENERAL_MANAGER (PARTS_VIEW only)` > `hides PartSubstitutesTab create/edit/delete controls for GENERAL_MANAGER`, tại `waitFor(() => screen.getByText('PT-ALT-001'))` (dòng 484). Module parts không bị thay đổi trong đợt này; test chạy riêng pass 11/11 nên đây là lỗi phụ thuộc thứ tự/môi trường khi chạy cả bộ (chưa root-cause, chưa sửa).
- Build fail là lỗi Windows/esbuild khi xóa file tạm (`Access is denied`), phần `tsc --noEmit` trước đó đạt; không phải lỗi biên dịch source.
- Các Vite dev server hiện có (staff 5174, customer 5173, admin 5175) phục vụ đúng working tree nhờ HMR; HTTP 200.

### 7.3 Điểm FE còn hở (không chặn hợp đồng API)

- `WarrantyPage` hiển thị nút "Duyệt claim"/"Từ chối" cho mọi role xem được claim có trạng thái actionable; `WarrantyClaimsPage` cũng hiển thị nút duyệt/từ chối theo trạng thái, không ẩn theo role `WARRANTY_SPECIALIST/SERVICE_MANAGER/ADMIN`. Hiện dựa vào BE trả 403 `WARRANTY_CLAIM_DECISION_FORBIDDEN` (đúng runtime với `service.advisor`). Nếu muốn ẩn nút đúng role/permission, cần BE thống nhất trả permission hoặc FE map theo role/permission rõ ràng.
- Route `/staff/service/warranty` cho `SYSTEM_ADMIN` (RequireRole có `SYSTEM_ADMIN`), nhưng link "Quản lý hồ sơ"/"Quản lý chiến dịch" trong `WarrantyPage` bọc `<Can permission="WARRANTY_VIEW"/RECALL_VIEW>` và map FE của `SYSTEM_ADMIN` chỉ có `USER_MANAGE/REPORT_VIEW`, nên `admin.system` không thấy link dù BE cho phép đọc/ghi. Có thể bổ sung permission cho `SYSTEM_ADMIN` trong FE map hoặc chuyển gating theo role nếu muốn admin dùng staff portal.
- Test full-suite fail ở parts và build esbuild Windows cần xử lý riêng ở môi trường/CI (không thuộc phạm vi warranty đợt này).

## 8. Đánh giá `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md` có cũ không?

**Kết luận: cũ một phần về số liệu/bằng chứng runtime, không cũ về danh sách khoảng trống BE.** Chi tiết:

| Nội dung ghi chú cũ | Thực tế lần chạy mới 15/12 | Đánh giá / xử lý |
|---|---|---|
| Ngày 15/12/2026, nhánh `feature/sv07-staff-portal`, chỉ sửa FE + tài liệu | Vẫn đúng HEAD `728821f`; backend không đổi | Còn hiệu lực |
| "29 file / 219 test PASS", "build PASS" | Hiện 44 file / 292 test (291 pass, 1 fail parts test); type-check pass; build staff fail do esbuild temp `Access is denied` | **Cũ** — đã ghi chú ở mục 14 file cũ và tài liệu này |
| `FE→BE-38` dự đoán `SYSTEM_ADMIN` nhận **403** | Runtime thực tế **500** `code:null` do `AuthorizationDeniedException` bị `GlobalExceptionHandler` bắt; `warranty` cũng 500 ở các method `hasRole('ADMIN')`, còn `warranty-policies`/`recall-campaigns` 200 | **Cần đính chính** — đã cập nhật mục 13/14 file cũ |
| `FE→BE-39` quyền cập nhật trạng thái lệch SecurityConfig/controller/service | Runtime xác nhận: `service.advisor` OPEN 200, duyệt/từ chối 403 `WARRANTY_CLAIM_DECISION_FORBIDDEN`; `admin.system` PATCH 500; `gm.director` 403; `warranty` từ chối thiếu lý do 400, có lý do 200, reopen 409, `UNDER_REVIEW/PAID` 400 | **Bổ sung chi tiết runtime** |
| Chưa nêu seed claim `10003` legacy `PAID` | Fresh seed có `10003 PAID`; PATCH trả 400 `WARRANTY_CLAIM_STATUS_INVALID` | **Bổ sung mới** |
| Chưa nêu lỗi role `GENERAL_MANAGER` | `gm.director` bị 403 trên recalls/warranty claims do workshop converter không nhận `GENERAL_MANAGER` | **Bổ sung mới** (chi tiết ở API Gateway notes) |
| Các mục `BE-WS-*`, `FE→BE-01..37`, `40`, `41` về khoảng trống BE (QC, handover, Finance, schema, pagination...) | BE không đổi từ `728821f`; nhiều mục vẫn là backlog hợp lệ, chưa xử lý trong đợt này | **Còn hiệu lực làm backlog** — không tuyên bố đã xử lý |
| `FE→BE-40` bắt buộc `reason`, `FE→BE-41` tập trạng thái/transition | Runtime khớp đúng mô tả | Còn hiệu lực |

- Đã cập nhật `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md`: thêm trỏ tới tài liệu kiểm chứng này và mục 14 đính chính các điểm trên (không xóa backlog cũ).

## 9. Việc cần xử lý tiếp theo

**P0 — BE workshop (chặn vận hành/quyền):**
1. `GlobalExceptionHandler`: thêm handler cho `AuthorizationDeniedException`/`AccessDeniedException` (và `AuthenticationException` nếu cần) trả 403 `FORBIDDEN` thay vì rơi vào `handleUnexpected(Exception)` → 500. Bổ sung test controller cho method-level `@PreAuthorize`.
2. `AdminMasterDataController`: thêm `SYSTEM_ADMIN` vào class/method `@PreAuthorize`; rà soát các method `hasRole('ADMIN')` để quyết định có mở cho `WARRANTY_SPECIALIST`/quản lý hay không (đang gây 500 cho `warranty` ở service-bays/technicians/maintenance...).
3. `WarrantyClaimController.updateStatus` + `WarrantyClaimService`: thống nhất tập role được cập nhật/duyệt (bổ sung `SYSTEM_ADMIN` ở controller; tránh `findFirst()` chặn oan user đa role; kiểm tra toàn bộ authorities).
4. Role GM: phối hợp Identity/API Gateway xử lý `GENERAL_MANAGER` ↔ `GM/MANAGER` (xem `API_GATEWAY_BE_NOTES_FE_SYNC_2026-12-15.md` FE→API-01).
5. Seed/migration: sửa claim `10003` khỏi `PAID` hoặc bổ sung xử lý legacy hợp lý (hiện PATCH không được, list vẫn hiển thị trạng thái lạ).

**P1 — BE workshop/backlog còn lại:**
- Các mục P0/P1 trong `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md`: QC (`CANCELLED`, `QC_PASSED`, `FAILED`), handover/invoice/Finance, `promisedAt` và marker `[WORKSHOP-FLOW]`, inspection reports, phân trang/filter job cards/quotations/technician tasks. Chưa kiểm chứng hết trong đợt này (backend không đổi).

**P2 — FE/khác:**
- Hiển thị/ẩn nút duyệt-từ chối theo role/permission (hoặc giữ như hiện tại và chấp nhận BE 403).
- Bổ sung permission FE cho `SYSTEM_ADMIN` nếu muốn dùng link quản lý trong staff portal.
- Xử lý test parts fail khi chạy full suite và lỗi build esbuild Windows (thử trên môi trường/CI sạch; chưa sửa code trong đợt này).
- Không commit/push cho tới khi có yêu cầu.

## 10. Bằng chứng lưu ở đâu

- Thư mục tạm kiểm chứng: `%TEMP%\mekong-workshop-verify\`
  - Build/up: `build.log`, `up.log` (lỗi trùng tên ban đầu), `up2.log`.
  - Token/auth: `tokens\<account>.token`, `tokens\<account>.me.json`, `login-*.json/.out`.
  - API responses: `resp-*.json`, `last-body.json`, `last-patch.json`, `proxy-claims.json`.
  - FE: `fe-type-check.log`, `fe-test.log`, `fe-test-run2.log`, `fe-build-staff.log`, `fe-build-staff2.log`.
- DB kiểm chứng: container `mekong-postgres-17` (project `mekong-verify`), database `mekong_identity`, `mekong_workshop`.
- Thay đổi repo: chỉ file FE + 2 ghi chú cập nhật + file tài liệu mới này; chưa commit/push.
