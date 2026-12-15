# SỔ TAY VẬN HÀNH, TRIỂN KHAI & KIẾN TRÚC DEVOPS — MEKONG AUTO 3S (ĐỀ TÀI 16)

> **Người phụ trách:** SV10 — QA Automation & DevOps  
> **Phạm vi:** Hạ tầng Docker Staging & Azure Cloud, Smart CI/CD GitHub Actions, DevSecOps (Gitleaks, Trivy, ShellCheck), Observability 2.0 (Prometheus, Grafana, Blackbox Exporter), Disaster Recovery (Backup/Restore/Drill 1 chạm), Bảo trì tự động Azure VM, Phân phối Mobile APK 1 mã QR cố định và Kiểm thử tải k6 / Postman.  
> **Ngân sách hạ tầng bổ sung:** `$0.00` (tối ưu trên Azure VM `Standard_B2as_v2` 8 GiB RAM + 2 GiB Swap).

---

## PHẦN 1. KIẾN TRÚC TỔNG THỂ & HẠ TẦNG AZURE CLOUD (22 CONTAINER)

### 1.1. Mô hình triển khai & bảo mật mạng Azure VM
- **Cổng công khai duy nhất:** Chỉ `mekong-caddy` (`caddy:2.9-alpine`) mở cổng `80/tcp`, `443/tcp`, `443/udp` với chứng chỉ Let's Encrypt Auto-HTTPS; toàn bộ microservice, PostgreSQL 17, Redis, MinIO và Monitoring giao tiếp nội bộ trên mạng Docker bridge riêng.
- **Tách subdomain & Same-Origin Proxy:**
  - `https://mekongauto3s.id.vn` & `https://portal.mekongauto3s.id.vn`: Customer Portal (Nginx non-root `USER 101`, cổng nội bộ `8080`, proxy `/api/v1/*`, `/api/workshop/*`, `/api/public/*` cùng origin).
  - `https://staff.mekongauto3s.id.vn`: Staff Portal (Nginx non-root `USER 101`, cổng nội bộ `8080`).
  - `https://admin.mekongauto3s.id.vn`: Admin Portal cho `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `SALES_MANAGER` (Nginx non-root `USER 101`, cổng nội bộ `8080`, proxy `/api/v1/*` cùng origin).
  - `https://app.mekongauto3s.id.vn`: Mobile Web PWA (`mobile-web`, Nginx non-root `USER 101`, cổng nội bộ `8080`).
  - `https://api.mekongauto3s.id.vn`: API Gateway Spring Cloud (`:8080`, REST + WebSocket `WSS`).
  - `https://storage.mekongauto3s.id.vn`: MinIO Object Storage (chỉ mở `s3:GetObject` cho `mekong-workshop/job-cards/*` và `mekong-downloads/*.apk|*.sha256`; chặn `ListBucket` và khóa private bucket `mekong-sales-private`, `mekong-backups` ở `403`, kèm `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, ẩn `Server` và `X-Powered-By`).
  - `https://monitor.mekongauto3s.id.vn`: Grafana Unified Alerting & Dashboards (bắt buộc đăng nhập, ẩn khỏi anonymous).
- **Container Hardening:**
  - 3 container Frontend/Mobile Web chạy bằng `nginxinc/nginx-unprivileged:1.27-alpine` (`USER 101`, lắng nghe cổng `8080` trong container, ánh xạ `5173:8080` và `5174:8080` khi chạy local).
  - Các container Java 21 (`api-gateway`, `identity-service`, `sales-service`, `parts-service`, `workshop-service`) kế thừa cấu hình chuẩn từ anchor YAML `x-java-common` (`restart: on-failure:5`, `mem_limit: 512m` — riêng Gateway `384m`, `security_opt: ["no-new-privileges:true"]`) mà không ghi đè `environment:` riêng của từng dịch vụ.
  - Bật `security_opt: ["no-new-privileges:true"]` cho toàn bộ các container stateless (7 dịch vụ Java, `ai-service`, `minio`, `minio-init`, `adminer`, `redis`, `mockoon-oem`, `customer-portal`, `staff-portal`, `mobile-web`, `caddy`, `prometheus`, `redis-exporter`, `postgres-exporter`, `grafana`, `blackbox-exporter`). Riêng `postgres`, `database-init` và `cadvisor` giữ quyền theo yêu cầu hệ thống.
  - Bổ sung gói `tzdata` cho cả `sales-service` (Alpine) và `ai-service` (Debian slim) để bảo đảm `TZ=Asia/Ho_Chi_Minh` (`+07`) đồng bộ thời gian trên mọi container.
  - Đặt `ARG`/`ENV` sau bước `RUN npm ci` trong các Dockerfile Frontend/Mobile để tái sử dụng 100% cache `node_modules` giữa `customer-portal` và `staff-portal`.

### 1.2. Bản đồ 22 Container hoạt động & Ngân sách RAM trên Azure VM (`5,584 MiB` = `5.45 GiB`)

| Nhóm | Dịch vụ / Container | Cổng nội bộ | `mem_limit` | Ghi chú |
| :--- | :--- | :---: | :---: | :--- |
| Dữ liệu | `mekong-postgres-17` | `5432` | `768m` | PostgreSQL 17 (6 DB UTF-8) |
| Lưu trữ | `mekong-minio` | `9000` / `9001` | `384m` | Digest cố định, `mekong-downloads` chỉ `GetObject` APK/SHA256 |
| Cache | `mekong-redis` | `6379` | `128m` | Blacklist JWT + session cache |
| Giả lập | `mekong-mockoon-oem` | `3001` | `160m` | 50 VIN triệu hồi 17 ký tự + JWKS |
| AI | `mekong-ai-service` | `8000` | `512m` | FastAPI + scikit-learn 1.7.2, endpoint `/` |
| Backend | `mekong-identity-service` | `8081` | `512m` | JWKS RS256 + Cookie `Secure`/`SameSite` |
| Backend | `mekong-sales-service` | `8082` | `512m` | Sales + AI Scoring + MinIO private |
| Backend | `mekong-workshop-service` | `8084` | `512m` | Workshop + WebSocket + MinIO + OEM |
| Backend | `mekong-parts-service` | `8085` | `512m` | 6.000 phụ tùng + Pessimistic Lock |
| Gateway | `mekong-api-gateway` | `8080` | `384m` | Spring Cloud Gateway |
| Web FE | `mekong-customer-portal` | `8080` | `64m` | Non-root Nginx (`5173:8080` local) |
| Web FE | `mekong-staff-portal` | `8080` | `64m` | Non-root Nginx (`5174:8080` local) |
| Web FE | `mekong-admin-portal` | `8080` | `64m` | Non-root Nginx (`5175:8080` local, `admin.`) |
| Mobile | `mekong-mobile-web` | `8080` | `64m` | Non-root Nginx PWA |
| Edge TLS | `mekong-caddy` | `80` / `443` | `128m` | Reverse Proxy + Auto-HTTPS + Metrics `:2020` |
| Giám sát | `mekong-prometheus` | `9090` | `256m` | Retention 7d / 2GB, `--web.enable-lifecycle` |
| Giám sát | `mekong-grafana` | `3000` | `256m` | Unified Alerting (8 rules) + 3 Dashboards |
| Giám sát | `mekong-cadvisor` | `8080` | `128m` | Tắt `disk,diskIO`, `--housekeeping_interval=30s`, `--storage_duration=1m`, `--enable_load_reader=false` |
| Giám sát | `mekong-node-exporter` | `9100` | `48m` | CPU / RAM / Disk / Network VM |
| Giám sát | `mekong-postgres-exporter` | `9187` | `48m` | Chỉ số kết nối & transaction PostgreSQL 17 |
| Giám sát | `mekong-redis-exporter` | `9121` | `32m` | Chỉ số Redis 7 |
| Giám sát | `mekong-blackbox-exporter` | `9115` | `48m` | SLA probe HTTPS + Internal HTTP + TLS expiry |
| **Tổng** | **22 Container đang chạy** | — | **`5,584 MiB`** | **`5.45 GiB`** / 8 GiB RAM + 2 GiB Swap |

*(Lưu ý: `mekong-adminer` (`128m`) thuộc profile `debug-tools` chỉ bật tạm khi gỡ lỗi DB; `vehicle-service:8083` và `finance-service:8086` thuộc profile `pending` cho tới khi có mã nguồn hoàn chỉnh).*

---

## PHẦN 2. SMART CI/CD & HỢP NHẤT LÕI DEPLOY (`deploy-azure-release.sh`)

### 2.1. Bộ phân loại thay đổi dùng chung (`devops/scripts/detect-changed-services.py`)
- Là nguồn sự thật duy nhất cho cả 6 chế độ (`--mode cd|docker-ci|db-ci|backend-ci|frontend-ci|local-deploy`), kèm `--self-test` kiểm thử đơn vị 10/10 ca.
- **Chống build thừa & chống lỗi `HTTP 429` Maven Central:**
  - `backend-ci.yml`: dùng `fetch-depth: 0` và chỉ chạy `mvn -B clean compile test -pl <modules> -am` cho các module thay đổi (bỏ qua hoàn toàn nếu chỉ sửa `Dockerfile`/`.md`).
  - `docker-ci.yml`: chỉ chạy job `build-images` (`push: false`) khi `github.event_name != 'push'` (tránh build đúp 9–10 image song song với `cd-deploy-dev.yml` lúc merge vào `develop`), đồng thời giới hạn `strategy.max-parallel: 3`.
  - `cd-deploy-dev.yml`: `build-and-push` đặt `max-parallel: 3`; các dịch vụ không đổi được alias manifest tức thì qua `docker buildx imagetools create` ở job `retag-unchanged` (`permissions: packages: write` chỉ cấp riêng cho 2 job cần đẩy image).
  - Toàn bộ workflow đều khai báo `permissions:` tối thiểu ở cấp cao nhất và `timeout-minutes` chống treo job.

### 2.2. Quy trình triển khai chuẩn duy nhất (`devops/scripts/deploy-azure-release.sh`)
Cả **GitHub Actions CD (`--mode ghcr`)** và **Deploy trực tiếp từ máy Windows (`deploy-azure-local.ps1` -> `deploy-azure-remote.sh --mode local-build`)** đều chạy qua cùng một script lõi `deploy-azure-release.sh`:
1. **Chụp snapshot trước khi ghi đè:** Lưu `devops/{caddy,docker,monitoring}` đang chạy (loại trừ `.env` và `backups/`) vào `/tmp/mekong-rollback-cfg-$$` trước khi đồng bộ từ `--stage-dir`.
2. **Bảo mật token GHCR:** Đọc token qua `--ghcr-token-stdin` (từ `stdin`, không truyền qua tham số dòng lệnh, không dùng heredoc đè `stdin`), và luôn `docker logout ghcr.io` trong `trap cleanup EXIT`.
3. **Đồng bộ & kiểm tra SQL:** Chuẩn hóa LF (`sed -i 's/\r$//'`), phân quyền `+x`, tính `.last_sql_checksum` trên `database-init.sh` + `Data Mekong-Auto/postgresql/` (**loại trừ `*/upgrades/*`**) để tự chạy `database-init` khi cấu trúc/seed thay đổi.
4. **Chờ sẵn sàng đầy đủ & tự hồi phục cAdvisor:** Đợi toàn bộ 9 container ứng dụng (bao gồm `mekong-workshop-service`, `mekong-customer-portal`, `mekong-staff-portal`, `mekong-mobile-web`) + 3 container giám sát (`prometheus`, `grafana`, `blackbox-exporter`) đạt `healthy`. Nếu `mekong-cadvisor` đang `unhealthy`, tự động `docker restart mekong-cadvisor` và chờ `healthy`.
5. **Nạp nóng cấu hình & Smoke Test 5 bước:** Reload Caddy, Prometheus (`/-/reload`), Blackbox Exporter (`/-/reload`), Grafana Provisioning API, rồi chạy `smoke-test-linux.sh --domain "$BASE_DOMAIN"`.
6. **Chốt hoặc Rollback nguyên tử:**
   - **PASS:** Ghi `.current_image_tag`, cập nhật `IMAGE_TAG` trong `devops/docker/.env`, gọi `./devops/scripts/vm-maintenance.sh --install-cron` để gắn lịch bảo trì tuần, và dọn image cũ `> 48h`.
   - **FAIL:** Gửi cảnh báo HTML tiếng Việt qua `send-gmail-alert.py`, **khôi phục đồng thời cả thư mục cấu hình từ snapshot lẫn `IMAGE_TAG` về `$PREV_TAG`**, bật lại container và reload cấu hình cũ.

---

## PHẦN 3. OBSERVABILITY 2.0 (BLACKBOX SLA, CẢNH BÁO & DASHBOARD)

- **Blackbox Exporter (`devops/monitoring/blackbox/blackbox.yml`):**
  - `http_2xx`: kiểm tra 6 endpoint HTTPS công khai (`customer-portal-https`, `staff-portal-https`, `mobile-web-https`, `api-gateway-https`, `grafana-https`, `minio-https`) và 7 endpoint nội bộ (`api-gateway`, `identity-service`, `sales-service`, `parts-service`, `ai-service` tại `/`, `mockoon-oem`, `minio`).
  - `http_2xx_or_401`: kiểm tra `workshop-service:8084/` (chấp nhận HTTP `200`/`401`).
- **Prometheus (`devops/monitoring/prometheus/prometheus.yml`):** Đủ 10 job (`prometheus`, `node-exporter`, `cadvisor`, `redis-exporter`, `postgres-exporter`, `caddy`, `blackbox-exporter`, `blackbox-https`, `blackbox-internal`, `blackbox-internal-auth`) phủ 21 target active.
- **Grafana Alerting (8 rules tiếng Việt trong `alert-rules.yml`):**
  1. `mekong-core-container-down`: `< 14` container cốt lõi hoạt động.
  2. `mekong-scrape-target-down`: `up{job!~"blackbox-(https|internal.*)"} < 1` (tránh báo giả hàng loạt từ target probe).
  3. `mekong-vm-ram-high`: RAM Azure VM `> 85%`.
  4. `mekong-vm-disk-high`: Ổ đĩa `/` Azure VM `> 85%`.
  5. `mekong-https-5xx-spike`: Tỷ lệ lỗi HTTP `5xx` qua Caddy `> 5%`.
  6. `mekong-service-endpoint-down`: `probe_success{job=~"blackbox-.*"} < 1` (báo đích danh `{{ $labels.service }}`).
  7. `mekong-tls-cert-expiring`: Chứng chỉ TLS còn `< 14` ngày.
  8. `mekong-postgres-conn-high`: Tỷ lệ kết nối PostgreSQL 17 `> 80%`.
- **3 Grafana Dashboards:** `mekong-overview.json` (hiển thị 21 containers & 7 target hạ tầng), `mekong-sla-services.json` (bảng trạng thái từng service, độ trễ `ms`, đếm ngược TLS, gauge kết nối PostgreSQL, Top CPU/RAM), và dashboard chi tiết hạ tầng đi kèm.

---

## PHẦN 4. DEVSECOPS, SAO LƯU / KHÔI PHỤC (DR) & BẢO TRÌ VM

### 4.1. DevSecOps Gate (`.github/workflows/security-ci.yml`)
- **Gitleaks v8.24.2:** Quét bí mật lộ lọt trên lịch sử commit.
- **Trivy v0.77.0:** Quét lỗ hổng `CRITICAL,HIGH` và cấu hình sai IaC/Dockerfile, xuất SARIF lên GitHub Security Code Scanning.
- **Workflow & Public Safety Audit:** Bắt buộc top-level `permissions:`, cấm `pull_request_target`, cấm nội suy trực tiếp nội dung event không tin cậy vào `run:`, cấm commit `.env` thật.
- **ShellCheck & Format Gate (`docker-ci.yml`):** Kiểm tra `shellcheck -S warning devops/docker/database-init.sh devops/scripts/*.sh`, LF 100%, YAML, JSON (`>= 3` dashboards), `promtool check config`, `blackbox-exporter --config.check`, `caddy validate` và `docker compose config -q` cho cả 6 tổ hợp profile.

### 4.2. Sao lưu, Khôi phục & Diễn tập DR (`backup-db-linux.sh`, `restore-db-linux.sh`, `db-backup.yml`)
- **Backup đêm (`backup-db-linux.sh`):** Chạy `pg_dump --encoding=UTF8 --clean --if-exists --no-owner --no-privileges`, nén `gzip -9`, tạo `SHA256SUMS`, đồng bộ lên bucket private `mekong-backups` trên MinIO (tự tra động `MINIO_NET` & `MINIO_IMG` từ `mekong-minio`), xoay vòng 7 ngày và gửi email cảnh báo khi lỗi.
- **Restore & Diễn tập DR (`restore-db-linux.sh`):**
  - Kiểm tra toàn vẹn `SHA256SUMS` và `gzip -t` trước khi chạm vào database.
  - Chế độ `--drill`: Tạo DB tạm `mekong_drill_<db>_$$`, nạp thử tất cả 6 DB (`table_count >= 5`), kiểm tra dữ liệu & UTF-8 tiếng Việt nhiều byte (`octet_length > char_length`) trên 5 DB có dữ liệu mẫu (`identity`, `sales`, `vehicle`, `workshop`, `parts`; không ép `mekong_finance` vì chưa có seed), sau đó tự xóa sạch DB tạm trong `trap EXIT`.
  - Chế độ khôi phục thật (`--yes [--stop-apps] [--from-minio] [--db <name>]`): Có tùy chọn dừng 4 service Java khi nạp lại và tự bật lại ở `trap EXIT`.
- **1-Click GitHub Actions (`db-backup.yml`):** Chạy tay qua `Actions -> Database Backup & Restore Drill` với 3 lựa chọn: `drill-all`, `backup-only`, `drill-from-minio` (kèm kiểm regex timestamp chống command injection và xuất Artifact báo cáo Markdown).

### 4.3. Bảo trì tuần Azure VM (`devops/scripts/vm-maintenance.sh`)
- Lịch chạy tự động Chủ Nhật `23:00` giờ VN (cài đặt idempotent qua `--install-cron` cuối mỗi lần deploy thành công).
- Dọn BuildKit cache `> 7` ngày (`168h`), dọn dangling image, xóa an toàn các tag `sha-*` cũ theo từng repository bằng `docker image rm "${repo}:${tag}"` (luôn giữ `:develop`, `.current_image_tag`, `IMAGE_TAG` trong `.env` và 2 tag `sha-*` mới nhất), cắt gọn `backup.log` / `maintenance.log` khi `> 5 MiB`, và gửi Báo cáo Sức khỏe Tuần HTML tiếng Việt qua `send-gmail-alert.py`.

---

## PHẦN 5. PHÂN PHỐI MOBILE ANDROID APK & HƯỚNG DẪN CHẠY NHANH

### 5.1. Build & Phát hành APK 1 mã QR cố định (`.github/workflows/mobile-android-apk.yml`)
- Workflow chạy tay với lựa chọn `build_mode` (`demo` | `live`) và `publish_to_minio` (mặc định `false` — chỉ bật khi phát hành bản chính thức).
- Trong workspace CI tự động xóa `mobile-app/.env*` trước `npx expo prebuild` để tránh cờ `EXPO_PUBLIC_USE_MOCK_API=true` ghi đè cấu hình bản `live`; sinh file `.sha256` sạch tên file và upload Artifact trước khi đẩy lên VM.
- Khi `publish_to_minio=true`, script tự copy APK lên MinIO qua mạng nội bộ Docker (`MINIO_NET` tra động) tại địa chỉ cố định:
  - APK: `https://storage.mekongauto3s.id.vn/mekong-downloads/mekong-auto-3s-latest.apk` (`Content-Type: application/vnd.android.package-archive`, `Cache-Control: no-cache`)
  - SHA-256: `https://storage.mekongauto3s.id.vn/mekong-downloads/mekong-auto-3s-latest.apk.sha256`

### 5.2. Các lệnh vận hành thường dùng

**1. Chạy local trên Windows (Docker Desktop):**
```powershell
Copy-Item devops/docker/.env.example devops/docker/.env
docker compose -f devops/docker/docker-compose.yml --profile frontend up --build -d
powershell -ExecutionPolicy Bypass -File .\devops\scripts\smoke-test.ps1 -IncludeFrontend
```

**2. Deploy trực tiếp từ Windows lên Azure VM (`$0.00` Actions minutes):**
```powershell
powershell -ExecutionPolicy Bypass -File .\devops\scripts\deploy-azure-local.ps1 -DryRun
powershell -ExecutionPolicy Bypass -File .\devops\scripts\deploy-azure-local.ps1
```

**3. Kiểm tra sức khỏe & SLA trực tiếp trên Azure VM:**
```bash
cd /opt/mekong-auto
./devops/scripts/smoke-test-linux.sh --domain mekongauto3s.id.vn
./devops/scripts/restore-db-linux.sh --drill --stamp latest
./devops/scripts/vm-maintenance.sh --dry-run
```

**4. Diễn tập kiểm thử tải & tranh chấp k6 (`EVD_02`):**
```powershell
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_02_workshop_intake_slot.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_03_parts_stock_race.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_perf_01_gateway_auth_load.js
```

---

## PHẦN 6. BẢNG KHẮC PHỤC SỰ CỐ NHANH (TROUBLESHOOTING)

| Hiện tượng | Nguyên nhân thường gặp | Hướng xử lý chuẩn |
| :--- | :--- | :--- |
| `mekong-cadvisor` báo `unhealthy` | Quét overlayfs chậm nếu thiếu cờ tắt `disk,diskIO` hoặc lúc vừa khởi động tải cao | Đã tắt `disk,diskIO`, tăng `--housekeeping_interval=30s`; khi deploy, `deploy-azure-release.sh` tự động `docker restart mekong-cadvisor` nếu `unhealthy` |
| Maven Central trả `HTTP 429` khi merge `develop` | `docker-ci.yml` và `cd-deploy-dev.yml` chạy build đúp cùng lúc quá nhiều luồng | `docker-ci.yml` tắt `build-images` khi `push`, cả hai workflow giới hạn `max-parallel: 3` |
| `cd-deploy-dev.yml` báo VM không kết nối được ở khung giờ đêm | Azure VM tự tắt tiết kiệm chi phí từ `00:00` đến `07:00` VN (`azure-vm-schedule.yml`) | Với `push`, image đã đẩy lên GHCR an toàn; bật VM qua `Actions -> Azure VM Schedule -> start` rồi chạy lại `workflow_dispatch` nếu cần deploy ngay |
| Lỗi `CORS` hoặc popup `WWW-Authenticate` trên Portal | Gọi chéo domain hoặc thiếu proxy same-origin | Đảm bảo truy cập đúng subdomain HTTPS qua Caddy; kiểm tra header `Origin` và chạy `smoke-test-linux.sh --domain mekongauto3s.id.vn` |
| Lỗi tiếng Việt mất dấu khi backup/restore trên Windows | Dùng chuyển hướng `>` trên PowerShell thay vì `pg_dump -f` + `docker cp` | Luôn dùng `devops/scripts/backup-db.ps1` và `restore-db.ps1` (hoặc `backup-db-linux.sh` / `restore-db-linux.sh` trên Linux) |

---

## PHẦN 7. LỘ TRÌNH CẢI TIẾN TƯƠNG LAI *(ROADMAP — CHƯA TRIỂN KHAI TRONG ĐỢT NÀY)*

1. **Mở rộng lên 23 container khi `vehicle-service:8083` & `finance-service:8086` hoàn thiện:** Gỡ `profiles: ["pending"]` trong `docker-compose.yml`, bổ sung 2 dịch vụ vào `detect-changed-services.py`, `prometheus.yml` và `smoke-test-linux.sh` (dự kiến ~`6.39 GiB` / 8 GiB RAM + 2 GiB Swap).
2. **Trivy Container Image Scan trong `cd-deploy-dev.yml`:** Quét CVE lớp OS Alpine/Debian ngay sau bước build/push image lên GHCR (xuất SARIF non-blocking, `$0.00`).
3. **Off-VM Cloud Backup (Cloudflare R2 Free 10 GB / Azure Blob):** Đẩy thêm một bản snapshot mã hóa ra ngoài ổ đĩa Azure VM để bảo vệ dữ liệu ngay cả khi hỏng toàn bộ OS disk.
4. **Centralized Logging (Loki + Promtail):** Triển khai tập trung log nếu nâng cấp VM lên `>= 16 GiB` RAM (trên VM 8 GiB hiện tại, Docker `json-file` xoay vòng `10m × 3` là phương án tối ưu nhất về RAM/CPU).
