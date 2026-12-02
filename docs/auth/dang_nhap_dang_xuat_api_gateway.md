# Hướng dẫn Chạy & Tổng quan Đăng nhập / Đăng xuất / API Gateway (Mekong Auto 3S)

Tài liệu này giúp bạn (hoặc bất kỳ ai kéo code về, kể cả AI đọc để tự động chạy) khởi chạy toàn bộ hệ thống **Identity + API Gateway + Frontend Portals + PostgreSQL + Redis** nhanh chóng, không lỗi.

---

## 1. Cách chạy ngay khi kéo code về (Docker)

### Bước 1: Kéo code & chuyển đúng nhánh
```bash
git pull origin test-api
```

### Bước 2: Chạy toàn bộ hệ thống (kèm Customer & Staff Portal)
Từ thư mục gốc dự án:
```bash
docker compose -f devops/docker/docker-compose.yml --profile frontend up -d --build
```
*(Nếu chỉ cần chạy Backend + DB + Redis mà không cần build 2 portal frontend:)*
```bash
docker compose -f devops/docker/docker-compose.yml up -d --build
```

### Bước 3: (Chỉ dùng nếu máy đã có volume PostgreSQL cũ từ trước)
Nếu trước đó bạn từng chạy Docker với hash mẫu cũ, hãy chạy migration cập nhật hash thật cho `MekongAuto@2026` (không tạo DB/bảng/cột mới):
```powershell
Get-Content "Data Mekong-Auto/postgresql/migrations/017_identity_fix_seed_password_hash.sql" -Raw | docker exec -i mekong-postgres-17 sh -c 'psql -U "$POSTGRES_USER" -d mekong_identity'
```
*(Nếu chạy Docker mới tinh lần đầu, `01_identity.sql` đã có sẵn hash thật, không cần chạy thêm bước này.)*

---

## 2. Các URL & Cổng mặc định

| Thành phần | URL | Ghi chú |
| :--- | :--- | :--- |
| **Customer Portal** | `http://localhost:5173/login` | Đăng nhập, Đăng ký (`/register`), Quên MK (`/forgot-password`), Quản lý thiết bị (`/customer/account`) |
| **Staff Portal** | `http://localhost:5174/login` | Đăng nhập nội bộ (10 role nhân sự), tự điều hướng theo role |
| **API Gateway** | `http://localhost:8080` | Cổng vào duy nhất cho mọi API & WebSocket (`/ws-workshop/**`, `/ws/service-progress/**`) |
| **Identity Service** | `http://localhost:8081` | Auth, OTP, Refresh Token Rotation, JWKS (`/.well-known/jwks.json`) |

---

## 3. Tóm tắt kiến trúc & Bảo mật đã hoàn thiện

1. **Xác thực & Phiên (Identity Service)**:
   - Đăng ký khách hàng + xác thực OTP 6 số (`PENDING_VERIFICATION` → `ACTIVE`), quên/đặt lại mật khẩu, đổi mật khẩu (bắt buộc tối thiểu 12 ký tự, 3/4 nhóm ký tự).
   - `identity.security.dev-otp-echo` mặc định `false` (an toàn cho production); profile `dev` (`SPRING_PROFILES_ACTIVE=dev` trong Docker) bật `true` để QA/dev test OTP nhanh.
   - Refresh Token Rotation lưu SHA-256 hash trong Redis, phát hiện dùng lại token cũ (Reuse Detection), khóa tạm thời khi nhập sai mật khẩu 5 lần (`429`).
   - Hỗ trợ quản lý thiết bị (`GET /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/{id}`, `POST /api/v1/auth/logout-all`).

2. **API Gateway (`JwtAuthGatewayFilter`)**:
   - Xác thực JWT RS256 bất đồng bộ (reactive `WebClient` tải JWKS, không block Netty), kiểm tra tức thời Redis (`auth:blacklist:<jti>`, `auth:session_revoked:<sid>`, `auth:user_revoked_before:<userId>`).
   - Tự động xóa header giả mạo (`X-User-Id`, `X-Username`, `X-User-Roles`, `X-User-Permissions`) từ client trước khi inject thông tin user đã xác thực.
   - Route đầy đủ cho Identity, Sales, Vehicle, Workshop (`/api/v1/job-cards/**`), Parts, Finance, AI (`/api/ai/lead-score`), WebSocket (`/ws-workshop/**`, `/ws/service-progress/**`) và CORS qua biến môi trường `GATEWAY_CORS_ALLOWED_ORIGINS`.

3. **Frontend (`@mekong/auth`)**:
   - Không lưu JWT `accessToken` trong `window.localStorage` (chỉ giữ trong bộ nhớ React và khôi phục phiên qua `HttpOnly` refresh cookie).
   - Không điền sẵn mật khẩu mẫu trong form đăng nhập.

---

## 4. Tài liệu đóng gói đi kèm (cho người dùng & AI)

- **Đóng gói toàn bộ CSDL Đăng nhập/Đăng xuất (SQL + Redis + hướng dẫn nạp)**: [csdl_dang_nhap_dang_xuat.md](./csdl_dang_nhap_dang_xuat.md)
- **Danh sách 11 Role & 13 Tài khoản/Mật khẩu mẫu**: [tai_khoan_mk_cho_tung_role.md](./tai_khoan_mk_cho_tung_role.md)
- **Đặc tả chi tiết luồng Customer Auth**: [dang_nhap_dang_xuat_cua_customer.md](./dang_nhap_dang_xuat_cua_customer.md)
