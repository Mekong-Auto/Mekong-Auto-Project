# SỔ TAY VẬN HÀNH, TRIỂN KHAI & KIẾN TRÚC DEVOPS — MEKONG AUTO 3S (ĐỀ TÀI 16)

> **Người phụ trách:** Mai Xuân Hiển (SV10 — QA Automation & DevOps)  
> **Cập nhật chuẩn hóa:** `28/12/2026` (đồng bộ `origin/develop @ a5903c19`, bổ sung `FINANCE_SERVICE_BASE_URL` cho đồng bộ thu chi hộ đăng ký xe của `sales-service`, đủ **24 container hoạt động** và **11 GitHub Actions workflows**).  
> **Phạm vi:** Hạ tầng Docker Staging & Azure Cloud, Smart CI/CD GitHub Actions, DevSecOps (Gitleaks, Trivy, ShellCheck), Observability 2.0 (Prometheus, Grafana, Blackbox Exporter), Disaster Recovery (Backup/Restore/Drill 1 chạm), Bảo trì tự động Azure VM, Phân phối Mobile APK 1 mã QR cố định và Kiểm thử tải k6 / Postman.  
> **Ngân sách hạ tầng bổ sung:** `$0.00` (tối ưu trên Azure VM `Standard_B2ms` / `8 GiB RAM` + `2 GiB Swap`, đo thực tế ngày `26/12/2026`: RAM sử dụng `3.4 GiB / 7.7 GiB`, Disk `/` `15 GiB / 61 GiB` — `25%`).

---

## PHẦN 1. KIẾN TRÚC TỔNG THỂ & HẠ TẦNG AZURE CLOUD (24 CONTAINER)

### 1.1. Mô hình triển khai & bảo mật mạng Azure VM
- **Cổng công khai duy nhất:** Chỉ `mekong-caddy` (`caddy:2.9-alpine`) mở cổng `80/tcp`, `443/tcp`, `443/udp` với chứng chỉ Let's Encrypt Auto-HTTPS; toàn bộ microservice, PostgreSQL 17, Redis, MinIO và Monitoring giao tiếp nội bộ trên mạng Docker bridge riêng (`mekong-net`).
- **Tách subdomain & Same-Origin Proxy:**
  - `https://mekongauto3s.id.vn` & `https://portal.mekongauto3s.id.vn`: Customer Portal (Nginx non-root `USER 101`, cổng nội bộ `8080`, proxy `/api/v1/*`, `/api/workshop/*`, `/api/public/*` cùng origin).
  - `https://staff.mekongauto3s.id.vn`: Staff Portal (Nginx non-root `USER 101`, cổng nội bộ `8080`, proxy `/api/v1/*` cùng origin).
  - `https://admin.mekongauto3s.id.vn`: Admin Portal cho `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `SALES_MANAGER` (Nginx non-root `USER 101`, cổng nội bộ `8080`, proxy `/api/v1/*` cùng origin).
  - `https://app.mekongauto3s.id.vn`: Mobile Web PWA (`mobile-web`, Nginx non-root `USER 101`, cổng nội bộ `8080`).
  - `https://api.mekongauto3s.id.vn`: API Gateway Spring Cloud (`:8080`, REST + WebSocket `WSS`).
  - `https://storage.mekongauto3s.id.vn`: MinIO Object Storage (chỉ mở `s3:GetObject` cho `mekong-workshop/job-cards/*` và `mekong-downloads/*.apk|*.sha256`; chặn `ListBucket` và khóa private bucket `mekong-sales-private` — gồm cả prefix `sales/license-images/*` & `sales/contracts/*` — và `mekong-backups` ở `403`, kèm `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, ẩn `Server` và `X-Powered-By`).
  - `https://monitor.mekongauto3s.id.vn`: Grafana Unified Alerting & Dashboards (bắt buộc đăng nhập, ẩn khỏi anonymous).
- **Container Hardening:**
  - 4 container Frontend/Mobile Web chạy bằng `nginxinc/nginx-unprivileged:1.27-alpine` (`USER 101`, lắng nghe cổng `8080` trong container, ánh xạ `5173:8080`, `5174:8080`, `5175:8080` khi chạy local).
  - Toàn bộ 7 container Java 21 (`api-gateway`, `identity-service`, `sales-service`, `vehicle-service`, `parts-service`, `workshop-service`, `finance-service`) kế thừa cấu hình chuẩn từ anchor YAML `x-java-common` (`restart: on-failure:5`, `security_opt: ["no-new-privileges:true"]`, `JAVA_TOOL_OPTIONS` giới hạn Heap theo `mem_limit`).
  - Bật `security_opt: ["no-new-privileges:true"]` cho toàn bộ container stateless. Riêng `postgres`, `database-init` và `cadvisor` giữ quyền theo yêu cầu hệ thống.
  - Bổ sung gói `tzdata` và `TZ=Asia/Ho_Chi_Minh` (`+07`) đồng bộ thời gian trên mọi container.
  - Đặt `ARG`/`ENV` sau bước `RUN npm ci` trong Dockerfile Frontend/Mobile để tái sử dụng 100% cache `node_modules` giữa 3 web portal.

### 1.2. Bản đồ 24 Container hoạt động & Ngân sách RAM trên Azure VM

| Nhóm | Dịch vụ / Container | Cổng nội bộ | `mem_limit` | Ghi chú |
| :--- | :--- | :---: | :---: | :--- |
| Dữ liệu | `mekong-postgres-17` | `5432` | `768m` | PostgreSQL 17 (6 DB UTF-8, đủ 7 định mức Seed Đề tài 16) |
| Lưu trữ | `mekong-minio` | `9000` / `9001` | `384m` | Digest cố định; `mekong-sales-private` (`license-images/*` & `contracts/*`), `mekong-downloads` APK/SHA256 |
| Cache | `mekong-redis` | `6379` | `128m` | Blacklist JWT + session cache |
| Giả lập | `mekong-mockoon-oem` | `3001` | `256m` | Cổng hãng OEM giả lập (50 VIN triệu hồi 17 ký tự, bảo hành, đặt phụ tùng) |
| AI | `mekong-ai-service` | `8000` | `512m` | FastAPI + scikit-learn 1.7.2 (`rf-clean-v2`, 8 dòng xe) |
| Backend | `mekong-identity-service` | `8081` | `512m` | JWKS RS256, Cookie `Secure`/`SameSite`, Email OTP SMTP |
| Backend | `mekong-sales-service` | `8082` | `512m` | Sales + AI v2 + Vehicle HTTP + Pre-delivery Workshop + MinIO private |
| Backend | `mekong-vehicle-service` | `8083` | `384m` | Kho 300 VIN + PDI + Catalog 8 dòng/32 phiên bản + Commercial Status |
| Backend | `mekong-workshop-service` | `8084` | `640m` | Workshop 25 khoang + WebSocket + MinIO + OEM + Finance + Sales Sync |
| Backend | `mekong-parts-service` | `8085` | `512m` | 6.000 phụ tùng + Pessimistic Lock + Backorder + Analytics WAC/VAT 8% |
| Backend | `mekong-finance-service` | `8086` | `384m` | Hóa đơn, thu tiền Idempotency/Advisory Lock, báo cáo thực thu GM |
| Gateway | `mekong-api-gateway` | `8080` | `384m` | Spring Cloud Gateway + RS256 JWKS + Redis Blacklist |
| Web FE | `mekong-customer-portal` | `8080` | `64m` | Non-root Nginx (`5173:8080` local) |
| Web FE | `mekong-staff-portal` | `8080` | `64m` | Non-root Nginx (`5174:8080` local) |
| Web FE | `mekong-admin-portal` | `8080` | `64m` | Non-root Nginx (`5175:8080` local, `admin.`) |
| Mobile | `mekong-mobile-web` | `8080` | `64m` | Non-root Nginx PWA (`app.`) |
| Edge TLS | `mekong-caddy` | `80` / `443` | `128m` | Reverse Proxy + Auto-HTTPS + Metrics `:2020` |
| Giám sát | `mekong-prometheus` | `9090` | `256m` | Retention 7d / 2GB, `--web.enable-lifecycle`, 10 jobs / 24 targets |
| Giám sát | `mekong-grafana` | `3000` | `256m` | Unified Alerting (8 rules) + 3 Dashboards |
| Giám sát | `mekong-cadvisor` | `8080` | `128m` | Tắt `disk,diskIO`, `--housekeeping_interval=30s`, `--storage_duration=1m` |
| Giám sát | `mekong-node-exporter` | `9100` | `48m` | CPU / RAM / Disk / Network VM |
| Giám sát | `mekong-postgres-exporter` | `9187` | `48m` | Chỉ số kết nối & transaction PostgreSQL 17 |
| Giám sát | `mekong-redis-exporter` | `9121` | `32m` | Chỉ số Redis 7 |
| Giám sát | `mekong-blackbox-exporter` | `9115` | `48m` | SLA probe 7 HTTPS + 10 Internal HTTP + TLS expiry |
| **Tổng** | **24 Container thường trực** | — | **`6,576 MiB` trần** | **Thực đo `26/12/2026`: `3.4 GiB` / `7.7 GiB` RAM + `2 GiB` Swap (dư `4.3 GiB`)** |

*(Ghi chú: `mekong-database-init` và `mekong-minio-init` là init container chạy xong thoát `Exited (0)`; `mekong-adminer` (`128m`) thuộc profile `debug-tools` chỉ bật tạm khi gỡ lỗi DB).*

### 1.3. Ma trận 7 cờ tích hợp & bảo mật quan trọng trong `devops/docker/.env`

| Biến môi trường | Mặc định Compose | Khuyến nghị Azure Live | Tác dụng |
| :--- | :---: | :---: | :--- |
| `SALES_LICENSE_IMAGE_STORAGE_ENABLED` | `false` | `true` | Upload & xem ảnh GPLX lái thử trên bucket riêng tư MinIO (`sales/license-images/*`) |
| `SALES_CONTRACT_DOCUMENT_STORAGE_ENABLED` | `false` | `true` | Upload/tải/xóa tài liệu hợp đồng trên bucket riêng tư MinIO (`sales/contracts/*`) |
| `SALES_WORKSHOP_PRE_DELIVERY_ENABLED` | `false` | `true` | Cho phép Sales gửi & đối soát yêu cầu lắp phụ kiện trước bàn giao sang Workshop |
| `WORKSHOP_SALES_SYNC_ENABLED` | `false` | `true` | Cho phép Workshop đồng bộ xe vừa bàn giao từ Sales (giữ `WORKSHOP_SALES_SYNC_SCHEDULED_ENABLED=false`) |
| `VEHICLE_SALES_STATUS_ENABLED` | `false` | `true` | Hiển thị trạng thái thương mại Sales theo lô VIN trên Vehicle Service |
| `IDENTITY_MAIL_ENABLED` | `false` | `true` | Gửi email OTP thật qua Gmail SMTP cho Đăng ký & Quên mật khẩu |
| `PARTS_SECURITY_ENABLED` | `false` | Chờ đóng `#140` → `true` | Bật Spring Security JWT Resource Server cho `parts-service` sau khi Staff `parts-api.ts` gắn đủ `Bearer` |

---

## PHẦN 2. SMART CI/CD (11 WORKFLOWS) & HỢP NHẤT LÕI DEPLOY (`deploy-azure-release.sh`)

### 2.1. Danh mục 11 GitHub Actions Workflows (`.github/workflows/`)
1. `backend-ci.yml`: Build & Unit Test Maven JDK 21 chọn lọc theo module thay đổi (`-pl <modules> -am`).
2. `parts-ci.yml`: Integration Test `parts-service` với PostgreSQL 17 thật.
3. `ai-ci.yml`: Pytest Python 3.12 cho `ai-service` (`rf-clean-v2`).
4. `frontend-ci.yml`: Type-check, Vitest, Build 3 Web Portals + Mobile Type-check/Test/Expo Web Export.
5. `db-migration-ci.yml`: Cổng 2 tầng (Tier 1 PostgreSQL 17 Upgrade/Fresh/Replay + Tier 2 Hibernate `ddl-auto=validate`).
6. `docker-ci.yml`: ShellCheck, LF, YAML/JSON, `promtool`, `blackbox --config.check`, `caddy validate`, `docker compose config -q` và Smart Image Build (PR).
7. `security-ci.yml`: DevSecOps Gate (Gitleaks v8.24.2, Trivy v0.77.0 SARIF, Workflow Least-Privilege Audit).
8. `cd-deploy-dev.yml`: Smart CD build & push GHCR (`max-parallel: 3`, alias tag cho dịch vụ không đổi) + deploy Azure VM tự rollback.
9. `azure-vm-schedule.yml`: Tự tắt Azure VM lúc `00:07` VN và bật lúc `06:53` VN (idempotent, chống lệch cron).
10. `db-backup.yml`: Chạy tay 1 chạm Backup & Diễn tập Khôi phục DR (`drill-all`, `backup-only`, `drill-from-minio`).
11. `mobile-android-apk.yml`: Build Expo Android APK (`demo` | `live`) và phát hành lên MinIO cố định 1 mã QR.

### 2.2. Bộ phân loại thay đổi dùng chung (`devops/scripts/detect-changed-services.py`)
- Là nguồn sự thật duy nhất cho cả 6 chế độ (`--mode cd|docker-ci|db-ci|backend-ci|frontend-ci|local-deploy`) phủ đủ **12 Docker images** (bao gồm `vehicle-service`, `finance-service`, `admin-portal`, `mobile-web`), kèm `--self-test` kiểm thử đơn vị `10/10` ca.
- **Chống build thừa & chống lỗi `HTTP 429` Maven Central:** `docker-ci.yml` không build đúp image khi `push` vào `develop`; cả `docker-ci.yml` và `cd-deploy-dev.yml` giới hạn `max-parallel: 3`.

### 2.3. Quy trình triển khai chuẩn duy nhất (`devops/scripts/deploy-azure-release.sh`)
Cả **GitHub Actions CD (`--mode ghcr`)** và **Deploy trực tiếp từ Windows (`deploy-azure-local.ps1` → `deploy-azure-remote.sh --mode local-build`)** đều đi qua cùng script lõi `deploy-azure-release.sh`:
1. Chụp snapshot cấu hình sống `devops/{caddy,docker,mockoon,monitoring}` (loại trừ `.env` và `backups/`) trước khi đồng bộ.
2. Đọc token GHCR qua `--ghcr-token-stdin` và luôn `docker logout ghcr.io` trong `trap cleanup EXIT`.
3. Chuẩn hóa LF, tính `.last_sql_checksum` trên `database-init.sh` + `Data Mekong-Auto/postgresql/` (**loại trừ `*/upgrades/*`**) để chỉ chạy `database-init` khi SQL thay đổi.
4. Đợi đủ **12 container ứng dụng + 3 container giám sát** đạt `healthy`; tự phục hồi `mekong-cadvisor` nếu `unhealthy`.
5. Reload nóng Caddy, Prometheus, Blackbox Exporter, Grafana Provisioning API rồi chạy `smoke-test-linux.sh --domain mekongauto3s.id.vn`.
6. **Chốt hoặc Rollback nguyên tử:** PASS → cập nhật `.current_image_tag` & `.env`, cài cron bảo trì tuần; FAIL → gửi cảnh báo Gmail HTML tiếng Việt, khôi phục đồng thời cả cấu hình lẫn `IMAGE_TAG` cũ.

---

## PHẦN 3. OBSERVABILITY 2.0 (BLACKBOX SLA, CẢNH BÁO & DASHBOARD)

- **Blackbox Exporter (`devops/monitoring/blackbox/blackbox.yml`):**
  - `http_2xx`: 7 endpoint HTTPS công khai (`customer-portal`, `staff-portal`, `admin-portal`, `mobile-web`, `api-gateway`, `grafana`, `minio`) và 9 endpoint nội bộ (`api-gateway`, `identity`, `sales`, `vehicle`, `parts`, `finance`, `ai`, `mockoon-oem`, `minio`).
  - `http_2xx_or_401`: `workshop-service:8084/` (chấp nhận HTTP `200`/`401`).
- **Prometheus (`devops/monitoring/prometheus/prometheus.yml`):** Đủ **10 jobs / 24 targets active**.
- **Grafana Alerting (8 rules tiếng Việt trong `alert-rules.yml`):**
  1. `mekong-core-container-down`: `< 17` container cốt lõi hoạt động.
  2. `mekong-scrape-target-down`: `up{job!~"blackbox-(https|internal.*)"} < 1`.
  3. `mekong-vm-ram-high`: RAM Azure VM `> 85%`.
  4. `mekong-vm-disk-high`: Ổ đĩa `/` Azure VM `> 85%`.
  5. `mekong-https-5xx-spike`: Tỷ lệ lỗi HTTP `5xx` qua Caddy `> 5%`.
  6. `mekong-service-endpoint-down`: `probe_success{job=~"blackbox-.*"} < 1` (báo đích danh `{{ $labels.service }}`).
  7. `mekong-tls-cert-expiring`: Chứng chỉ TLS còn `< 14` ngày.
  8. `mekong-postgres-conn-high`: Tỷ lệ kết nối PostgreSQL 17 `> 80%`.
- **3 Grafana Dashboards:** `mekong-overview.json` (Azure VM + 24 containers), `mekong-sla-services.json` (17 endpoint SLA, độ trễ `ms`, đếm ngược TLS, gauge kết nối PostgreSQL), và `mekong-k6-api-perf.json` (Live RPS, p50/p95/p99, CPU đủ 8 microservices Java/Python + DB/Redis/Caddy khi chạy k6).

---

## PHẦN 4. DEVSECOPS, SAO LƯU / KHÔI PHỤC (DR) & BẢO TRÌ VM

### 4.1. DevSecOps Gate (`.github/workflows/security-ci.yml`)
- **Gitleaks v8.24.2:** Quét bí mật lộ lọt trên lịch sử commit.
- **Trivy v0.77.0:** Quét lỗ hổng `CRITICAL,HIGH` và cấu hình sai IaC/Dockerfile, xuất SARIF lên GitHub Security Code Scanning.
- **Workflow & Public Safety Audit:** Bắt buộc top-level `permissions:`, cấm `pull_request_target`, cấm nội suy trực tiếp nội dung event không tin cậy vào `run:`, cấm commit `.env` thật.

### 4.2. Sao lưu, Khôi phục & Diễn tập DR (`backup-db-linux.sh`, `restore-db-linux.sh`, `db-backup.yml`)
- **Backup đêm (`backup-db-linux.sh`):** Chạy `23:30` VN mỗi ngày, `pg_dump --encoding=UTF8 --clean --if-exists --no-owner --no-privileges`, nén `gzip -9`, tạo `SHA256SUMS`, đồng bộ lên bucket private `mekong-backups` trên MinIO, xoay vòng 7 ngày và gửi email cảnh báo khi lỗi.
- **Restore & Diễn tập DR (`restore-db-linux.sh` & `db-backup.yml`):** Kiểm tra `SHA256SUMS` + `gzip -t`, diễn tập `--drill` không gián đoạn vào DB tạm `mekong_drill_*` đối chiếu số bảng & UTF-8 tiếng Việt trên cả 6/6 DB (RTO đo thực tế `5.38 giây`), tự `DROP DATABASE` sạch trong `trap EXIT`.

### 4.3. Bảo trì tuần Azure VM (`devops/scripts/vm-maintenance.sh`)
- Cron tự động Chủ Nhật `23:00` VN: dọn BuildKit cache `> 7` ngày, xóa an toàn tag `sha-*` cũ (luôn giữ `:develop`, `.current_image_tag`, `IMAGE_TAG` và 2 tag mới nhất), cắt log `> 5 MiB` và gửi Báo cáo Sức khỏe Tuần qua Gmail.

---

## PHẦN 5. PHÂN PHỐI MOBILE ANDROID APK & LỆNH VẬN HÀNH NHANH

### 5.1. Phát hành APK 1 mã QR cố định (`.github/workflows/mobile-android-apk.yml`)
- Địa chỉ tải cố định khi chạy `build_mode=live`, `publish_to_minio=true`:
  - APK: `https://storage.mekongauto3s.id.vn/mekong-downloads/mekong-auto-3s-latest.apk`
  - SHA-256: `https://storage.mekongauto3s.id.vn/mekong-downloads/mekong-auto-3s-latest.apk.sha256`

### 5.2. Lệnh vận hành nhanh

```powershell
# 1. Chạy local trên Windows (Docker Desktop — dự phòng bảo vệ):
Copy-Item devops/docker/.env.example devops/docker/.env
docker compose -f devops/docker/docker-compose.yml --profile frontend up --build -d
powershell -ExecutionPolicy Bypass -File .\devops\scripts\smoke-test.ps1 -IncludeFrontend

# 2. Deploy trực tiếp từ Windows lên Azure VM ($0.00 Actions minutes):
powershell -ExecutionPolicy Bypass -File .\devops\scripts\deploy-azure-local.ps1 -DryRun
powershell -ExecutionPolicy Bypass -File .\devops\scripts\deploy-azure-local.ps1

# 3. Kiểm thử tải & tranh chấp k6 (Local Staging):
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_02_workshop_intake_slot.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_03_parts_stock_race.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_04_finance_payment_idempotency.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_perf_01_gateway_auth_load.js
```

```bash
# 4. Kiểm tra sức khỏe, SLA & DR trực tiếp trên Azure VM:
cd /opt/mekong-auto
./devops/scripts/smoke-test-linux.sh --domain mekongauto3s.id.vn
./devops/scripts/restore-db-linux.sh --drill --stamp latest
./devops/scripts/vm-maintenance.sh --dry-run
```

---

## PHẦN 6. BẢNG KHẮC PHỤC SỰ CỐ NHANH (TROUBLESHOOTING)

| Hiện tượng | Nguyên nhân thường gặp | Hướng xử lý chuẩn |
| :--- | :--- | :--- |
| Tính năng mới trên web (upload GPLX/hợp đồng, phụ kiện trước bàn giao, OTP mail) báo `503` | Cờ `*_ENABLED` trong `/opt/mekong-auto/devops/docker/.env` chưa bật `true` hoặc gõ nhầm chính tả | Kiểm tra `.env` trên Azure VM (đúng chữ `true`), `docker compose up -d --no-build --no-deps <service>` và chạy `smoke-test-linux.sh` |
| `mekong-cadvisor` báo `unhealthy` | Quét overlayfs chậm lúc tải cao | Đã tắt `disk,diskIO`; `deploy-azure-release.sh` tự động restart `mekong-cadvisor` khi `unhealthy` |
| `cd-deploy-dev.yml` báo VM không kết nối được ban đêm | Azure VM tự tắt tiết kiệm chi phí `00:07–06:53` VN (`azure-vm-schedule.yml`) | Bật VM qua `Actions -> Azure VM Schedule -> start` rồi chạy lại deploy khi cần |
| Lỗi tiếng Việt mất dấu khi backup/restore trên Windows | Dùng chuyển hướng `>` trên PowerShell thay vì `pg_dump -f` + `docker cp` | Luôn dùng `devops/scripts/backup-db.ps1` và `restore-db.ps1` |
| Cần kịch bản bảo vệ & chuyển sang Local Docker dự phòng | Mất mạng hội trường hoặc sự cố Azure phút chót | Thực hiện đúng quy trình Failover `< 3 phút` trong `devops/DEFENSE_RUNBOOK.md` |

---

## PHẦN 7. ĐỊNH HƯỚNG MỞ RỘNG SAU BẢO VỆ (PRODUCTION ROADMAP)

1. **Nâng cấu hình VM cho quy mô nhiều đại lý:** Khi tải đột biến `50 VUs` không nghỉ, VM 2 vCPU bắt đầu bão hòa CPU ở `workshop-service` (`p95 ~3.7s`, 0% lỗi). Mở rộng lên `4 vCPU` (`Standard_B4ms`) hoặc bật Redis cache đọc cho `/service-bays` và `/parts`.
2. **Off-VM Cloud Backup:** Đẩy thêm bản snapshot mã hóa sang Cloudflare R2 / Azure Blob Storage để bảo vệ ngay cả khi hỏng OS disk VM.
3. **Centralized Logging (Loki + Promtail):** Triển khai tập trung log khi nâng RAM VM lên `>= 16 GiB`.
