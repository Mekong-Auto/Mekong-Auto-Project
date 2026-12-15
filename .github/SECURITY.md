# Chính sách Bảo mật (Security Policy) — Mekong Auto 3S

## Báo cáo lỗ hổng bảo mật (Reporting a Vulnerability)

Dự án **Mekong Auto 3S** coi trọng an toàn mã nguồn, dữ liệu và hạ tầng triển khai. Nếu bạn phát hiện lỗ hổng bảo mật hoặc rò rỉ thông tin nhạy cảm:

- **Vui lòng KHÔNG mở GitHub Issue công khai** kèm mã khai thác (PoC) hoặc dữ liệu nhạy cảm.
- Hãy sử dụng tính năng **[Report a vulnerability (Private Vulnerability Reporting)](https://github.com/Mekong-Auto/Mekong-Auto-Project/security/advisories/new)** ngay trong tab **Security** của kho lưu trữ này để gửi báo cáo riêng tư tới nhóm quản trị.
- Nhóm bảo trì (SV01 Tech Lead & SV10 QA/DevOps) sẽ tiếp nhận, đánh giá mức độ ảnh hưởng và phản hồi trong vòng **48 giờ**.

## Các lớp bảo vệ đang áp dụng

1. **Bảo vệ kho mã nguồn (Repository Hardening):**
   - Bật **GitHub Secret Scanning** và **Push Protection** chặn ngay các commit chứa bí mật trước khi lên remote.
   - Bật **Branch Protection** trên `develop` và `main` (yêu cầu Pull Request, ít nhất 1 phê duyệt, chặn force-push và chặn xóa nhánh).
   - Bật **Fork Pull Request Approval** yêu cầu phê duyệt với mọi tài khoản bên ngoài trước khi chạy GitHub Actions.
   - Khóa quyền mặc định `GITHUB_TOKEN` ở mức tối thiểu (`permissions: contents: read`) trên toàn bộ workflow CI.
2. **Kiểm tra DevSecOps tự động (`security-ci.yml` & Dependabot):**
   - Quét bí mật trong lịch sử commit bằng **Gitleaks**.
   - Quét lỗ hổng CVE (`CRITICAL`, `HIGH`) & cấu hình sai bằng **Trivy** và tải báo cáo **SARIF** lên **GitHub Code Scanning**.
   - Theo dõi cảnh báo lỗ hổng thư viện trong tab **Security → Dependabot alerts** (không bật bot tự tạo PR để giữ danh sách PR gọn gàng).
3. **Bảo mật hạ tầng & ứng dụng:**
   - Tách biệt hoàn toàn bí mật thật trong `.env` cục bộ trên máy chủ (đã chặn trong `.gitignore`); `.env.example` chỉ chứa placeholder.
   - Xác thực **JWT RS256** (JWKS) + **Redis Token Blacklist** + **Refresh Token Reuse Detection** + gỡ header nội bộ giả mạo tại API Gateway.
   - Máy chủ triển khai chỉ mở duy nhất cổng `22` (SSH Key only + `fail2ban`), `80`, `443` (Auto-HTTPS Caddy kèm HTTP Security Headers); toàn bộ DB, Redis, MinIO, Prometheus, Grafana và Microservices chạy cô lập trong mạng Docker nội bộ.
   - Bucket nhạy cảm trên MinIO (`mekong-sales-private`, `mekong-backups`) khóa `anonymous = none` (`HTTP 403`).
