# KỊCH BẢN TRÌNH DIỄN & DỰ PHÒNG BẢO VỆ DỰ ÁN — MEKONG AUTO 3S (16/01/2027)

> **Phụ trách vận hành & QA/DevOps:** Mai Xuân Hiển (SV10)  
> **Phương án chính (Primary):** Hệ thống sống trên **Azure Cloud Auto-HTTPS (`*.mekongauto3s.id.vn`)** + **Mobile Android APK / PWA** — gửi link trực tiếp cho Hội đồng vào trải nghiệm.  
> **Phương án dự phòng (Failover < 3 phút):** Cụm **Local Docker Desktop** dựng sẵn trên laptop dự phòng (đã build đầy đủ images & Golden Snapshot offline).

---

## 1. Bản đồ Địa chỉ Trình diễn Chính thức (Azure Live HTTPS)

| Cổng / Hệ thống | Địa chỉ truy cập trực tiếp | Vai trò / Mục đích demo |
| :--- | :--- | :--- |
| **Customer Portal** | `https://mekongauto3s.id.vn` | Khách hàng xem 8 dòng xe, đổi màu, đặt lái thử, đặt hẹn bảo dưỡng, tra cứu VIN/Triệu hồi, mua phụ tùng |
| **Staff Portal** | `https://staff.mekongauto3s.id.vn` | Sales Staff, Sales Manager, Service Advisor, Foreman QC, Warehouse Staff, Vehicle Warehouse, Finance Cashier |
| **Admin Portal** | `https://admin.mekongauto3s.id.vn` | `SYSTEM_ADMIN` (Quản trị tài khoản/Audit Log/Master Data), `GENERAL_MANAGER` (Dashboard 3S Read-Only), `SALES_MANAGER` |
| **Mobile Web PWA** | `https://app.mekongauto3s.id.vn` | Bản web di động cho iOS / trình duyệt (Cố vấn, KTV, Sales) |
| **Mobile Android APK (QR cố định)** | `https://storage.mekongauto3s.id.vn/mekong-downloads/mekong-auto-3s-latest.apk` | Bản cài đặt Android chính thức (`live` mode), có file kiểm tổng `.sha256` đi kèm |
| **API Gateway** | `https://api.mekongauto3s.id.vn/health` | Cổng API tập trung + RS256 JWKS + WebSocket WSS |
| **Grafana Monitoring** | `https://monitor.mekongauto3s.id.vn` | Bảng điều khiển trực tiếp 24 containers, SLA 17 endpoints, CPU/RAM/TPS khi bắn tải k6 *(yêu cầu đăng nhập Admin)* |

*(Tài khoản demo nội bộ tuân thủ bảng [tai_khoan_mk_cho_tung_role.md](../docs/auth/tai_khoan_mk_cho_tung_role.md); không ghi mật khẩu thật vào slide công khai).*

---

## 2. Checklist 24 Giờ Trước Giờ G (`15/01/2027` — T-1)

1. **Đóng băng triển khai (`Freeze`):** Thông báo nhóm **tuyệt đối không merge/push vào `develop`** trong vòng 24 giờ trước bảo vệ để `cd-deploy-dev.yml` không tự khởi động lại container.
2. **Dọn rác & kiểm tra tài nguyên Azure VM:**
   ```bash
   ssh -i ~/.ssh/mekong-dev-key.pem azureuser@mekongauto3s.id.vn "cd /opt/mekong-auto && ./devops/scripts/vm-maintenance.sh --dry-run && df -h / && free -h"
   ```
   - Yêu cầu: Ổ đĩa `/` `< 75%`, RAM `< 80%`, `24/24` containers `healthy`, chứng chỉ TLS còn `> 14 ngày`.
3. **Chụp Golden Snapshot 6/6 Database (Azure + MinIO + Laptop):**
   - Trên GitHub Actions: chạy **`Database Backup & Restore Drill`** → `backup-only` để chốt bản dữ liệu sạch nhất trên Azure VM & MinIO `mekong-backups`.
   - Ghi lại tên thư mục snapshot sạch (ví dụ `20270115-210000`) để khôi phục ngay trong 5–10 giây nếu buổi tổng duyệt làm thay đổi dữ liệu demo.
   - Trên laptop dự phòng Windows: chạy `powershell -ExecutionPolicy Bypass -File .\devops\scripts\backup-db.ps1` và kiểm tra khởi động chạy offline Local Docker (`smoke-test.ps1 -IncludeFrontend`).
4. **Kiểm tra lịch Azure VM (`azure-vm-schedule.yml`):** VM tự bật lúc `06:53` VN sáng `16/01/2027`; mở sẵn tab `Actions -> Azure VM Schedule -> start` phòng trường hợp cần kích hoạt tay sớm hơn.

---

## 3. Checklist Sáng Ngày Bảo vệ (`16/01/2027` — Trước Giờ G 90 Phút)

1. Kiểm tra Azure VM đang ở trạng thái `VM running` và chạy Smoke Test toàn hệ thống:
   ```bash
   ssh -i ~/.ssh/mekong-dev-key.pem azureuser@mekongauto3s.id.vn "cd /opt/mekong-auto && ./devops/scripts/smoke-test-linux.sh --domain mekongauto3s.id.vn"
   ```
2. Nếu cần đưa DB Azure về trạng thái Golden Snapshot sạch:
   ```bash
   ssh -i ~/.ssh/mekong-dev-key.pem azureuser@mekongauto3s.id.vn "cd /opt/mekong-auto && ./devops/scripts/restore-db-linux.sh --stamp <GOLDEN_STAMP> --yes --stop-apps"
   ```
3. Mở sẵn 1 profile trình duyệt riêng (**Profile Demo**, tắt extension thừa, thu phóng `100%`) gồm các tab theo đúng thứ tự trình diễn:
   - Tab 1: `https://mekongauto3s.id.vn` (Customer Portal)
   - Tab 2: `https://staff.mekongauto3s.id.vn` (Staff Portal)
   - Tab 3: `https://admin.mekongauto3s.id.vn` (Admin Portal — `gm.director` / `admin.system`)
   - Tab 4: `https://monitor.mekongauto3s.id.vn` (Grafana `Mekong Auto 3S - System & Containers Overview` + `API Performance & k6 Load Monitor`)
   - Tab 5: GitHub Actions (11 workflows xanh) & GitHub Issues (`EVD_03` — tỷ lệ đóng bug)
   - Cửa sổ riêng: `qa-reports/BangkehoachkiemthuQA.xlsx` + PowerShell đứng sẵn tại root repo.

---

## 4. Kịch bản 3 Tình huống Giả lập Đề tài & Phần Trình diễn SV10

### 4.1. Ba tình huống nghiệp vụ cốt lõi (phối hợp cả nhóm)
1. **Tình huống 1 — Hai tư vấn viên cùng giữ 1 xe (Chống bán trùng VIN):**
   - Demo UI trên Staff Portal (`sales.staff01` & `sales.staff02`) + **SV10 chạy trực tiếp k6 `TC_CONC_01` (20 VUs đồng thời)** chứng minh tuyệt đối đúng **`1 × 201 Created`** và **`19 × 409 Conflict`**, người còn lại được gợi ý xe cùng phiên bản đang về (`INCOMING`).
2. **Tình huống 2 — Vòng đời VIN 360° liền mạch:**
   - Lead (chấm điểm AI `rf-clean-v2`) → Báo giá → Giữ VIN → Cọc (`FINANCE_CASHIER`) → Hợp đồng → Thanh toán đủ + PDI `PASSED` → Bàn giao → Vào xưởng bảo dưỡng → QC → Thanh toán hóa đơn → Tra cứu lịch sử VIN 360° đầy đủ trên Customer/Admin Portal.
3. **Tình huống 3 — Triệu hồi + Backorder + Bảo hành OEM:**
   - Cổng hãng Mockoon OEM phát hành chiến dịch **50 VIN** (`RC-2026-TAKATA-01`, tỷ lệ chuẩn **37 xe đã bán / 13 xe ngoài đại lý** theo migration `052`) → lọc danh sách xe khách đại lý → gửi lời mời → tự gắn hạng mục triệu hồi `0đ` khi tiếp nhận → tạo Backorder đặt hãng khi thiếu phụ tùng (`AIRBAG-MODULE-01`) → nhập kho giữ chỗ riêng cho Job Card → lập Claim gửi hãng duyệt & đối soát tài chính (`EVD_04`).
   - *Lưu ý trình tự demo (`LOW-05` & `D-08`):* Trình chiếu bước lọc tỷ lệ **37/13** trước khi bấm **Sales Delivery Sync** (vì sau khi sync xe `MR2KUAAG2N0056519`, tỷ lệ chuyển tự nhiên thành **38/12** — minh chứng xe mới bàn giao tự khớp chiến dịch triệu hồi). Với luồng lắp phụ kiện trước bàn giao cho xe chưa có trong `customer_vehicles`, gọi `POST /api/v1/services/customer-vehicles` (biển số tạm) trước khi lập Job Card.

### 4.2. Kịch bản Trình diễn Phần SV10 QA / DevOps (3–5 phút)
1. **Kiến trúc & Hạ tầng Azure (`45s`):** Mở Grafana `System & Containers Overview` chỉ trực tiếp **24 containers** đang sống, RAM `~3.4/7.7 GiB`, Disk `25%`, Auto-HTTPS Caddy trên 7 subdomain, ngân sách bổ sung `$0.00`.
2. **Smart CI/CD & DevSecOps (`45s`):** Mở GitHub Actions cho thấy **11 workflows** (Smart Path Detection chống build thừa, DB Migration 2 tầng PG17 + Hibernate validate, Gitleaks + Trivy SARIF, Auto-Rollback khi Smoke Test fail, Mobile APK 1 mã QR).
3. **Live Kiểm thử Đồng thời & Chịu tải (`90s`):**
   - Mở song song Grafana `API Performance & k6 Load Monitor` và chạy `TC_PERF_01` (6 microservices xuyên Gateway) hoặc `TC_CONC_04` (`RUN_MODE=safe`, 60 requests không ghi bẩn DB Azure) → chỉ trực tiếp đường RPS nhảy lên, `0.00%` lỗi, `p(95) < 500 ms`.
   - Mở `qa-reports/evd_01_postman_report.md` & `evd_02_k6_report.md` xác nhận 100% PASS cả 6 bộ Postman & 5 kịch bản k6.
4. **Đối soát Tài chính, Bug Lifecycle & Disaster Recovery (`60s`):**
   - Mở `qa-reports/BangkehoachkiemthuQA.xlsx` (4 sheet: 29 TC, Đối soát tài chính `EVD_04`, 7 định mức Seed, Minh chứng).
   - Mở GitHub Issues (`EVD_03` — >55 issues, tỷ lệ đóng ~90%, gắn nhãn `qa-verified`).
   - Nêu kết quả diễn tập khôi phục 6/6 DB PostgreSQL 17 UTF-8 (`evd_04_backup_restore_report.md`, RTO `5.38 giây`, 100% khớp MD5 tiếng Việt).

---

## 5. Phương án Dự phòng Khẩn cấp (Failover sang Local Docker `< 3 phút`)

Kích hoạt ngay nếu Wi-Fi hội trường mất kết nối, tường lửa chặn subdomain hoặc Azure VM gặp sự cố mạng:

1. **Bước 1 (0–30 giây):** Chuyển sang laptop dự phòng (đã có sẵn toàn bộ Docker images & volume dữ liệu Golden Snapshot).
2. **Bước 2 (30–90 giây):** Khởi chạy cụm Local Docker (không build lại):
   ```powershell
   docker compose -f devops/docker/docker-compose.yml --profile frontend up -d --no-build
   powershell -ExecutionPolicy Bypass -File .\devops\scripts\smoke-test.ps1 -IncludeFrontend
   ```
3. **Bước 3 (90–120 giây):** Mở ngay 3 cổng Web Local:
   - Customer Portal: `http://localhost:5173`
   - Staff Portal: `http://localhost:5174`
   - Admin Portal: `http://localhost:5175`
   - API Gateway / Postman: `http://localhost:8080` (`MekongAuto_Local_Docker.environment.yaml`)
4. **Nếu chỉ mạng hội trường chặn cổng nhưng có 4G:** Phát Hotspot 4G từ điện thoại để tiếp tục demo thẳng trên Azure Live `*.mekongauto3s.id.vn` (băng thông nhẹ, tải tức thì).

---

## 6. Bộ Câu hỏi Phản biện Hội đồng Thường gặp cho SV10 (Q&A Cheat Sheet)

| Câu hỏi Hội đồng có thể hỏi | Trả lời ngắn gọn, bám số liệu thực đo |
| :--- | :--- |
| **1. Làm sao đảm bảo 2 tư vấn viên không giữ trùng 1 VIN khi bấm cùng mili-giây?** | Ở tầng DB dùng ràng buộc duy nhất + khóa giao dịch (Pessimistic Lock / Advisory Lock theo nghiệp vụ từng dịch vụ). SV10 kiểm chứng bằng k6 `TC_CONC_01` (20 VUs đồng thời): kết quả tuyệt đối `1 × 201 Created`, `19 × 409 Conflict`, `0` lỗi `5xx`, `p(95) = 327 ms`. Tương tự cho khoang xưởng (`TC_CONC_02`), phụ tùng POS (`TC_CONC_03`) và thanh toán Finance (`TC_CONC_04`). |
| **2. Bảo mật hệ thống khi mở public lên Internet như thế nào?** | 4 lớp: (1) Chỉ duy nhất Caddy mở cổng `80/443`, toàn bộ DB/Redis/MinIO/Microservice ẩn trên mạng bridge nội bộ; (2) Xác thực RS256 JWT (JWKS xoay khóa công khai, Redis Blacklist khi logout, Refresh Token Reuse Detection) + Same-Origin Proxy chặn foreign `Origin` bằng `403`; (3) MinIO tách bucket riêng tư `mekong-sales-private` (chặn anonymous `403`) cho ảnh GPLX và hợp đồng; (4) DevSecOps Gitleaks + Trivy chạy tự động trên mọi PR. |
| **3. VM Azure 2 vCPU / 8 GB RAM chạy 24 container có chịu tải nổi không?** | Đã đo thực tế bằng k6 `TC_PERF_01` xuyên đủ 6 microservices: ở tải vận hành đại lý 15 VUs liên tục (~95 req/s), toàn bộ 6 dịch vụ đạt 100% SLA (`p95 = 235.5 ms < 500 ms`, `0.00%` lỗi), RAM thực dùng chỉ `3.4 / 7.7 GiB`. Ở tải đột biến 50 VUs không nghỉ, hệ thống vẫn `0.00%` lỗi (không crash/OOM) và đã có phân tích Capacity Planning đề xuất nâng 4 vCPU hoặc bật cache đọc khi mở rộng nhiều đại lý. |
| **4. Nếu deploy bản mới bị lỗi thì có làm sập web demo không?** | Không. `deploy-azure-release.sh` chụp snapshot cấu hình trước khi ghi đè, kiểm tra sức khỏe đủ 15 container cốt lõi + chạy `smoke-test-linux.sh` kiểm tra cả HTTPS/JWT/Prometheus/TLS; nếu bất kỳ bước nào lỗi sẽ tự động rollback cả cấu hình lẫn `IMAGE_TAG` về bản xanh trước đó và gửi email cảnh báo tiếng Việt. |
| **5. Backup PostgreSQL trên Windows/Linux xử lý lỗi font tiếng Việt và mất dữ liệu ra sao?** | Luôn dùng `pg_dump --encoding=UTF8` xuất file trực tiếp trong container rồi nén `.sql.gz` kèm `SHA256SUMS` (tránh pipe `>` PowerShell gây UTF-16LE/BOM), đồng bộ lên MinIO private `mekong-backups`. Đã diễn tập khôi phục song song cả 6/6 DB không gián đoạn: `RTO = 5.38 giây`, khớp 100% số bảng, số dòng và mã băm MD5 tiếng Việt. |
