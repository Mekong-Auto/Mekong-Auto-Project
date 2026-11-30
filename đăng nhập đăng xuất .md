# Thiết kế Hệ thống Đăng nhập & Phân quyền Tách Cổng (Separate Portals)

Tài liệu này mô tả chi tiết cách xây dựng hoàn chỉnh một hệ thống xác thực (Authentication) và phân quyền (Authorization) theo mô hình **tách riêng Cổng Khách hàng và Cổng Nội bộ**.

---

## 1. Tổng quan Kiến trúc (Architecture Overview)

Hệ thống được chia làm 2 cổng truy cập độc lập về giao diện lẫn điểm cuối xác thực (login endpoint), nhưng có thể dùng chung một bảng người dùng (hoặc tách bảng tùy quy mô) ở tầng Database.

| Đặc điểm | Cổng Khách hàng (Customer Portal) | Cổng Nội bộ (Internal / Staff Portal) |
| :--- | :--- | :--- |
| **Đường dẫn (URL)** | `/login`, `/register`, `/forgot-password` | `/portal/login` (hoặc `/admin/login`) |
| **Đối tượng (Roles)** | `CUSTOMER` | `STAFF`, `MANAGER`, `ADMIN` (các role nội bộ) |
| **Tự đăng ký (Register)** | **Có** (Server tự gán cứng role `CUSTOMER`) | **Không** (Do `ADMIN` cấp tài khoản) |
| **Đăng nhập / Đăng xuất** | Có | Có |
| **Quên mật khẩu** | Có (Gửi OTP / Link qua Email) | Có (Hoặc yêu cầu Admin reset tùy chính sách) |
| **Đổi mật khẩu lần đầu** | Không bắt buộc | **Bắt buộc** khi mới được Admin cấp tài khoản |
| **Xử lý sai cổng** | Tài khoản nội bộ đăng nhập ở đây -> Từ chối (`403`) | Tài khoản `CUSTOMER` đăng nhập ở đây -> Từ chối (`403`) |

---

## 2. Thiết kế Cơ sở dữ liệu (Database Schema)

Sử dụng mô hình 1 bảng `users` chung giúp dễ quản lý email duy nhất và tái sử dụng logic JWT, kết hợp bảng `refresh_tokens` để kiểm soát phiên đăng nhập và hỗ trợ đăng xuất triệt để.

### Bảng `users`
| Cột | Kiểu dữ liệu | Mô tả |
| :--- | :--- | :--- |
| `id` | `UUID / BIGINT (PK)` | Mã định danh người dùng |
| `email` | `VARCHAR(255) UNIQUE` | Email đăng nhập (đánh index) |
| `password_hash` | `VARCHAR(255)` | Mật khẩu đã băm bằng **Argon2id** hoặc **BCrypt** |
| `full_name` | `VARCHAR(100)` | Họ và tên |
| `role` | `ENUM / VARCHAR` | `CUSTOMER`, `STAFF`, `MANAGER`, `ADMIN` |
| `status` | `ENUM` | `ACTIVE`, `LOCKED`, `DISABLED`, `PENDING_VERIFICATION` |
| `must_change_password` | `BOOLEAN` | Mặc định `false` với khách, `true` với nhân viên mới tạo |
| `created_by` | `UUID (Nullable)` | ID của Admin đã tạo tài khoản (null nếu khách tự đăng ký) |
| `created_at` | `TIMESTAMP` | Thời gian tạo |
| `updated_at` | `TIMESTAMP` | Thời gian cập nhật |

### Bảng `refresh_tokens`
| Cột | Kiểu dữ liệu | Mô tả |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | Mã phiên |
| `user_id` | `UUID (FK -> users.id)` | Liên kết người dùng |
| `token_hash` | `VARCHAR(255)` | Giá trị băm (SHA-256) của Refresh Token |
| `portal_type` | `ENUM` | `CUSTOMER` hoặc `INTERNAL` |
| `user_agent` | `VARCHAR(255)` | Thiết bị/trình duyệt đăng nhập |
| `ip_address` | `VARCHAR(45)` | Địa chỉ IP |
| `expires_at` | `TIMESTAMP` | Thời điểm hết hạn |
| `revoked_at` | `TIMESTAMP (Nullable)` | Nếu có giá trị -> Token đã bị thu hồi (đã đăng xuất/khóa) |

---

## 3. Thiết kế API Backend (RESTful Endpoints)

### A. Nhóm API Cổng Khách hàng (`/api/auth/customer`)
1. **`POST /api/auth/customer/register`**
   * **Input:** `{ full_name, email, password }`
   * **Xử lý:** Kiểm tra email trùng -> Validate độ mạnh mật khẩu -> Hash mật khẩu -> **Gán cứng `role = 'CUSTOMER'`** ở Server (tuyệt đối không nhận trường `role` từ client) -> Lưu DB -> Gửi email xác thực (nếu có).
2. **`POST /api/auth/customer/login`**
   * **Input:** `{ email, password }`
   * **Xử lý:** Tìm user -> Kiểm tra mật khẩu -> Kiểm tra `user.role === 'CUSTOMER'` (nếu không phải -> trả về `403 Forbidden`) -> Kiểm tra `status === 'ACTIVE'` -> Cấp `Access Token` + `Refresh Token` (lưu `portal_type = 'CUSTOMER'`).

### B. Nhóm API Cổng Nội bộ (`/api/auth/internal`)
1. **`POST /api/auth/internal/login`**
   * **Input:** `{ email, password }`
   * **Xử lý:**
     * Tìm user theo email & kiểm tra mật khẩu.
     * Kiểm tra `user.role !== 'CUSTOMER'` (nếu là khách hàng -> trả về `403 Forbidden` hoặc báo sai tài khoản để tránh lộ thông tin).
     * Kiểm tra `status === 'ACTIVE'` (chặn nhân viên đã nghỉ việc).
     * Nếu `must_change_password === true`: Trả về cờ yêu cầu đổi mật khẩu kèm một token tạm thời (chỉ có quyền gọi API đổi mật khẩu), hoặc cho đăng nhập nhưng ép redirect sang trang `/portal/change-password`.
     * Nếu hợp lệ: Cấp `Access Token` + `Refresh Token` (lưu `portal_type = 'INTERNAL'`).

### C. Nhóm API Quản trị tài khoản (Chỉ `ADMIN` được gọi)
1. **`POST /api/admin/staff`**
   * **Quyền:** Yêu cầu Middleware xác thực `role === 'ADMIN'`.
   * **Input:** `{ full_name, email, role }` (chỉ chấp nhận các role nội bộ, ví dụ `STAFF`, `MANAGER`).
   * **Xử lý:** Tạo mật khẩu ngẫu nhiên mạnh -> Hash -> Lưu user với `must_change_password = true`, `created_by = admin.id` -> Gửi email chứa thông tin đăng nhập (hoặc link đặt mật khẩu lần đầu) cho nhân viên.
2. **`PATCH /api/admin/staff/:id/status`**
   * **Input:** `{ status: 'DISABLED' | 'ACTIVE' }`
   * **Xử lý:** Cập nhật trạng thái user. **Quan trọng:** Nếu chuyển sang `DISABLED` hoặc `LOCKED`, lập tức cập nhật `revoked_at = NOW()` cho toàn bộ `refresh_tokens` của user đó để đá họ ra khỏi hệ thống.

### D. Nhóm API Dùng chung (`/api/auth`)
1. **`POST /api/auth/refresh`**
   * Đọc `Refresh Token` từ `HttpOnly Cookie` -> Kiểm tra trong DB (`revoked_at IS NULL` và chưa hết hạn) -> Kiểm tra `user.status === 'ACTIVE'` -> Cấp `Access Token` mới (khuyến nghị áp dụng **Refresh Token Rotation**: thu hồi token cũ và cấp cặp token mới).
2. **`POST /api/auth/logout`**
   * Đọc `Refresh Token` từ Cookie -> Đánh dấu `revoked_at = NOW()` trong DB -> Xóa Cookie trên trình duyệt.
3. **`GET /api/auth/me`**
   * Kiểm tra `Access Token` -> Trả về thông tin user hiện tại `{ id, full_name, email, role, must_change_password }` để Frontend khôi phục trạng thái khi reload trang.
4. **`POST /api/auth/change-password`**
   * Yêu cầu đã đăng nhập -> Nhập mật khẩu cũ + mật khẩu mới -> Cập nhật `password_hash`, đặt `must_change_password = false` -> Thu hồi các phiên đăng nhập trên thiết bị khác (tùy chọn).
5. **`POST /api/auth/forgot-password` & `POST /api/auth/reset-password`**
   * Gửi mã OTP hoặc token reset có thời hạn ngắn (10-15 phút) qua email.

---

## 4. Luồng hoạt động chi tiết (Key Flows)

### Luồng 1: Nhân viên đăng nhập lần đầu
```text
Admin tạo tài khoản nhân viên (must_change_password = true)
   │
   ▼
Nhân viên nhận email -> Vào /portal/login -> Nhập Email & Mật khẩu tạm
   │
   ▼
Backend xác thực thành công -> Trả về { user: { role: 'STAFF', must_change_password: true } }
   │
   ▼
Frontend phát hiện must_change_password === true -> Ép chuyển hướng sang /portal/first-change-password
   │
   ▼
Nhân viên đổi mật khẩu mới -> Backend đặt must_change_password = false -> Chuyển vào Dashboard nhân viên
```

### Luồng 2: Phân quyền Middleware ở Backend
Mọi API bảo mật đều phải đi qua 2 lớp Middleware:
1. **`authenticate` (Xác thực):** Kiểm tra `Access Token` có hợp lệ và chưa hết hạn không -> Giải mã lấy `{ userId, role }` gắn vào `req.user`.
2. **`authorize(allowedRoles)` (Phân quyền):** Kiểm tra `allowedRoles.includes(req.user.role)`. Nếu không khớp -> trả về `403 Forbidden`.

> **Lưu ý:** Không bao giờ chỉ dựa vào ẩn/hiện nút trên Frontend để phân quyền. Mọi API đều phải kiểm tra Role ở Backend.

---

## 5. Thiết kế Frontend & Bảo vệ Route

### A. Cấu trúc Route đề xuất
* **Nhóm Public (Ai cũng vào được):** `/`, `/products`, ...
* **Nhóm Auth Khách hàng (Chỉ vào khi chưa đăng nhập):** `/login`, `/register`, `/forgot-password`
* **Nhóm Khách hàng (Yêu cầu `role === 'CUSTOMER'`):** `/profile`, `/orders`, `/checkout`
* **Nhóm Auth Nội bộ:** `/portal/login`
* **Nhóm Nội bộ (Yêu cầu `role` thuộc `['STAFF', 'MANAGER', 'ADMIN']`):**
  * `/portal/dashboard` (Chung cho nội bộ)
  * `/portal/orders` (`STAFF`, `MANAGER`, `ADMIN`)
  * `/portal/staff-management` (Chỉ `ADMIN`)

### B. Cách lưu trữ Token an toàn
* **Access Token (thời hạn ngắn, 10 - 15 phút):** Lưu trong bộ nhớ RAM (React State / Zustand / Redux) hoặc `HttpOnly Cookie`. Tránh lưu vào `localStorage` để chống tấn công XSS.
* **Refresh Token (thời hạn dài, 7 - 30 ngày):** Bắt buộc lưu trong **`HttpOnly`, `Secure`, `SameSite=Lax` (hoặc `Strict`) Cookie** do Backend set.

### C. Xử lý Tự động Refresh Token (Interceptor)
* Khi Frontend gọi API bị trả về lỗi `401 Unauthorized` (do Access Token hết hạn):
  1. Interceptor tự động gọi ngầm `POST /api/auth/refresh`.
  2. Nếu thành công -> Nhận Access Token mới và tự động gọi lại request bị lỗi trước đó.
  3. Nếu thất bại (Refresh Token hết hạn hoặc bị Admin khóa) -> Xóa state user và điều hướng về đúng cổng đăng nhập tương ứng (`/login` nếu đang ở trang khách, `/portal/login` nếu đang ở đường dẫn `/portal/*`).

---

## 6. Checklist Bảo mật (Security Checklist)

- [ ] **Không tin dữ liệu Client:** API đăng ký khách hàng luôn tự gán `role = 'CUSTOMER'` ở phía Server.
- [ ] **Thông báo lỗi chung chung:** Khi sai email hoặc sai mật khẩu, chỉ báo *"Email hoặc mật khẩu không chính xác"* để tránh kẻ gian dò tìm email tồn tại.
- [ ] **Chống Brute-Force (Rate Limiting):** Giới hạn số lần đăng nhập sai (ví dụ: tối đa 5 lần / 15 phút theo IP và Email).
- [ ] **Bảo vệ Cổng Nội bộ:** Có thể ẩn đường dẫn cổng nội bộ khỏi công cụ tìm kiếm (`robots.txt`), và bổ sung xác thực 2 lớp (2FA / OTP) cho tài khoản `ADMIN`.
- [ ] **Chống CSRF:** Nếu dùng Cookie để gửi Access Token, cần cấu hình `SameSite` phù hợp kết hợp CSRF Token hoặc kiểm tra `Origin/Referer` header.
- [ ] **Ghi nhật ký (Audit Log):** Lưu lại lịch sử đăng nhập, đổi mật khẩu và các thao tác tạo/khóa tài khoản nhân viên của Admin.

---

## 7. Lộ trình triển khai đề xuất (Roadmap)

1. **Giai đoạn 1 (Nền tảng):** Tạo bảng `users`, `refresh_tokens`; viết script seed sẵn 1 tài khoản `ADMIN` gốc đầu tiên.
2. **Giai đoạn 2 (Backend Auth):** Xây dựng các API `/customer/register`, `/customer/login`, `/internal/login`, `/refresh`, `/logout`, `/me` và Middleware `authenticate` / `authorize`.
3. **Giai đoạn 3 (Quản lý nhân viên):** Xây dựng API tạo nhân viên, đổi trạng thái (khóa/mở), và luồng bắt buộc đổi mật khẩu lần đầu.
4. **Giai đoạn 4 (Frontend):** Dựng 2 trang đăng nhập riêng biệt, cấu hình Axios Interceptor tự refresh token, và viết `ProtectedRoute` kiểm tra Role cho từng nhóm trang.
5. **Giai đoạn 5 (Hoàn thiện & Bảo mật):** Tích hợp gửi Email (xác thực, cấp mật khẩu tạm, quên mật khẩu), thêm Rate Limiting và kiểm thử các kịch bản chéo cổng (khách vào cổng nội bộ và ngược lại).