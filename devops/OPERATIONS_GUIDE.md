# SỔ TAY VẬN HÀNH, TRIỂN KHAI & TÓM TẮT NÂNG CẤP DEVOPS — MEKONG AUTO 3S (ĐỀ TÀI 16)

> **Người phụ trách:** SV10 — QA Automation & DevOps  
> **Phạm vi:** Hạ tầng Docker Staging, CI/CD GitHub Actions, Bảo mật cấu hình (Secrets), Sao lưu/Khôi phục CSDL (Backup/Restore), Kiểm tra sức khỏe hệ thống (Healthcheck & Smoke Test) và Bộ mẫu hỗ trợ đồng đội phát triển.

---

## PHẦN 1. TÓM TẮT TOÀN BỘ THAY ĐỔI DEVOPS ĐÃ THỰC HIỆN

*(Cam kết an toàn: 100% thay đổi chỉ nằm trong phạm vi hạ tầng DevOps/CI — **không chỉnh sửa hay xóa bất kỳ dòng code chức năng nào của các thành viên khác**).*

### 1.1. Chuẩn hóa Cấu hình, Bảo mật & Cổng giả lập hãng xe (Mockoon)
- **[devops/mockoon/oem-factory-mock.json](mockoon/oem-factory-mock.json):** Sửa mã xe đang về từ hãng từ 15 ký tự (`MK2026VN9990101`) sang đúng chuẩn **17 ký tự VIN** (`RL4BZ3CDX99900101`), đủ **50 VIN triệu hồi 17 ký tự** (`RL4BZ3CDX00000001` → `0050`), đủ 4 API giả lập hãng và bổ sung endpoint khóa công khai RS256 **`GET /api/v1/oem/jwks.json`** phục vụ xác thực OAuth2 JWT nội bộ cho `sales-service` trên Staging (không lưu khóa bí mật vào mã nguồn).
- **[devops/docker/.env.example](docker/.env.example):** Tạo file cấu hình biến môi trường mẫu (PostgreSQL 17, MinIO, OAuth2 JWKS, địa chỉ nội bộ giữa các dịch vụ) để quản lý mật khẩu tách biệt khỏi mã nguồn.
- **[.gitignore](../.gitignore):** Chặn `devops/docker/.env`, `devops/docker/.db-backup/`, `devops/backups/` và file tóm tắt chạy tạm `qa-reports/evd_02_k6_summary.json` để tránh đẩy nhầm mật khẩu hoặc file sinh tạm lên Git.
- **Dọn dẹp rác hạ tầng cũ:** Xóa thư mục SQL Server 2022 cũ không còn dùng (`devops/docker/mssql/`), thư mục rỗng (`devops/docker/backend/`) và file backup 15.714 dòng bị merge nhầm (`devops/docker/.db-backup/backup-20261121.sql`).

### 1.2. Đóng gói Container tối ưu (Dockerfile & `.dockerignore`)
- **[ai-service/.dockerignore](../ai-service/.dockerignore) & [backend/.dockerignore](../backend/.dockerignore):** Loại bỏ file rác trên máy cá nhân (`.venv312/`, `target/`, `notebooks/`, `__pycache__/`, `.git/`, `*.md`, `*.log`...) giúp build nhanh và nhẹ hơn rất nhiều.
- **[ai-service/Dockerfile](../ai-service/Dockerfile):** Tạo mới Dockerfile cho dịch vụ AI (`Python 3.12-slim`), tận dụng bộ nhớ đệm `requirements.txt`, cài múi giờ Việt Nam (`TZ=Asia/Ho_Chi_Minh`), chỉ đóng gói `app/` + `models/`, chạy bằng user thường (`appuser`), có `HEALTHCHECK` tự động.
- **[backend/sales-service/Dockerfile](../backend/sales-service/Dockerfile), [backend/parts-service/Dockerfile](../backend/parts-service/Dockerfile) & [backend/workshop-service/Dockerfile](../backend/workshop-service/Dockerfile):** Chuẩn hóa cả 3 Dockerfile Java 21 dùng multi-stage build, copy `pom.xml` + `common-library` trước để tận dụng Docker Layer Cache, thiết lập `ENV TZ=Asia/Ho_Chi_Minh` (chống lệch giờ lịch hẹn 7 tiếng), chạy bằng user thường (`appuser`), mở đủ cổng (`8082`, `8085`, `8084`) và có `HEALTHCHECK` (riêng `sales-service` dùng `nc` sẵn có trong base image kèm `Dockerfile.dockerignore` theo PR #62).

### 1.3. Nâng cấp `docker-compose.yml` chạy 1 lệnh ổn định
- **[devops/docker/docker-compose.yml](docker/docker-compose.yml):**
  - Bỏ dòng `version: '3.8'` lỗi thời; tham số hóa toàn bộ mật khẩu/cấu hình sang `${BIEN:-mac_dinh}` (vẫn giữ nguyên giá trị mặc định để máy đồng đội chạy bình thường không cần cấu hình thêm).
  - **Tự động quét mọi file SQL migration mới (`001..099`):** `database-init` tự động phát hiện và nạp toàn bộ migration mới theo đúng thứ tự số trên cả 6 database khi đồng đội cập nhật code, không cần sửa thủ công `docker-compose.yml`.
  - **Chống ghi đè seed khi chạy lại:** Bọc cả `workshop_seed.sql` và `mekong_parts_6000sp.sql` bằng điều kiện `APP_ENV != production` và kiểm tra số dòng đã có (`< 50` xe / `< 6000` phụ tùng) để chạy `docker compose up -d` nhiều lần liên tiếp không làm mất dữ liệu test.
  - **Giới hạn RAM chống tràn bộ nhớ:** Gắn `mem_limit: 512m` (riêng `api-gateway` `384m`) và `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0` cho toàn bộ 7 dịch vụ Java + `ai-service`.
  - **Ghim phiên bản ảnh Docker cố định (`@sha256:...`):** Ghim cố định digest của `minio`, `mockoon-oem` và `adminer` để tránh thay đổi bất ngờ trước ngày bảo vệ.
  - Khắc phục triệt để lỗi khởi động sai thứ tự (**Race Condition**): các dịch vụ Backend chỉ bật sau khi `postgres` khỏe (`service_healthy`) **và** `database-init` chạy tạo bảng xong (`service_completed_successfully`); thêm `healthcheck` & `restart: unless-stopped`.
  - Gắn `profiles: ["pending"]` cho 2 dịch vụ khung rỗng chưa có code (`vehicle-service`, `finance-service`) và `profiles: ["frontend"]` cho 2 cổng web (`customer-portal`, `staff-portal`) để lệnh mặc định khởi chạy xanh 100% các backend đã hoàn thiện.

### 1.4. Nâng cấp 5 luồng CI/CD tự động trên GitHub Actions
- **[.github/workflows/frontend-ci.yml](../.github/workflows/frontend-ci.yml):** Thay "CI giả" bằng kiểm tra thật cho cả **Web Frontend** (`npm ci` có cache, `type-check`, `vitest`, `build` cả 3 portal, cảnh báo `lint`) và **Mobile App** (`npm ci`, chạy 2 file test tự động `.cjs`, cảnh báo `lint`).
- **[.github/workflows/docker-ci.yml](../.github/workflows/docker-ci.yml):** Tự động kiểm tra `docker compose config` (cả 3 profile: mặc định, `frontend`, `pending`), kiểm tra chuẩn 17 ký tự VIN của Mockoon và build thử **8 Docker image** (`ai-service`, `api-gateway`, `identity-service`, `sales-service`, `parts-service`, `workshop-service`, `customer-portal`, `staff-portal`) với Buildx cache (`ignore-error=true`).
- **[backend-ci.yml](../.github/workflows/backend-ci.yml), [ai-ci.yml](../.github/workflows/ai-ci.yml), [parts-ci.yml](../.github/workflows/parts-ci.yml):** Giữ nguyên bộ test của nhóm, bổ sung `concurrency` (tự hủy lần chạy cũ khi push liên tiếp), quét động mọi file migration mới và `workflow_dispatch` (nút chạy tay trên GitHub Actions).

### 1.5. Bộ Script Vận hành, Kịch bản Tải k6 & Bộ Mẫu hỗ trợ đồng đội
- **[devops/scripts/start-infra.ps1](scripts/start-infra.ps1):** Bật nhanh chỉ phần hạ tầng nền (6 CSDL, Redis, MinIO + `minio-init`, Adminer, Mockoon) cho các bạn Dev code trên máy cá nhân.
- **[devops/scripts/start-sales-https-tunnel.ps1](scripts/start-sales-https-tunnel.ps1):** Mở đường hầm HTTPS có chứng chỉ TLS tin cậy (Cloudflare Quick Tunnel qua Docker) trỏ vào `sales-service:8082` để điện thoại thật kiểm thử luồng ảnh GPLX (P21) qua `SALES_LICENSE_STORAGE_PUBLIC_ORIGIN`.
- **[devops/scripts/smoke-test.ps1](scripts/smoke-test.ps1):** Tự động kiểm tra sức khỏe toàn hệ thống (6 DB, Redis, MinIO private bucket `403`, Adminer, Mockoon OEM, AI, Identity + JWKS, API Gateway + chặn `401`, luồng sống `Login -> Gateway -> Sales Leads`, Parts, Workshop và tùy chọn `-IncludeFrontend` kiểm tra `5173`/`5174` + chống popup `WWW-Authenticate`).
- **[devops/scripts/backup-db.ps1](scripts/backup-db.ps1) & [devops/scripts/restore-db.ps1](scripts/restore-db.ps1):** Sao lưu và khôi phục 1 hoặc cả 6 CSDL PostgreSQL 17, dùng `pg_dump -f` + `docker cp` + `psql -f` để bảo toàn 100% tiếng Việt UTF-8 trên Windows, có tự dọn bản cũ và bước xác nhận `YES` chống ghi đè nhầm.
- **Bộ 4 kịch bản kiểm thử đồng thời & chịu tải k6 (`EVD_02`):**
  - [devops/k6/tc_conc_01_hold_vin.js](k6/tc_conc_01_hold_vin.js): 20 VUs tranh chấp giữ cùng 1 mã VIN trên `sales-service` (`1 × 201` + `19 × 409`).
  - [devops/k6/tc_conc_02_workshop_intake_slot.js](k6/tc_conc_02_workshop_intake_slot.js): 30 VUs khóa công suất 25 khoang (`lockActiveBays`) + 20 VUs tiếp nhận Job Card trùng lịch hẹn (`1 × 201` + `19 × 200`).
  - [devops/k6/tc_conc_03_parts_stock_race.js](k6/tc_conc_03_parts_stock_race.js): 25 VUs tranh chấp mua 1 đơn vị tồn cuối POS trên `parts-service` (`1 × 201` + `24 × 409`, tồn cuối `= 0`).
  - [devops/k6/tc_perf_01_gateway_auth_load.js](k6/tc_perf_01_gateway_auth_load.js): 50 VUs chịu tải API Gateway `:8080` + RS256 JWKS + 4 Microservices (`p(95) < 500 ms`, lỗi `< 1%`).
- **Bộ báo cáo bằng chứng QA (`qa-reports/`):** [evd_01_postman_report.md](../qa-reports/evd_01_postman_report.md), [evd_02_k6_report.md](../qa-reports/evd_02_k6_report.md), [EVD_03_BUG_TRACKER.md](../qa-reports/EVD_03_BUG_TRACKER.md) và [evd_04_backup_restore_report.md](../qa-reports/evd_04_backup_restore_report.md).
- **[devops/templates/](templates/):** Bộ file mẫu `java-service.Dockerfile.template` và `application-service.yml.template` giúp 5 dịch vụ Backend sắp hoàn thiện ghép vào Docker chỉ trong 30 giây.

---

## PHẦN 2. BẢN ĐỒ CỔNG & DỊCH VỤ (PORT MAP)

| Dịch vụ | Container | Cổng | Đường dẫn kiểm tra nhanh | Trạng thái |
| :--- | :--- | :---: | :--- | :--- |
| PostgreSQL 17 (6 DB) | `mekong-postgres-17` | `5432` | `pg_isready -U postgres` | Đang hoạt động (`healthy`) |
| Adminer (Web xem DB) | `mekong-adminer` | `8087` | `http://localhost:8087` | Đang hoạt động |
| Redis 7 | `mekong-redis` | `6379` | `redis-cli ping` → `PONG` | Đang hoạt động (`healthy`) |
| MinIO (Lưu ảnh S3) | `mekong-minio` | `9000` / `9001` | `http://localhost:9000/minio/health/live` | Đang hoạt động (`healthy`) |
| Mockoon OEM Factory | `mekong-mockoon-oem` | `3001` | `http://localhost:3001/api/v1/oem/recalls` | Đang hoạt động (`healthy`) |
| AI Service (FastAPI) | `mekong-ai-service` | `8000` | `http://localhost:8000/` | Đang hoạt động (`healthy`) |
| API Gateway (Spring Cloud) | `mekong-api-gateway` | `8080` | `http://localhost:8080/health` | Đang hoạt động (`healthy`) |
| Identity Service (JWT/Auth) | `mekong-identity-service` | `8081` | `http://localhost:8081/api/v1/auth/health` | Đang hoạt động (`healthy`) |
| Sales Service | `mekong-sales-service` | `8082` | `http://localhost:8082/health` | Đang hoạt động (`healthy`) |
| Workshop Service | `mekong-workshop-service` | `8084` | `http://localhost:8084/` | Đang hoạt động (`healthy`) |
| Parts Service | `mekong-parts-service` | `8085` | `http://localhost:8085/api/v1/parts/health` | Đang hoạt động (`healthy`) |
| Customer Portal (Nginx) | `mekong-customer-portal` | `5173` | `http://localhost:5173/login` | Profile `frontend` (`healthy`) |
| Staff Portal (Nginx) | `mekong-staff-portal` | `5174` | `http://localhost:5174/login` | Profile `frontend` (`healthy`) |
| 2 dịch vụ chờ code | `vehicle-service`, `finance-service` | `8083`, `8086` | Profile `pending` | Sẵn sàng gỡ `pending` khi có code |

---

## PHẦN 3. HƯỚNG DẪN CHẠY HỆ THỐNG (TỪNG BƯỚC)

> **Điều kiện trước khi chạy:** Đã cài và **mở sẵn Docker Desktop** (biểu tượng cá voi báo *Engine running*). Mọi lệnh dưới đây chạy tại **thư mục gốc `Mekong-Auto-Project`**.

### Bước 1: (Tùy chọn) Tạo file cấu hình môi trường `.env`
Nếu muốn dùng mật khẩu riêng (nếu bỏ qua, hệ thống tự dùng giá trị mặc định an toàn cho local):
```powershell
Copy-Item devops/docker/.env.example devops/docker/.env
```

### Bước 2: Khởi chạy toàn bộ hệ thống Staging bằng 1 lệnh
```powershell
# Khởi chạy toàn bộ Backend + AI + API Gateway + Identity + Hạ tầng:
docker compose -f devops/docker/docker-compose.yml up --build -d

# Khởi chạy đầy đủ kèm cả Customer Portal (5173) và Staff Portal (5174):
docker compose -f devops/docker/docker-compose.yml --profile frontend up --build -d
```
*(Nếu bạn là Dev chỉ cần bật **CSDL + Redis + MinIO + Mockoon** để code trên IntelliJ/VS Code mà không cần build Java/AI Docker, chỉ cần chạy):*
```powershell
powershell -ExecutionPolicy Bypass -File .\devops\scripts\start-infra.ps1
```

### Bước 3: Kiểm tra trạng thái container, chạy Smoke Test & Kiểm thử tải k6 (`EVD_02`)
```powershell
docker compose -f devops/docker/docker-compose.yml ps -a
powershell -ExecutionPolicy Bypass -File .\devops\scripts\smoke-test.ps1 -IncludeFrontend

# Chạy toàn bộ 4 kịch bản k6 đồng thời & chịu tải (EVD_02):
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_02_workshop_intake_slot.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_03_parts_stock_race.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_perf_01_gateway_auth_load.js
```

### Bước 4: Xem nhật ký (Logs) khi cần kiểm tra lỗi
```powershell
# Xem log khởi tạo 6 CSDL và nạp 6.000 phụ tùng
docker logs mekong-database-init --tail 50

# Xem log trực tiếp (real-time) của một dịch vụ bất kỳ
docker logs -f mekong-parts-service
docker logs -f mekong-ai-service
docker logs -f mekong-workshop-service
```

### Bước 5: Tắt hệ thống khi không dùng
```powershell
# Tắt container nhưng GIỮ NGUYÊN dữ liệu CSDL
docker compose -f devops/docker/docker-compose.yml down

# Tắt và XÓA SẠCH ổ dữ liệu để test cài mới từ đầu (cẩn thận khi dùng!)
docker compose -f devops/docker/docker-compose.yml down -v
```

### Bước 6: Kích hoạt lưu trữ ảnh GPLX riêng tư cho Sales (P21 — MinIO Private + HTTPS Mobile)
Container `mekong-minio-init` tự động tạo bucket private `mekong-sales-private` (khóa `anonymous = none`, không public-read) mỗi khi chạy `docker compose up -d`. Để bật đầy đủ tính năng P21 trên `sales-service` và test từ điện thoại thật:
1. Tạo file `devops/docker/.env` (không commit lên Git) và đặt credential riêng cho Sales (khác `minioadmin`, secret tối thiểu 16 ký tự):
   ```dotenv
   SALES_LICENSE_IMAGE_STORAGE_ENABLED=true
   SALES_LICENSE_STORAGE_ENDPOINT=http://minio:9000
   SALES_LICENSE_STORAGE_BUCKET=mekong-sales-private
   SALES_LICENSE_STORAGE_ACCESS_KEY=sales-license-svc
   SALES_LICENSE_STORAGE_SECRET_KEY=<secret-ngau-nhien-toi-thieu-16-ky-tu>
   ```
2. Chạy script mở đường hầm HTTPS chứng chỉ tin cậy (Cloudflare Quick Tunnel) ở 1 cửa sổ PowerShell riêng:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\devops\scripts\start-sales-https-tunnel.ps1
   ```
3. Lấy URL `https://<random>.trycloudflare.com` dán vào `SALES_LICENSE_STORAGE_PUBLIC_ORIGIN` trong `devops/docker/.env`, sau đó nạp lại `minio-init` và `sales-service`:
   ```powershell
   docker compose -f devops/docker/docker-compose.yml up -d --force-recreate minio-init sales-service
   ```
   - `minio-init` sẽ tự động tạo user IAM riêng và gắn policy `sales-license-images-policy` chỉ cho phép `GetBucketLocation`, `PutObject`, `GetObject` và `ListBucket` (khóa theo prefix `sales/license-images/*`) trên bucket private của Sales — cấm xóa object, cấm tạo bucket, cấm đổi policy và cấm truy cập `mekong-workshop`.

---

## PHẦN 4. HƯỚNG DẪN SAO LƯU & KHÔI PHỤC DỮ LIỆU (BACKUP & RECOVERY)

### 4.1. Sao lưu toàn bộ 6 CSDL (tự tạo thư mục theo ngày giờ trong `devops/backups/`)
```powershell
powershell -ExecutionPolicy Bypass -File .\devops\scripts\backup-db.ps1
```
- Sao lưu riêng 1 CSDL (ví dụ `mekong_parts`):
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\devops\scripts\backup-db.ps1 -Database mekong_parts
  ```
- Script tự động giữ lại **5 bản sao lưu gần nhất** và tự xóa bản cũ hơn (có thể đổi bằng `-KeepLatest 10`).

### 4.2. Khôi phục dữ liệu khi gặp sự cố / xóa nhầm
- **Khôi phục 1 CSDL cụ thể** (thay `<TEN_THU_MUC>` bằng tên thư mục ngày giờ trong `devops\backups\`):
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\devops\scripts\restore-db.ps1 -BackupFile devops\backups\<TEN_THU_MUC>\mekong_parts.sql -Database mekong_parts
  ```
- **Khôi phục toàn bộ cả 6 CSDL cùng lúc:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\devops\scripts\restore-db.ps1 -BackupDir devops\backups\<TEN_THU_MUC>
  ```
- Script sẽ hỏi xác nhận gõ chữ **`YES`** trước khi ghi đè để tránh bấm nhầm.

---

## PHẦN 5. HƯỚNG DẪN GHÉP DỊCH VỤ MỚI CHO ĐỒNG ĐỘI (KHI 2 BACKEND CÒN LẠI CODE XONG)

Khi các bạn phụ trách `vehicle-service` (`8083`) và `finance-service` (`8086`) hoàn thiện code:
1. Copy `devops/templates/application-service.yml.template` vào `backend/<ten-dich-vu>/src/main/resources/application.yml` và điền đúng cổng + tên DB theo bảng trong file mẫu.
2. Copy `devops/templates/java-service.Dockerfile.template` vào `backend/<ten-dich-vu>/Dockerfile` và thay `<SERVICE_NAME>`, `<PORT>`, `<HEALTH_PATH>`.
3. Mở `devops/docker/docker-compose.yml`, xóa dòng `profiles: ["pending"]` ở dịch vụ tương ứng.
4. Bổ sung dịch vụ mới vào danh sách `matrix` trong `.github/workflows/docker-ci.yml` và thêm 1 dòng kiểm tra vào `devops/scripts/smoke-test.ps1`.
5. Chạy `docker compose -f devops/docker/docker-compose.yml up --build -d <ten-dich-vu>` và chạy lại `smoke-test.ps1` để kiểm chứng.

---

## PHẦN 6. KHẮC PHỤC SỰ CỐ THƯỜNG GẶP (TROUBLESHOOTING)

| Hiện tượng | Nguyên nhân | Cách xử lý nhanh |
| :--- | :--- | :--- |
| Container ứng dụng gặp lỗi code lúc khởi động | Nếu thành viên đẩy nhầm code lỗi (ví dụ quên `@Autowired` hoặc sai cấu hình), cơ chế `restart: on-failure:5` sẽ thử lại 5 lần rồi **tự dừng hẳn (0% CPU)** để bảo vệ máy không bị treo. | Xem nguyên nhân bằng `docker logs <ten-container> --tail 50`, sau khi sửa xong chạy lại `docker compose -f devops/docker/docker-compose.yml up --build -d <ten-dich-vu>`. |
| Windows chặn chạy file `.ps1` (*"running scripts is disabled"*) | Chính sách mặc định ExecutionPolicy của Windows PowerShell. | Thêm tiền tố `powershell -ExecutionPolicy Bypass -File .\devops\scripts\...` như các lệnh ở Phần 3 và Phần 4. |
| Báo lỗi cổng đã bị chiếm (`port is already allocated`) | Trên máy đang chạy sẵn PostgreSQL/Redis local hoặc Java chạy ngoài IDE cùng cổng (`5432`, `8084`, `8085`, `8000`). | Tắt dịch vụ/IDE đang chiếm cổng đó rồi chạy lại `docker compose up -d`. |
| `docker info` báo không kết nối được `dockerDesktopLinuxEngine` | Chưa mở ứng dụng Docker Desktop trên Windows. | Mở Docker Desktop, chờ khoảng 20–30 giây cho báo *Engine running* rồi chạy lại lệnh. |

---

## PHẦN 7. KẾT QUẢ KIỂM CHỨNG THỰC TẾ (CẬP NHẬT 01/12/2026)

- **AI Service (`pytest tests/ -v`):** `10/10 PASSED` (`5.57s`).
- **Backend Java (`mvn -B test`, JDK 21):** `BUILD SUCCESS` trên toàn bộ module hiện hành — `api-gateway` (`7/7`), `identity-service` (`9/9`), `sales-service` (`436/436`), `workshop-service` (`141/141`), `parts-service` & `common-library`.
- **Web Frontend & Mobile:** `type-check` `11/11` PASS, `vitest` `93/93` PASS, `build` `3/3` portal PASS; Mobile `33/33` unit tests PASS.
- **Docker Compose & Container sống thực tế (sau PR #76 & PR #77):** Toàn bộ hạ tầng + 6 dịch vụ ứng dụng (`ai-service`, `api-gateway`, `identity-service`, `sales-service`, `workshop-service`, `parts-service`) + 2 cổng Frontend (`customer-portal`, `staff-portal`, profile `frontend`) đều `healthy`, `database-init` tự nạp sạch 6 CSDL + migrations `001..018`.
- **Kiểm thử đồng thời & chịu tải `grafana/k6` (`EVD_02` — 4/4 PASS):**
  - `TC_CONC_01` (Sales VIN lock, 20 VUs, JWT thật): **1 × `201` + 19 × `409` + 0 lỗi** (`p(95) = 119.12 ms`).
  - `TC_CONC_02` (Workshop PR #76 qua Gateway `:8080`, JWT thật): Slot Lock 30 VUs/25 khoang **25 × `200` + 5 × `409`** (`p(95) = 276.03 ms`); Idempotent Intake 20 VUs **1 × `201` + 19 × `200`** (`p(95) = 119.16 ms`).
  - `TC_CONC_03` (Parts POS Stock Race qua Gateway `:8080`, 25 VUs vs 1 chiếc): **1 × `201` + 24 × `409` + 0 lỗi**, tồn cuối `= 0` (`p(95) = 117.50 ms`).
  - `TC_PERF_01` (API Gateway + 4 Microservices, 50 VUs / 25s): **9,960 requests (`389.5 req/s`)**, tỷ lệ lỗi **`0.00%`**, `avg = 77.61 ms`, **`p(95) = 140.36 ms`** (`< 500 ms` SLA).
- **Backup & Restore UTF-8 thực tế (`EVD_04`):** Sao lưu thành công 6/6 CSDL (`8,210.22 KB`), khôi phục đối chiếu khớp **100% số dòng & MD5 tiếng Việt UTF-8** trên `mekong_identity` (14), `mekong_parts` (6,002), `mekong_sales` (424) và ghi đè trực tiếp `mekong_finance` (`EXIT 0`).
- **GitHub Actions YAML:** Hợp lệ 5/5 workflow (`ai-ci`, `backend-ci`, `frontend-ci`, `parts-ci`, `docker-ci` build 8 image & validate 3 profile).
- **Postman Collection Suites (`EVD_01` — 115/115 assertions PASS):** `Auth_Gateway_Security` (**17/17**), `AI_LeadScoring` (**8/8**), `Sim02_Recall_Backorder_Claim` (**9/9**), `E2E_VIN_Lifecycle` (**33/33**, JWT thật + PR #76), `RBAC_11Roles` (**48/48 sống**, JWT thật + PR #76; chỉ `7.1` chờ `vehicle-service:8083`).
