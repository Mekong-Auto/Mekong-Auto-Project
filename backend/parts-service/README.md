# Phân Hệ Spare Parts Service - Mekong Auto 3S

Dịch vụ Backend quản lý Phụ tùng, Kho linh kiện, Bán lẻ POS và Cấp phát xưởng dịch vụ.

## Feature 1: Kết nối PostgreSQL thật cho Spare Parts Backend

### 1. Mục tiêu và kết quả
- Kết nối thành công tới cơ sở dữ liệu thật `mekong_parts` trên PostgreSQL 17 (chạy qua Docker Compose).
- Xác minh toàn bộ 8 bảng của phân hệ phụ tùng đã sẵn sàng và ban đầu có đúng **0 bản ghi** (hoàn toàn không có dữ liệu giả / mock data / seed data):
  1. `parts`
  2. `part_inventory`
  3. `job_card_parts`
  4. `parts_purchase_orders`
  5. `parts_po_items`
  6. `part_substitutes`
  7. `part_counter_sales`
  8. `part_counter_sale_items`

### 2. Cấu hình Spring Boot (`application.yml`)
- Cổng dịch vụ: `8085`
- Kết nối cơ sở dữ liệu qua biến môi trường (không hardcode mật khẩu):
  - `SPRING_DATASOURCE_URL`: `jdbc:postgresql://${DB_HOST:localhost}:${DB_PORT:5432}/${DB_NAME:mekong_parts}`
  - `SPRING_DATASOURCE_USERNAME`: `${DB_USER:postgres}`
  - `SPRING_DATASOURCE_PASSWORD`: `${DB_PASSWORD}`
  - `OEM_MOCK_URL`: `${OEM_MOCK_URL:http://localhost:3001}` (Cổng Hãng giả lập Mockoon)
- Cấu hình Hibernate: `ddl-auto: validate` đảm bảo an toàn tuyệt đối, không tự ý can thiệp hoặc thay đổi schema cơ sở dữ liệu.

### 3. Cấu trúc mã nguồn khởi tạo
- `com.mekong.parts.PartsServiceApplication`: Entrypoint ứng dụng Spring Boot 3 / Java 21.
- `com.mekong.parts.common.response.ApiResponse<T>`: Chuẩn hóa envelope JSON phản hồi RESTful.
- `com.mekong.parts.common.exception.GlobalExceptionHandler`: Bắt lỗi tập trung và trả mã HTTP thích hợp.
- `com.mekong.parts.config.CorsConfig`: Cấu hình CORS chặt chẽ, chỉ cho phép các origin phát triển nội bộ (`localhost:3000`, `localhost:5173`, `localhost:5174`).
- `com.mekong.parts.controller.DatabaseHealthController`: Endpoint xác nhận kết nối cơ sở dữ liệu thật `GET /api/v1/parts/health`.

### 4. Chiến lược Phân tách Kiểm thử & CI (Testing & CI Strategy)
Dịch vụ áp dụng chuẩn Maven Lifecycle để phân tách rõ ràng giữa Unit Test và Integration Test:
- **Unit Tests (`*Test.java`):** Chạy thông qua `maven-surefire-plugin` ở pha `test`. Không phụ thuộc vào database bên ngoài, giúp CI chung của dự án (`.github/workflows/backend-ci.yml`) luôn PASS.
  - File: `com.mekong.parts.common.response.ApiResponseUnitTest`.
- **Integration Tests (`*IT.java`):** Chạy thông qua `maven-failsafe-plugin` ở pha `integration-test` / `verify`. Kết nối trực tiếp vào PostgreSQL 17 thật để xác minh schema 8 bảng và 0 bản ghi.
  - File: `com.mekong.parts.PartsDatabaseIntegrationIT`.
- **Dedicated CI Workflow (`.github/workflows/parts-ci.yml`):**
  - Khởi tạo service container `postgres:17-alpine` với mật khẩu riêng biệt cho CI (`parts_ci_secure_2026`).
  - Tự động nạp schema 8 bảng trống từ các file SQL chuẩn của dự án (`00_create_databases.sql`, `05_parts.sql`, `migrations/005_parts.sql`).
  - Thực thi lệnh `mvn clean verify -pl parts-service -am` để kiểm thử toàn diện.

### 5. Hướng dẫn Chạy Kiểm thử ở Môi trường Local
- **Chạy riêng Unit Test (không cần database):**
  ```bash
  mvn -f backend/pom.xml -pl parts-service -am clean test
  ```
- **Chạy toàn bộ Unit Test & Integration Test (yêu cầu PostgreSQL Docker đang chạy):**
  ```bash
  SPRING_DATASOURCE_PASSWORD='MekongAuto2026!Secure' mvn -f backend/pom.xml -pl parts-service -am clean verify
  ```
- **Kiểm tra endpoint sức khỏe cơ sở dữ liệu:**
  ```bash
  curl http://localhost:8085/api/v1/parts/health
  ```
