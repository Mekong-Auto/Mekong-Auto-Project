# Data Mekong-Auto

## PostgreSQL

Bộ script PostgreSQL tương thích giữ nguyên tên 6 database, bảng, cột và các
ràng buộc nghiệp vụ của thiết kế ban đầu nằm trong thư mục `postgresql`.
Docker Compose tự tạo database và chạy các script này qua service
`database-init`.

Các thay đổi mở rộng theo nghiệp vụ nằm trong `postgresql/migrations` và được
Compose áp dụng idempotent sau schema nền. PostgreSQL không hỗ trợ khóa ngoại
giữa các database độc lập; các trường tham chiếu sang service khác như
`model_id`, `job_card_id`, `customer_id` và `reference_id` được kiểm tra ở
tầng service/API thay vì tạo FK xuyên database.

Bộ script PostgreSQL 17 cho hệ thống Mekong Auto 3S.

## Các database

- `mekong_identity`: tài khoản, RBAC và audit log.
- `mekong_sales`: khách hàng, lead, lái thử, báo giá, hợp đồng và giữ VIN.
- `mekong_vehicle`: danh mục phiên bản và kho xe.
- `mekong_workshop`: lịch hẹn, Job Card, 25 khoang, tác vụ và QC.
- `mekong_parts`: danh mục, tồn kho, cấp phát và backorder phụ tùng.
- `mekong_finance`: hóa đơn, giao dịch, bảo hành, triệu hồi và đánh giá.

Các ID liên kết giữa microservice là `UUID`/`VARCHAR(17)` và được kiểm soát ở tầng service; việc tách database giữ đúng ranh giới dữ liệu của microservice.

## Chạy thủ công

```powershell
psql -h localhost -p 5432 -U postgres -d mekong_identity -f postgresql/01_identity.sql
psql -h localhost -p 5432 -U postgres -d mekong_sales -f postgresql/03_sales.sql
psql -h localhost -p 5432 -U postgres -d mekong_vehicle -f postgresql/02_vehicle.sql
psql -h localhost -p 5432 -U postgres -d mekong_workshop -f postgresql/04_workshop.sql
psql -h localhost -p 5432 -U postgres -d mekong_parts -f postgresql/05_parts.sql
psql -h localhost -p 5432 -U postgres -d mekong_finance -f postgresql/06_finance.sql
```

Docker Compose có service `database-init` để tự chạy các script sau khi PostgreSQL sẵn sàng.
