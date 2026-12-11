# Hướng dẫn Docker & Biến môi trường — `sales-service`

Tài liệu này mô tả cách build Docker image, cấu hình biến môi trường, smoke test tối thiểu và các blocker hiện hữu của `backend/sales-service`.

DB Sales của nhóm Docker phải được nâng cấp trong container/volume của Compose, không phải PostgreSQL Windows trên host. Xem [hướng dẫn migration và contact qua Docker](../../Data%20Mekong-Auto/postgresql/upgrades/LEAD_CONTACT_DELIVERY.md). Có helper chạy SQL/backup trong container, không cần cài `psql` trên host; DB existing cần xác minh manifest trước backfill.

---

## 1. Build Docker Image

### 1.1 Đường dẫn và Build Context
`sales-service` là module con trong Maven multi-module reactor (`backend/pom.xml`) và phụ thuộc `common-library`. Do đó, **build context bắt buộc là `backend/`** (không phải `backend/sales-service/`).

- **Dockerfile:** `backend/sales-service/Dockerfile`
- **Thư mục chạy lệnh (từ root repo):**
  ```bash
  docker build -f backend/sales-service/Dockerfile -t mekong-sales-service:local backend/
  ```
  Hoặc chạy từ thư mục `backend/`:
  ```bash
  cd backend
  docker build -f sales-service/Dockerfile -t mekong-sales-service:local .
  ```

### 1.2 Ignore Build Context và Cấu trúc `Dockerfile`
- Khi build với `-f backend/sales-service/Dockerfile`, Docker áp dụng file ignore cùng tên **`backend/sales-service/Dockerfile.dockerignore`** cho build context `backend/` (không phải chỉ riêng `backend/.dockerignore`).
- `backend/sales-service/Dockerfile.dockerignore` loại trừ khỏi build context trước khi gửi sang Docker daemon:
  - Build artifacts & IDE/Git: `**/target/`, `*.class`, `*.jar`, `*.war`, `*.ear`, `.git/`, `.gitignore`, `*.md`, `*.log`, `**/logs/`, `.idea/`, `*.iml`, `.vscode/`, `.DS_Store`, `Thumbs.db`, `**/node_modules/`, `parts-service/server.js`, `parts-service/overrides.json`.
  - File nhạy cảm & file tạm: `.env`, `**/.env`, `.env.*`, `**/.env.*`, `*.pem`, `*.key`, `*.p12`, `*.jks`, `*credentials*`, `*secret*`, `.phase-tmp/`, `**/.phase-tmp/`, `*.hprof`, `*.dump`.
- Runtime image dùng `eclipse-temurin:21-jre-alpine`, chạy bằng user không phải root (`appuser`), khai báo `EXPOSE 8082`.
- **`HEALTHCHECK`** (`--interval=15s --timeout=5s --start-period=35s --retries=5`):
  - Dùng công cụ sẵn có trong base image (`timeout`, `sh`, `printf`, `nc`, `head`, `tr`; không cài thêm `curl`).
  - Gửi `GET /health HTTP/1.1` tới `127.0.0.1:8082` bằng `timeout 3 sh -c ...` và `nc -w 3`: timeout bên trong là `3s`, ngắn hơn ngưỡng `--timeout=5s` của Docker; không theo redirect.
  - **Chỉ chấp nhận đúng mã HTTP `200`** trong status line HTTP/1.0 hoặc HTTP/1.1, có thể kèm reason phrase sau dấu cách; không khớp `2000`. Mã khác (kể cả `401`, `404`, `503`) và lỗi kết nối trả mã thoát khác `0`; timeout cũng thất bại (helper đã ghi nhận mã `124`).

### 1.3 Phân biệt Build Image thành công và Ứng dụng Healthy
- `docker build` thành công (trong `Dockerfile` dùng `-DskipTests`) **chỉ chứng minh** mã nguồn biên dịch và đóng gói được thành `/app/app.jar`.
- Build thành công **không chứng minh** ứng dụng sẽ khởi động thành công hoặc healthy khi chạy thật — vì lúc runtime còn phụ thuộc vào:
  - Kết nối tới PostgreSQL 17 (`mekong_sales`) và vượt qua `spring.jpa.hibernate.ddl-auto=validate`.
  - Vượt qua `SecurityStartupGuard`, `TestDriveStartupGuard` và kiểm tra CORS trong `SecurityConfig`.

---

## 2. Biến môi trường

> **Lưu ý quan trọng:** Các file `.env` / `.env.local` **không** được Java (`java -jar`) tự động nạp. Người vận hành phải nạp biến môi trường vào shell/process trước khi chạy JAR hoặc truyền qua `--env-file` / `environment` của Docker. Không ghi mật khẩu/token thật vào tài liệu hoặc repo.

### 2.1 Biến tham chiếu trực tiếp trong `application.yml`
Nguồn đối chiếu: `src/main/resources/application.yml`, `.env.example`, `src/main/java/com/mekong/sales/security/SecurityStartupGuard.java`, `src/main/java/com/mekong/sales/security/SecurityConfig.java`.

| Tên biến | Mức độ | Mặc định | Ánh xạ & Mục đích |
|---|---|---|---|
| `SALES_DB_URL` | **Bắt buộc** *(trừ khi override bằng `SPRING_DATASOURCE_URL`)* | Không có | `spring.datasource.url` — JDBC URL tới PostgreSQL 17 `mekong_sales` |
| `SALES_DB_USERNAME` | **Bắt buộc** *(trừ khi override bằng `SPRING_DATASOURCE_USERNAME`)* | Không có | `spring.datasource.username` — Tài khoản DB `mekong_sales` |
| `SALES_DB_PASSWORD` | **Bắt buộc** *(trừ khi override bằng `SPRING_DATASOURCE_PASSWORD`)* | Không có | `spring.datasource.password` — Mật khẩu DB `mekong_sales` |
| `SALES_PORT` | Tùy chọn | `8082` | `server.port` — Cổng HTTP nội bộ của ứng dụng. **Khi chạy trong Docker, giữ nguyên `8082`** vì `HEALTHCHECK` trong `Dockerfile` probe cố định `127.0.0.1:8082` |
| `SALES_CORS_ALLOWED_ORIGINS` | Tùy chọn | `http://localhost:5173` | `sales.cors.allowed-origins` — Danh sách origin phân cách bằng dấu phẩy; **không được rỗng và không được chứa `*`** (`SecurityConfig`) |
| `SALES_SECURITY_DEV_AUTH_ENABLED` | Tùy chọn | `false` | `sales.security.dev-auth-enabled` — Bật/tắt Dev Auth (`X-Dev-User-Id` / `X-Dev-Role`) |
| `SALES_JWT_ISSUER` | **Bắt buộc nếu `dev-auth-enabled=false`** | Rỗng | `sales.security.issuer` — URI `http/https` hợp lệ (không userinfo/fragment), phải khớp chính xác claim `iss` trong JWT (`SecurityStartupGuard`) |
| `SALES_JWT_JWK_SET_URI` | **Bắt buộc nếu `dev-auth-enabled=false`** | Rỗng | `sales.security.jwk-set-uri` — URI `http/https` hợp lệ tới JWK Set (`SecurityStartupGuard`) |
| `SALES_JWT_AUDIENCE` | **Bắt buộc nếu `dev-auth-enabled=false`** | Rỗng | `sales.security.audience` — Giá trị audience bắt buộc không rỗng (`SecurityStartupGuard`) |
| `SALES_JWT_ROLES_CLAIM` | Điều kiện (`dev-auth-enabled=false` phải khác rỗng) | `roles` | `sales.security.roles-claim` — Tên claim chứa danh sách role trong JWT |
| `SALES_TEST_DRIVE_SLOT_MINUTES` | Tùy chọn | `60` | `sales.test-drive.slot-minutes` — Thời lượng slot lái thử (phút) |
| `SALES_TEST_DRIVE_LOCK_TIMEOUT_SECONDS` | Tùy chọn | `5` | `sales.test-drive.lock-timeout-seconds` — Timeout khóa advisory lịch lái thử (giây) |
| `SALES_QUOTATION_STAFF_DISCOUNT_LIMIT_PERCENT` | Tùy chọn | `0` | `sales.quotation.staff-discount-limit-percent` — Hạn mức chiết khấu (%) của nhân viên trước khi cần Manager duyệt |

### 2.2 Biến qua Spring Boot Relaxed Binding
- Các biến chuẩn của Spring Boot như `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` (đang dùng trong `../../devops/docker/docker-compose.yml`, đường dẫn từ thư mục module) ánh xạ qua cơ chế **relaxed binding** tới `spring.datasource.*` và có độ ưu tiên cao hơn placeholder `${SALES_DB_*}` trong `application.yml`.
- Việc Compose dùng `SPRING_DATASOURCE_*` trong khi `application.yml` dùng `${SALES_DB_*}` **không phải lỗi**.

### 2.3 Điều kiện Startup Guard
1. **`SecurityStartupGuard`** (`src/main/java/com/mekong/sales/security/SecurityStartupGuard.java`):
   - Khi `sales.security.dev-auth-enabled=true`: bắt buộc profile `dev` đang active, **không** có profile `prod`/`production`/`stage`/`staging`, và `server.address` phải là địa chỉ loopback literal (`127.0.0.1`, `::1`, `[::1]`, `0:0:0:0:0:0:0:1`).
   - Khi `sales.security.dev-auth-enabled=false`: bắt buộc đủ 4 thông số JWT hợp lệ (`issuer`, `jwk-set-uri`, `audience`, `roles-claim`).
2. **`TestDriveStartupGuard`** (`src/main/java/com/mekong/sales/config/TestDriveStartupGuard.java`):
   - Chặn khởi động nếu `VehicleClient` không khả dụng (`sales.vehicle.dev-jdbc-enabled=false`) trong khi **bất kỳ** cờ nào trong `sales.features.test-drives-enabled`, `sales.features.quotations-enabled`, `sales.features.vin-reservations-enabled` đang là `true`.

### 2.4 Danh mục Sales và khả năng AI Lead Scoring

- Danh mục SQL mới có **8 dòng xe / 32 phiên bản**. Backend Sales lưu model ID của Lead và đọc variant/VIN qua Vehicle adapter; đây là danh mục nghiệp vụ, không phải danh sách model AI đã được huấn luyện.
- `SALES_AI_SUPPORTED_MODEL_IDS` (`sales.ai-scoring.supported-model-ids`) mặc định **`1,2,3`**, theo khả năng AI hiện tại. Khi AI được bật với allowlist mặc định, Lead chọn model `4–8` vẫn được tạo; metadata `aiScoringStatus=UNSUPPORTED_INPUT`, `aiModelVersion/aiScoredAt=null`, không phát HTTP AI và không ánh xạ sang xe khác. Giá trị tương thích `0/COLD` không phải điểm AI đã chấm.
- Chỉ mở rộng biến cấu hình sau khi chủ AI xác nhận upstream/artifact hỗ trợ đúng các model ID tương ứng. Kiểm thử với mock upstream mở rộng chỉ chứng minh Sales gửi nguyên ID và xử lý response, không chứng minh AI thật đã hỗ trợ cả 8 dòng xe.
- File SQL đã cập nhật không có nghĩa DB đang chạy đã được nâng cấp. Không chạy lại seed catalog mới trên DB existing; migration/mapping và nghiệm thu DB gốc vẫn theo quy trình được duyệt riêng.

### 2.5 Upload & đọc ảnh GPLX cho đặt lịch lái thử (`P21` / `P26`)

- **API upload (`POST /api/v1/sales/test-drives/license-images`):** `multipart/form-data` gồm `leadId` (UUID) và `file` (JPEG/PNG, tối đa `5 MiB` / `8000x8000` px / `25,000,000` tổng pixel). Trả `201 Created` với `data.imageId`, `data.licenseImageUrl` (`https://<public-origin>/api/v1/sales/test-drives/license-images/<leadId>/<imageId>`), `data.contentType`, `data.sizeBytes`. FE truyền nguyên `licenseImageUrl` này vào `POST /api/v1/sales/test-drives` hoặc `PATCH /api/v1/sales/test-drives/{id}`.
- **API đọc ảnh:**
  - `GET /api/v1/sales/test-drives/license-images/{leadId}/{imageId}`: `CAR_SALES_STAFF` (owner Lead), `SALES_MANAGER`, `GENERAL_MANAGER`.
  - `GET /api/v1/sales/test-drives/{id}/license-image`: `CAR_SALES_STAFF` (owner của lịch `appointment.salesStaffId`), `SALES_MANAGER`, `GENERAL_MANAGER`; chỉ stream đúng ảnh đang gắn với lịch đó.
  - Cả hai endpoint trả `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`. FE **phải** tải ảnh bằng authenticated `fetch` (kèm `Authorization: Bearer ...`) rồi chuyển sang `Blob` / `URL.createObjectURL(blob)` để preview, **không** mở public bucket.
- **Cấu hình bắt buộc khi bật:** `sales.features.test-drives-enabled=true` **và** `SALES_LICENSE_IMAGE_STORAGE_ENABLED=true` (`sales.features.license-image-storage-enabled`), kèm đủ `SALES_LICENSE_STORAGE_ENDPOINT`, `SALES_LICENSE_STORAGE_BUCKET` (mặc định `mekong-sales-private`), `SALES_LICENSE_STORAGE_ACCESS_KEY`, `SALES_LICENSE_STORAGE_SECRET_KEY`, `SALES_LICENSE_STORAGE_PUBLIC_ORIGIN` (`https://...` thuần, không path/query/fragment/userinfo).
- **Phân biệt mã lỗi `503`:**
  - `FEATURE_REALIGNING_IN_PROGRESS` (`"This feature is being aligned with the Sales v2 schema"`): thiếu cờ `test-drives-enabled` hoặc `license-image-storage-enabled`.
  - `STORAGE_SERVICE_UNAVAILABLE`: đã bật cờ nhưng thiếu bean storage, sai `public-origin` HTTPS, hoặc MinIO lỗi kết nối/auth/bucket.
- **Trạng thái deployment:** Chưa có runtime evidence với MinIO và HTTPS gateway thật; tài liệu này không xác nhận deployment đã được khắc phục.

---

## 3. Hướng dẫn Smoke cô lập (chỉ chuẩn bị, chưa thực thi)

### 3.1 Smoke JAR tối thiểu trên máy local (chỉ kiểm tra `ddl-auto=validate` và `/health`)
- **Quy trình:** Người dùng tự nạp biến môi trường (`SALES_DB_URL`, `SALES_DB_USERNAME`, `SALES_DB_PASSWORD` trỏ tới DB PostgreSQL 17 cô lập — không dùng DB/volume hiện hữu nếu đang kiểm thử độc lập) và tự chạy/dừng JAR Java 21.
- Kiểm tra SHA-256 của JAR trước khi chạy:
  ```powershell
  Get-FileHash backend\sales-service\target\sales-service-1.0.0-SNAPSHOT.jar -Algorithm SHA256
  ```
- Chạy JAR ở profile `dev`, bind loopback, dùng một cổng trống riêng trên host (ví dụ `18082`) để tránh đụng tiến trình khác, tắt `dev-jdbc-enabled` và truyền tường minh các property `--sales.features.*` / job cần tắt (đã đối chiếu trực tiếp với `TestDriveStartupGuard` và `SalesFeatureProperties`):
  ```powershell
  C:\Users\pc\.jdks\jbr-21.0.10\bin\java.exe -jar backend\sales-service\target\sales-service-1.0.0-SNAPSHOT.jar `
    --spring.profiles.active=dev `
    --server.address=127.0.0.1 `
    --server.port=18082 `
    --spring.jpa.hibernate.ddl-auto=validate `
    --sales.security.dev-auth-enabled=true `
    --sales.vehicle.dev-jdbc-enabled=false `
    --sales.vin-reservation.expiry-job-enabled=false `
    --sales.features.test-drives-enabled=false `
    --sales.features.quotations-enabled=false `
    --sales.features.vin-reservations-enabled=false `
    --sales.features.contracts-enabled=false `
    --sales.features.registration-expenses-enabled=false `
    --sales.features.bank-loan-dossiers-enabled=false `
    --sales.features.vehicle-handovers-enabled=false `
    --sales.features.finance-confirmations-enabled=false `
    --sales.features.analytics-enabled=false `
    --sales.features.customer-progress-enabled=false
  ```
- Sau khi ứng dụng khởi động, kiểm tra `curl.exe -m 10 http://127.0.0.1:18082/health` (kỳ vọng HTTP `200`, `"status":"UP"`).

### 3.2 Port Mapping & JWT Networking khi chạy Docker Container
- **Phân biệt Host Port Mapping và Internal Port (`SALES_PORT`):**
  - Trong `Dockerfile`, `EXPOSE 8082` và `HEALTHCHECK` probe cố định `127.0.0.1:8082`.
  - **Không** đổi `SALES_PORT` sang cổng khác `8082` bên trong container (nếu đổi, `HEALTHCHECK` vẫn gọi `8082` và container sẽ bị đánh dấu `unhealthy`).
  - Nếu cần đổi cổng trên máy host (ví dụ tránh trùng cổng `8082` đang chạy JAR), chỉ đổi phần **host port** khi `docker run`: `-p 18082:8082`.
- **Không** dùng cấu hình `dev-auth` + `server.address=127.0.0.1` để expose container Docker ra ngoài: `127.0.0.1` bên trong container chỉ là loopback nội bộ của chính container đó.
- **JWT Networking trong container (`SALES_SECURITY_DEV_AUTH_ENABLED=false`):**
  - Trong container, `localhost` là chính container — **không** giả định `localhost` là máy host. URL tới PostgreSQL (`SALES_DB_URL` hoặc `SPRING_DATASOURCE_URL`) phải dùng địa chỉ truy cập được từ container (như tên service trên Docker network `postgres:5432` hoặc `host.docker.internal` nếu được cấu hình).
  - `SALES_JWT_ISSUER` **phải khớp chính xác** giá trị `iss` trong token do `identity-service` phát hành; **không** tự ý đổi `SALES_JWT_ISSUER` sang tên service nội bộ chỉ để giải quyết kết nối mạng.
  - `SALES_JWT_JWK_SET_URI` **phải truy cập được từ bên trong container** (ví dụ qua tên service trên Docker network `http://identity-service:8081/...` hoặc URL nội bộ phù hợp). `SALES_JWT_ISSUER` và `SALES_JWT_JWK_SET_URI` **không mặc định phải dùng cùng hostname**.

---

## 4. Backlog & Blocker hiện hữu

1. **Migration legacy `002_sales.sql`:** `../../Data Mekong-Auto/postgresql/migrations/002_sales.sql` vẫn chứa DDL v1 và có thể thêm 5 cột legacy vào `sales_contracts` khi chạy sau `03_sales.sql` v2 (đã chuyển về backlog riêng, không sửa trong tác vụ này và không tự làm sạch DB hiện hữu).
2. **Docker Compose (`../../devops/docker/docker-compose.yml`):** Service `sales-service` vẫn đang gắn `profiles: ["pending"]`; việc chạy toàn bộ stack bằng Compose chưa được nghiệm thu.
3. **Xoay mật khẩu DB (`Credential rotation`):** Trạng thái xoay `SALES_DB_PASSWORD` vẫn là **UNVERIFIED**.
4. **Cảnh báo vận hành:** Không chạy `database-init` hoặc dùng lại DB/volume hiện hữu để lách các blocker nêu trên.

---

## 5. Kết quả nghiệm thu ngày 26/11/2026

**Kết luận: ĐẠT trong phạm vi Dockerfile, build image, kiểm thử health/security và tài liệu cấu hình. Runtime ứng dụng và Docker Compose chưa được nghiệm thu.**

- Nhánh: `feature/sales-p17-contract-item-snapshots`.
- HEAD nền: `27f38b727680d8be70af3c405c24329158f63b90`; các thay đổi Docker đang ở working tree, chưa commit/push.
- Phạm vi bàn giao: `Dockerfile`, `Dockerfile.dockerignore`, `DOCKER.md` và test bổ sung trong `src/test/java/com/mekong/sales/JwtSecurityIntegrationTest.java`.

| Tiêu chí | Kết quả và bằng chứng |
|---|---|
| Maven với JDK 21 | ĐẠT — báo cáo lần chạy của Agent 1 và 55 XML Surefire hiện có: 374 test, 0 failure, 0 error, 0 skipped; không chạy lại khi chỉ cập nhật tài liệu |
| Anonymous health ở JWT/dev mode | ĐẠT trong test — HTTP 200 khi JDBC được mock trả kết quả tốt, 503 khi mock DB lỗi; không thay thế smoke PostgreSQL thật |
| Build image | ĐẠT theo báo cáo build của Agent 1; image hiện hữu đã được đối chiếu độc lập bằng `docker image inspect` |
| Runtime metadata | ĐẠT — image dùng `appuser`, expose `8082/tcp`; healthcheck trong image khớp Dockerfile, timeout trong 3 giây và ngoài 5 giây |
| Probe HTTP | ĐẠT theo helper của Agent 1: nhận 200; từ chối 2000/302/401/403/404/500/503, connection refused và server im lặng; đây là kiểm thử probe, chưa chạy ứng dụng |
| Docker ignore | ĐẠT — kiểm chứng độc lập bằng context tổng hợp ngoài repo: 0/18 sentinel lọt vào, không thiếu input Maven đã kiểm tra |
| Tài liệu | ĐẠT — phân biệt internal port/host mapping, JWT issuer/JWK URI, biến DB, startup guard, smoke flags và backlog |
| Giới hạn phạm vi | Thay đổi bàn giao nằm trong `backend/sales-service/`; không sửa FE, Compose, migration hoặc DB; không khởi động/dừng ứng dụng |

Image đã đối chiếu: `sha256:b0e0d5fae5ea2166cfdbb7b777f142cb555eb3f77331701ea51d7961c8024612`.

Bằng chứng kiểm chứng ignore độc lập được giữ ngoài repo tại `%TEMP%\mekong-sales-docker-review-68777e55b16c485cb0482526c45e2586\` (`verify_ignore.py`, `build.log`, `result.json`). SHA-256 của `Dockerfile.dockerignore` đã kiểm tra: `9079EA4AD6467C840A9DC5FAA2A97629FA487A0BA2DF1F23AF90EAF58749E913`.

Các việc còn lại được giữ riêng: smoke ứng dụng với PostgreSQL thật, runtime container/Compose, xử lý migration `002_sales.sql` và xác minh xoay credential. Nghiệm thu này không xác nhận các hạng mục đó đã hoàn thành và không bao gồm commit/push.

## 6. Nghiệm thu bổ sung JAR đang chạy ngày 26/11/2026

**Smoke JAR local hiện hữu: ĐẠT. Runtime container, JWT upstream và Compose end-to-end: CHƯA NGHIỆM THU.**

Agent chỉ đọc metadata và gọi HTTP tới tiến trình do người dùng đã chạy; không khởi động/dừng JAR, container hoặc DB.

| Kiểm tra | Kết quả |
|---|---|
| Nhận diện tiến trình | PID `19728`, Java `21.0.10`, working directory là root repo; tham số JAR trỏ `backend/sales-service/target/sales-service-1.0.0-SNAPSHOT.jar` |
| Hash JAR trên đĩa | `6414517FF382F1B5037B30676EEC2665005BE1B3E5294F7D7B034A10E77D53A6`; thời điểm sửa file trước thời điểm khởi động tiến trình |
| Cấu hình runtime đã kiểm tra | Profile `dev`, bind `127.0.0.1:8082`, dev-auth bật; command line có `spring.jpa.hibernate.ddl-auto=validate`, cấu hình đóng gói trong JAR cũng là `validate` |
| Anonymous `GET /health` | HTTP `200`, `data.service=sales-service`, `data.status=UP`, `data.database=UP`; HealthService thực hiện `SELECT 1` trên datasource hiện tại |
| Anonymous `GET /api/v1/sales/customers?page=1&pageSize=1` | HTTP `401`; không xuất nội dung khách hàng |
| `GET /health` với Bearer sai | HTTP `401`; không được cứu bằng dev-auth |
| Cú pháp Compose | `docker compose -f devops/docker/docker-compose.yml --profile pending config --no-interpolate --quiet` trả exit `0`; chưa chạy service hoặc database-init |
| Runtime Docker/Compose | Chưa có container Sales đang chạy; Compose hiện thiếu cấu hình JWT, còn profile `pending` và phụ thuộc database-init chứa migration legacy |

Kết quả health xác nhận datasource của JAR hiện tại hoạt động; chưa truy vấn độc lập tên database hoặc phiên bản PostgreSQL. Smoke trên JAR local này không thay thế kiểm chứng image đang chạy hoặc xác thực JWT với Identity thật.

Bằng chứng không chứa secret được giữ tại `%TEMP%\mekong-sales-runtime-acceptance-20261126\result.json`. Không chạy request ghi, SQL, migration, commit hoặc push trong lượt nghiệm thu này.
