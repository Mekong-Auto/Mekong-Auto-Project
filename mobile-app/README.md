# Mekong Auto - Mobile Application (SV08)

Ứng dụng di động phục vụ nhân viên hiện trường tại đại lý **Mekong Auto 3S**, bao gồm hai phân hệ chính: **Tư vấn bán hàng (Sales)** và **Cố vấn dịch vụ (Service Advisor)**.

---

## Công nghệ sử dụng (Tech Stack)

- **Framework:** React Native (Expo SDK) + TypeScript
- **Điều hướng (Navigation):** Expo Router (`src/app`)
- **Thiết bị & Phần cứng:** `expo-camera` (Quét mã VIN/Barcode), `expo-image-picker` (Chụp/chọn ảnh hiện trạng xe)
- **Kết nối API & Realtime:** `axios`, `stompjs` (WebSocket)

---

## Các chức năng đã hoàn thành (Completed Features)

### 1. Khởi tạo & Cấu hình cốt lõi

- [X] Khởi tạo cấu trúc dự án chuẩn với Expo Router (`src/app`).
- [X] Cấu hình ẩn Header mặc định trong `_layout.tsx` để tối ưu giao diện toàn màn hình.
- [X] Tích hợp sẵn các thư viện phần cứng và mạng (`expo-camera`, `expo-image-picker`, `axios`, `stompjs`).
- [X] Chạy kiểm thử thành công trên Web, iPhone thật (Expo Go) và Máy ảo Android (`Medium_Phone_API_37.0`).

### 2. Luồng Giao diện Mở đầu & Xác thực (UI/UX Luxury Style) - `src/app/index.tsx`

- [X] **Splash Screen:** Màn hình chờ nhận diện thương hiệu `MekongAuto`.
- [X] **Onboarding Screen:** Màn hình giới thiệu xe sang (*"Discover the Art of Luxury Car"*) kèm nút chuyển tiếp nhanh (*Get Started* / *Skip*).
- [X] **Login Screen:** Giao diện đăng nhập (*"Welcome Back!"*) hỗ trợ ẩn/hiện mật khẩu, kiểm tra thông tin và phân luồng theo vai trò (Role-Based Access Control):
  - Role `CAR_SALES_STAFF`: Dành cho Tư vấn bán hàng.
  - Role `SERVICE_ADVISOR`: Dành cho Cố vấn dịch vụ.

---

## Các chức năng đang phát triển tiếp theo (Todo)

### Phân hệ Tư vấn viên (`CAR_SALES_STAFF`)

- [X] Màn hình Dashboard tra cứu kho xe theo mã VIN.
- [X] Chức năng tạo báo giá nhanh (Quick Quote) và đăng ký lái thử.
- [X] Chức năng khóa giữ xe (Hold VIN) theo thời gian thực.

### Phân hệ Cố vấn dịch vụ (`SERVICE_ADVISOR`)

- [X] Màn hình mở Camera quét mã VIN khi xe vào xưởng.
- [X] Màn hình Checklist tiếp nhận xe kèm chụp ảnh hiện trạng (trầy xước, ODO, nhiên liệu).

---

## Hướng dẫn chạy dự án (How to Run)

1. Di chuyển vào thư mục mobile:
   ```bash
   cd mobile-app

   Cài đặt thư viện (nếu mới clone về):
   npm install

   Khởi động ứng dụng:
   npx expo start

   Nhấn a để mở trên máy ảo Android.
   Nhấn w để mở trên trình duyệt Web.
   Hoặc dùng ứng dụng Expo Go trên điện thoại quét mã QR.
   ```
