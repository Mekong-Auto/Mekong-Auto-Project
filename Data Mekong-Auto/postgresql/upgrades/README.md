# Nâng cấp Sales legacy v1 lên v2

DB đã là v2 nhưng cần migration mới, tên/SĐT Lead và CHECK VIN MHF: xem [gói bàn giao Lead contact](LEAD_CONTACT_DELIVERY.md). Không dùng đường chuyển đổi v1 cho DB v2.

Đây là đường nâng cấp thủ công, tách khỏi bootstrap tự động. `database-init.sh` chặn schema legacy/unknown trước pha ghi; không tự gọi script upgrade.

## Chuẩn bị và diễn tập

1. Dừng các ứng dụng ghi vào DB. Backup DB và kiểm chứng restore vào PostgreSQL 17 riêng.
2. Xác nhận đúng `mekong_sales` và schema v1 được hỗ trợ. Schema trộn/không tương thích phải được khảo sát riêng.
3. Chạy `sales_v1_to_v2_input_schema.sql` trên bản sao. Điền mapping đã được người phụ trách nghiệp vụ xác minh; không dùng mapping fixture cho dữ liệu thật.
4. Khai báo timezone nguồn trong `migration_input.upgrade_options` hoặc `timestamp_column_tz`. Script từ chối timestamp có dữ liệu mà thiếu timezone; không mặc định giờ địa phương là UTC.
5. Bản sao có contract, chi phí đăng ký hoặc hồ sơ vay phải có mapping tương ứng: Lead/quotation/reservation, phương thức thanh toán, tiền đã thu, trạng thái, actor và PDI. Không suy các giá trị này chỉ để vượt constraint. Thông tin v1 bị thay mô hình được lưu trong `legacy_v1_archive`.
6. Diễn tập toàn script với `ROLLBACK` thay câu `COMMIT` cuối, đối chiếu schema/UUID/tiền/archive trước và sau; sau đó kiểm COMMIT và replay trên bản sao. Khởi động JAR mới với `ddl-auto=validate` và chạy smoke.

Ví dụ thực thi trên bản sao đã chuẩn bị mapping (credential qua môi trường, không ghi mật khẩu vào command):

```powershell
psql -X -w -v ON_ERROR_STOP=1 -d mekong_sales -f "Data Mekong-Auto/postgresql/upgrades/sales_v1_to_v2_input_schema.sql"
# Nạp mapping được xác minh vào migration_input trước khi chạy upgrade.
psql -X -w -v ON_ERROR_STOP=1 -d mekong_sales -f "Data Mekong-Auto/postgresql/upgrades/sales_v1_to_v2.sql"
```

Script giữ khóa bảng và giới hạn lock/statement timeout. Nếu guard lỗi, dừng và kiểm nguyên nhân; không sửa mapping hoặc catalog để ép chạy. Khôi phục sau COMMIT phải theo kế hoạch restore backup, không có script downgrade tự động. Chỉ áp dụng lên DB gốc sau khi duyệt SQL/mapping và bằng chứng diễn tập.

## Kiểm thử tái chạy được

Chạy từ repo bằng PowerShell, cần Docker Linux containers:

```powershell
& ".\Data Mekong-Auto\postgresql\upgrades\test_sales_v1_to_v2.ps1"
& ".\devops\docker\verify-bootstrap.ps1"
```

Hai script dùng container PostgreSQL 17 riêng, không gắn volume DB hiện hữu. Fixture schema v1 trong `fixtures/` chỉ phục vụ kiểm thử. Log/checksum được lưu ngoài repo. Không chạy đồng thời Maven trên cùng `target/`; build Sales bằng JDK 21 trước runtime smoke.

## Danh mục Vehicle

Upgrade này không đổi ID dòng xe/phiên bản và không seed lại Vehicle hoặc Sales. Bộ seed 32 phiên bản cần được kiểm và duyệt riêng trước khi dùng; không chạy seed mới lên DB đã có danh mục vì có ID cũ đã đổi nghĩa. Validation Sales có hỗ trợ VIN `MHF`; constraint DB existing phải khớp trước khi sử dụng.
