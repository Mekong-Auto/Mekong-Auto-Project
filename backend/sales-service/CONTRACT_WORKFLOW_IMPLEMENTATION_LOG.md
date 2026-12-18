# Nhật ký triển khai quy trình hợp đồng

**Ngày:** 18/12/2026  
**Phạm vi:** Luồng kiểm tra, ký và xác minh hợp đồng mua bán trong Mekong Auto.

## Nội dung đã triển khai

- Tách trạng thái quy trình hợp đồng khỏi trạng thái thanh toán/hủy hợp đồng.
- Sale gửi hợp đồng để `SALES_MANAGER` kiểm tra; quản lý có thể duyệt hoặc yêu cầu chỉnh sửa kèm lý do.
- Sau khi được duyệt, Sale tải bản hợp đồng đã ký lên; quản lý tải bản scan để xác minh hoặc yêu cầu nộp lại kèm lý do.
- Chỉ quản lý bán hàng được xác minh chữ ký. Các thao tác và chuyển trạng thái được ghi vào lịch sử quy trình.
- Bản scan chấp nhận PDF/JPG/PNG, giới hạn 10 MiB và được lưu riêng tư trong MinIO. Tải file yêu cầu xác thực qua Sales API.
- Hàng chờ quản lý được đặt trong trang Quản lý Kinh doanh hiện có; không thay đổi sidebar.
- Bản in hiện tại là bản tóm tắt dữ liệu, không phải mẫu hợp đồng pháp lý đã được phê duyệt.

## Trạng thái quy trình

`DRAFT` → `PENDING_REVIEW` → `APPROVED` hoặc `CHANGES_REQUESTED` → `PENDING_SIGNATURE_VERIFICATION` → `VERIFIED`.

Trạng thái ký kết không thay thế `contract_status`, vốn tiếp tục dùng cho thanh toán và hủy giao dịch.

## Cấu hình trước khi triển khai

1. Áp dụng migration `Data Mekong-Auto/postgresql/migrations/029_sales_contract_review_flow.sql` cho cơ sở dữ liệu `mekong_sales`. Hibernate đang dùng `ddl-auto=validate`, không tự chạy migration.
2. Cấu hình quyền MinIO tối thiểu cho prefix `sales/contracts/*`: `PutObject`, `GetObject`, `DeleteObject`.
3. Chỉ bật `SALES_CONTRACT_DOCUMENT_STORAGE_ENABLED=true` sau khi cấu hình xong bucket và credential. Mặc định tính năng lưu file đang tắt.

Chi tiết triển khai và lưu trữ được mô tả trong [CONTRACT_REVIEW_FLOW.md](./CONTRACT_REVIEW_FLOW.md).

## Kiểm tra

- Sales Service: Maven test thành công, **543/543** bài kiểm thử.
- Staff Portal và Admin Portal: build và lint thành công.
- Kiểm thử dịch vụ hợp đồng trên frontend: **2/2** bài kiểm thử thành công.
- `git diff --check`: thành công.

Chưa thực hiện smoke test với cơ sở dữ liệu hoặc MinIO đang chạy thật.
