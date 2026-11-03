# Phân hệ Workshop Service - Quản lý Dịch vụ & Bảo hành

- **Người thực hiện:** Bình (SV04)
- **Nhánh Git:** `feature/workshop-service`
- **Cổng chạy Docker/Local:** `8084`
- **Công nghệ:** Java 21, Spring Boot, PostgreSQL (Database: `mekong_workshop`), Dockerized.

---

## 1. Trạng thái phát triển & Chức năng đã hoàn thiện

Đã triển khai hoàn chỉnh 6 phân hệ cốt lõi với logic nghiệp vụ, tính toán tài chính và chuyển đổi trạng thái:

1. **Appointments (Đặt hẹn):** Tạo mới, truy vấn danh sách, lọc theo mã VIN xe.
2. **Job Cards (Lệnh sửa chữa):** Tạo mới trực tiếp hoặc chuyển đổi từ Appointment, cập nhật trạng thái (`INTAKE` -> `IN_PROGRESS` -> `COMPLETED`...).
3. **Job Tasks (Công việc sửa chữa):** Thêm công việc vào Job Card, cập nhật trạng thái (`PENDING` -> `IN_PROGRESS` -> `FINISHED`), tính tiền công labor rate.
4. **Service Quotations (Báo giá dịch vụ):** Tự động tính toán tổng tiền công, tiền phụ tùng, thuế VAT và tổng thanh toán (`grandTotal`); hỗ trợ duyệt báo giá (`approve`).
5. **QC Inspections (Kiểm tra chất lượng):** Ghi nhận kết quả QC (`PASSED`/`FAILED`), checklist items và lý do lỗi.
6. **Warranty Claims (Yêu cầu bảo hành):** Tạo yêu cầu bảo hành theo xe (VIN) và cập nhật trạng thái xử lý.

---

## 2. Hướng dẫn khởi chạy & Kiểm tra (Test)

### Bước 1: Khởi động Service qua Docker
Từ thư mục gốc dự án, di chuyển vào thư mục docker và khởi chạy container:
```bash
cd devops/docker
docker compose up -d postgres database-init
docker compose build workshop-service
docker compose up -d workshop-service
```

### Bước 2: Kiểm tra trạng thái Service
Truy cập:

```text
GET http://localhost:8084/
```

Kết quả mong đợi:

```json
{
  "service": "workshop-service",
  "status": "UP"
}
```

### Bước 3: Kiểm tra các phân hệ đã triển khai

- `POST/GET /api/v1/services/appointments`
- `POST/GET /api/v1/services/job-cards`
- `GET /api/v1/services/job-cards/{id}`
- `PATCH /api/v1/services/job-cards/{id}/status`
- `POST/GET /api/v1/services/job-cards/{jobCardId}/tasks`
- `PATCH /api/v1/services/job-cards/{jobCardId}/tasks/{taskId}/status`
- `PATCH /api/v1/services/job-cards/{jobCardId}/tasks/{taskId}/complete`
- `POST/GET /api/v1/services/job-cards/{jobCardId}/quotations`
- `PATCH /api/v1/services/quotations/{quotationId}/approve`
- `POST/GET /api/v1/services/job-cards/{jobCardId}/qc-inspections`
- `POST/GET/PATCH /api/v1/services/warranty-claims/{id}/status`

### Bước 4: Kiểm tra chuyển trạng thái

#### Job Card
- Các trạng thái hợp lệ: `INTAKE`, `QUOTED`, `CUSTOMER_APPROVED`, `IN_PROGRESS`, `QC_PENDING`, `QC_PASSED`, `PAYMENT_PENDING`, `COMPLETED`, `CLOSED`.
- Trạng thái mặc định khi tạo mới: `INTAKE`.
- Khi chuyển sang `COMPLETED` hoặc `CLOSED`, hệ thống tự động cập nhật `endTime`.
- Trạng thái không thuộc danh sách hợp lệ sẽ trả `400 Bad Request`.

#### Job Task
- Các trạng thái hợp lệ: `PENDING`, `DISPATCHED`, `IN_PROGRESS`, `PAUSED`, `FINISHED`.
- Frontend có thể gửi `COMPLETED`; backend sẽ ánh xạ thành `FINISHED`.
- Khi chuyển sang `IN_PROGRESS`, hệ thống tự động cập nhật `startedAt` nếu chưa có.
- Khi chuyển sang `FINISHED`, hệ thống tự động cập nhật `finishedAt`.
- Endpoint hoàn thành công việc:

```text
PATCH /api/v1/services/job-cards/{jobCardId}/tasks/{taskId}/complete
```

- Task không thuộc Job Card trong đường dẫn sẽ trả `400 Bad Request`.

#### Service Quotation
- Báo giá mới mặc định là `DRAFT`.
- Báo giá chỉ được duyệt khi trạng thái là `DRAFT`, `SENT_TO_CUSTOMER` hoặc `PARTIALLY_APPROVED`.
- Sau khi duyệt thành công, trạng thái chuyển thành `APPROVED` và `customerApprovedAt` được cập nhật.
- Không được duyệt lại báo giá đã `APPROVED`; API trả `409 Conflict`.

---

## 3. Kết quả kiểm tra đã thực hiện

- Maven `clean test`: build thành công.
- Docker image `workshop-service`: build thành công.
- Container `mekong-workshop-service`: chạy thành công trên cổng `8084`.
- PostgreSQL database `mekong_workshop`: kết nối thành công.
- Các endpoint GET của Appointment, Job Card, Job Task, Quotation, QC Inspection và Warranty Claim: trả `200 OK`.
- API tạo và duyệt báo giá, hoàn thành Job Task: hoạt động thành công.
- Các case trạng thái không hợp lệ, duyệt lại báo giá và Task thuộc sai Job Card: được backend xử lý bằng mã lỗi tương ứng.