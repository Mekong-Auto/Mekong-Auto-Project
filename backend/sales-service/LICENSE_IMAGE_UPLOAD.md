# Sales Driver's License Image Upload (P21)

## 1. Kiến trúc & Nguyên tắc bảo mật
- Dùng chung hạ tầng MinIO nhưng **bucket private riêng**, **credential riêng**, và **API Sales riêng** (`sales-service`). Không gọi API ảnh của `workshop-service`.
- Không tạo bucket (`makeBucket`) và không đặt `setBucketPolicy` public-read lúc runtime.
- URL bền vững lưu trong DB (`test_drive_appointments.license_image_url`) là URL API Sales có xác thực (dựng từ `sales.license-storage.public-origin`), **không** trả public MinIO URL và **không** lưu presigned URL có thời hạn vào DB.
- `sales.license-storage.public-origin` độc lập với `sales.license-storage.endpoint` (endpoint MinIO nội bộ); không tự ý chuyển `http://` thành `https://` bằng thao tác chuỗi.

## 2. Contract API đã thống nhất với Agent 1
- **Upload (`POST`)**:
  - Endpoint Sales: `POST /api/v1/sales/test-drives/license-images?leadId={leadId}` (`multipart/form-data`, `@RequestParam("leadId")`, `@RequestPart("file")`).
  - Quyền: `CAR_SALES_STAFF`, `SALES_MANAGER` (và ownership theo `leadId`).
  - Định dạng cho phép: `image/jpeg`, `image/png`.
  - Dung lượng tối đa: `<= 5 MiB` (`5242880` bytes), kèm giới hạn kích thước ảnh (`max-pixel-width`, `max-pixel-height`, `max-total-pixels`).
  - Yêu cầu JWT hợp lệ (`Authorization: Bearer <token>`).
  - Trả về `LicenseImageUploadResponse` gồm `imageId`, URL bền vững thuộc `sales.license-storage.public-origin`, `contentType`, `sizeBytes` để mobile gắn vào `licenseImageUrl`.
- **Tải ảnh (`GET`)**:
  - Endpoint Sales: `GET /api/v1/sales/test-drives/license-images/{leadId}/{imageId}`.
  - Quyền: `CAR_SALES_STAFF`, `SALES_MANAGER`, `GENERAL_MANAGER` (và ownership theo `leadId`).
  - **Bắt buộc gửi header `Authorization: Bearer <token>`**; phản hồi có `Cache-Control: no-store` và `X-Content-Type-Options: nosniff`.
  - Stream đọc từ MinIO (`StoredImageContent`) được đóng trong `try-with-resources`/cleanup khi hoàn tất hoặc khi client ngắt kết nối.

## 3. Cấu hình (`sales.features` & `sales.license-storage`)
- Cờ bật/tắt: `sales.features.license-image-storage-enabled` (`SALES_LICENSE_IMAGE_STORAGE_ENABLED`, mặc định `false`). Khi `false`, không khởi tạo `MinioClient` và không kết nối MinIO lúc startup.
- Các biến cấu hình khi bật (`true`):
  - `SALES_LICENSE_STORAGE_ENDPOINT`: endpoint nội bộ tới MinIO (`http://...` hoặc `https://...`).
  - `SALES_LICENSE_STORAGE_BUCKET`: tên bucket private đã được DevOps provision (mặc định `mekong-sales-private`).
  - `SALES_LICENSE_STORAGE_ACCESS_KEY` / `SALES_LICENSE_STORAGE_SECRET_KEY`: credential riêng cho `sales-service` (không dùng `minioadmin`, không log, bị redact trong `toString()`).
  - `SALES_LICENSE_STORAGE_PUBLIC_ORIGIN`: origin HTTPS công khai của Sales (`https://...`).
  - Giới hạn & timeout mặc định: `max-file-bytes=5242880`, `max-pixel-width=8000`, `max-pixel-height=8000`, `max-total-pixels=25000000`, `connect-timeout-ms=3000`, `read-timeout-ms=5000`.

## 4. Yêu cầu DevOps
- Provision sẵn bucket private riêng cho Sales (ví dụ `mekong-sales-private`), **không** bật public-read, **không** yêu cầu public MinIO ra internet.
- Cấp service credential riêng cho `sales-service` với quyền tối thiểu trên prefix `sales/license-images/*` của bucket Sales (`s3:PutObject`, `s3:GetObject`, `s3:ListBucket`); không cấp `s3:CreateBucket` hay `s3:PutBucketPolicy`.
- Cấu hình HTTPS origin công khai (`SALES_LICENSE_STORAGE_PUBLIC_ORIGIN`) với chứng chỉ TLS được thiết bị di động tin cậy (reverse proxy/TLS ngoài phạm vi phase P21).

## 5. Ràng buộc phía Mobile
- Request tạo lịch lái thử phải map đúng các field BE: `leadId`, `vin`, `appointmentDate`, `licenseImageUrl`.
- Response đọc `id`, `vin` và các field chuẩn của `TestDriveResponse`.
- Mobile **không** gửi `customerId` hay `vehicleInventoryId` cho DTO hiện tại.
- Lỗi upload hoặc lỗi đặt lịch **không** fallback sang dữ liệu demo.

## 6. Retention & Xử lý ảnh orphan
- Nếu upload ảnh thành công nhưng đặt lịch lái thử thất bại: mobile giữ `licenseImageUrl` trong state để retry đặt lịch với cùng ảnh đó.
- **Không** cấu hình lifecycle tự xóa mọi object sau 24/72 giờ và **không** tự xóa ảnh đã upload khi request tạo lịch có thể đã commit ở BE nhưng client bị mất response.
- Hiện tại **chưa có** cơ chế auto-cleanup orphan. Đề xuất phase sau: đối chiếu định kỳ giữa danh sách object trong `sales/license-images/*` và tham chiếu `test_drive_appointments.license_image_url` trong DB kèm manifest/grace period an toàn trước khi xóa.

## 7. Những điểm chưa được kiểm chứng trong phase này
- Xác thực JWT thật end-to-end với Identity Service.
- HTTPS trên thiết bị di động thật và độ tin cậy chứng chỉ TLS.
- Kết nối MinIO server thật (unit test chỉ mock `MinioClient`, chưa chạy integration với MinIO thật).
- Cơ chế retention / dọn dẹp orphan thực tế.

## 8. Review backend ngày 29/11/2026

- Technical Lead đã chạy lại `mvn -B -pl sales-service -am test` bằng JDK 21.0.10 sau bản sửa metadata cuối: **415 test, 0 failure, 0 error, 0 skipped; BUILD SUCCESS**.
- Đã đóng lỗi URL managed mã hóa bỏ qua kiểm tra Lead: probe độc lập xác nhận cả URL canonical và biến thể `license-%69mages` khi gắn chéo Lead đều bị từ chối. Regression test bao phủ các biến thể encoded/dot-segment và đường `create`/`patch` trước transaction ghi.
- Metadata `lead-id`/`image-id` của object bắt buộc tồn tại, parse được UUID và khớp IDs yêu cầu; metadata không hợp lệ chặn `openRead` trước khi gọi `getObject`.
- Bằng chứng ngoài repo: `%TEMP%\mekong-p21-final-verification.log`, `%TEMP%\mekong-sales-baselines\phase21\final-review.json` và `%TEMP%\mekong-p21-review-f7_nhc_1\result-after-fix.txt`.
- Phần backend source/test được chấp nhận trong phạm vi đã kiểm tra. Chưa smoke route trên JAR đóng gói, chưa nghiệm thu MinIO thật, HTTPS/JWT từ thiết bị hoặc mobile upload → tạo lịch. Những bước này vẫn cần bằng chứng runtime riêng; không suy từ test mock thành đã sẵn sàng cho mobile.
