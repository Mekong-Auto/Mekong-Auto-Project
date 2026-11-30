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
  - Gắn `profiles: ["pending"]` cho 4 dịch vụ khung rỗng chưa có code (`api-gateway`, `identity-service`, `vehicle-service`, `finance-service`) để lệnh `docker compose up --build -d` mặc định chạy xanh 100% các phần đã hoàn thiện.

### 1.4. Nâng cấp 5 luồng CI/CD tự động trên GitHub Actions
- **[.github/workflows/frontend-ci.yml](../.github/workflows/frontend-ci.yml):** Thay "CI giả" bằng kiểm tra thật cho cả **Web Frontend** (`npm ci` có cache, `type-check`, `vitest`, `build` cả 3 portal, cảnh báo `lint`) và **Mobile App** (`npm ci`, chạy 2 file test tự động `.cjs`, cảnh báo `lint`).
- **[.github/workflows/docker-ci.yml](../.github/workflows/docker-ci.yml):** Tạo mới workflow tự động kiểm tra `docker compose config`, kiểm tra chuẩn 17 ký tự VIN của Mockoon và build thử 4 Docker image (`ai-service`, `sales-service`, `parts-service`, `workshop-service`) với Buildx cache (`ignore-error=true` để PR từ nhánh riêng không bị lỗi quyền ghi cache của Organization).
- **[backend-ci.yml](../.github/workflows/backend-ci.yml), [ai-ci.yml](../.github/workflows/ai-ci.yml), [parts-ci.yml](../.github/workflows/parts-ci.yml):** Giữ nguyên bộ test của nhóm, bổ sung `concurrency` (tự hủy lần chạy cũ khi push liên tiếp), quét động mọi file migration mới và `workflow_dispatch` (nút chạy tay trên GitHub Actions).

### 1.5. Bộ Script Vận hành, Kịch bản Tải k6 & Bộ Mẫu hỗ trợ đồng đội
- **[devops/scripts/start-infra.ps1](scripts/start-infra.ps1):** Bật nhanh chỉ phần hạ tầng nền (6 CSDL, Redis, MinIO + `minio-init`, Adminer, Mockoon) cho các bạn Dev code trên máy cá nhân.
- **[devops/scripts/start-sales-https-tunnel.ps1](scripts/start-sales-https-tunnel.ps1):** Mở đường hầm HTTPS có chứng chỉ TLS tin cậy (Cloudflare Quick Tunnel qua Docker) trỏ vào `sales-service:8082` để điện thoại thật kiểm thử luồng ảnh GPLX (P21) qua `SALES_LICENSE_STORAGE_PUBLIC_ORIGIN`.
- **[devops/scripts/smoke-test.ps1](scripts/smoke-test.ps1):** Tự động kiểm tra sức khỏe 11 điểm trên toàn hệ thống (gồm kiểm tra chặn `403` anonymous trên bucket private `mekong-sales-private`) và in bảng PASS/FAIL kèm thời gian phản hồi.
- **[devops/scripts/backup-db.ps1](scripts/backup-db.ps1) & [devops/scripts/restore-db.ps1](scripts/restore-db.ps1):** Sao lưu và khôi phục 1 hoặc cả 6 CSDL PostgreSQL 17, dùng `pg_dump -f` + `docker cp` + `psql -f` để bảo toàn 100% tiếng Việt UTF-8 trên Windows, có tự dọn bản cũ và bước xác nhận `YES` chống ghi đè nhầm.
- **[devops/k6/tc_conc_01_hold_vin.js](k6/tc_conc_01_hold_vin.js):** Kịch bản tải đồng thời 20 luồng ảo (`20 VUs`) giữ cùng 1 mã VIN kiểm chứng chống Race Condition (`EVD_02`: `1 lệnh 2xx` + `19 lệnh 409 Conflict`).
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
| Sales Service | `mekong-sales-service` | `8082` | `http://localhost:8082/health` | Đang hoạt động (`healthy`) |
| Parts Service | `mekong-parts-service` | `8085` | `http://localhost:8085/api/v1/parts/health` | Đang hoạt động (`healthy`) |
| Workshop Service | `mekong-workshop-service` | `8084` | `http://localhost:8084/` | Đang hoạt động (`healthy`) |
| 4 dịch vụ chờ code | `api-gateway`, `identity`, `vehicle`, `finance` | `8080`, `8081`, `8083`, `8086` | Profile `pending` | Sẵn sàng gỡ `pending` khi có code |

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
docker compose -f devops/docker/docker-compose.yml up --build -d
```
*(Nếu bạn là Dev chỉ cần bật **CSDL + Redis + MinIO + Mockoon** để code trên IntelliJ/VS Code mà không cần build Java/AI Docker, chỉ cần chạy):*
```powershell
powershell -ExecutionPolicy Bypass -File .\devops\scripts\start-infra.ps1
```

### Bước 3: Kiểm tra trạng thái container, chạy Smoke Test & Kiểm thử tải k6 (`EVD_02`)
```powershell
docker compose -f devops/docker/docker-compose.yml ps -a
powershell -ExecutionPolicy Bypass -File .\devops\scripts\smoke-test.ps1

# Chạy 1 lệnh k6 kiểm chứng chống trùng VIN trực tiếp trên sales-service (8082):
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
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

## PHẦN 5. HƯỚNG DẪN GHÉP DỊCH VỤ MỚI CHO ĐỒNG ĐỘI (KHI 4 BACKEND CÒN LẠI CODE XONG)

Khi các bạn phụ trách `api-gateway`, `identity-service`, `vehicle-service`, `finance-service` hoàn thiện code:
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

## PHẦN 7. KẾT QUẢ KIỂM CHỨNG THỰC TẾ (CẬP NHẬT 26/11/2026)

- **AI Service (`pytest tests/ -v`):** `10/10 PASSED` (`5.57s`).
- **Backend Java (`mvn -B test`):** `BUILD SUCCESS` trên toàn bộ module hiện hành (`sales-service`, `parts-service`, `workshop-service`, `common-library`).
- **Web Frontend:** `type-check` PASS, `vitest` 11/11 PASS, `build` cả 3 portal PASS.
- **Docker Compose & Container sống thực tế (sau PR #54–#61):** **10/10 container hoạt động ổn định và rất nhẹ** (`postgres`, `database-init` Exited 0 tự nạp sạch 6 CSDL v2 + migrations `001..016` + seed `02_seed_data.sql`, `redis`, `minio`, `mockoon-oem`, `adminer`, `ai-service`, `sales-service`, `parts-service`, `workshop-service` đều `healthy`; `smoke-test.ps1` đạt **10/10 PASS**).
- **Kiểm thử đồng thời `grafana/k6` (`EVD_02` — `TC_CONC_01`):** 20 VUs bắn đồng loạt vào `POST /api/v1/sales/vin-reservations` giữ xe `RKLBB0BE7P0046258` đạt tuyệt đối **1 lệnh `201 Created` + 19 lệnh `409 Conflict` + 0 lỗi 5xx** (`p(95) = 315.04 ms`).
- **Backup & Restore thực tế:** Sao lưu thành công 6/6 CSDL (`mekong_parts` 1.222 KB, tổng 6 file đầy đủ) và khôi phục thành công `mekong_parts` (`RESTORE_EXIT=0`, đủ `6.000` mã phụ tùng nguyên vẹn tiếng Việt UTF-8).
- **GitHub Actions YAML:** Hợp lệ 5/5 workflow (`ai-ci`, `backend-ci`, `frontend-ci`, `parts-ci`, `docker-ci`).
- **Postman Collection Suites:** Chạy đạt **100% PASS** trên toàn bộ dịch vụ sống (`AI` 8/8 + `Sim02` 9/9 + `E2E Sales` 11/11 + `E2E Workshop/Parts` 18/18 + `RBAC` 8/10 nhóm vai trò sống + mục `7.2` & `9.2` trên `sales-service`).
