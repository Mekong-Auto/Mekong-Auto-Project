# BÁO CÁO KẾT QUẢ KIỂM THỬ & NGHIỆM THU (QA REPORT)
**Phân hệ:** Workshop & Warranty Service (`workshop-service` - Quản lý Dịch vụ Xưởng, Triệu hồi & Bảo hành)  
**Nhánh kiểm thử:** `feature/workshop-service` (tích hợp trên `test/integration`)  
**Người phát triển:** Bình (SV04)  
**Cổng dịch vụ:** `8084` | **CSDL:** PostgreSQL 17 (`mekong_workshop`) | **OEM Mock:** `mockoon-oem:3001`  
**Người thực hiện kiểm thử:** Mai Xuân Hiển — SV10 (Kỹ sư QA / DevOps)  
**Ngày hoàn thành:** 13/11/2026  
**Trạng thái nghiệm thu:** **ĐẠT (PASS 100% — 23/23 Unit Tests & 19/19 Kịch bản API Postman)**

---

## 1. Tóm tắt Phạm vi Kiểm thử

Đợt kiểm thử này nghiệm thu toàn diện phân hệ `workshop-service` trên nhánh `feature/workshop-service` dựa trên tài liệu đặc tả `appointment-feature.md` và mã nguồn thực tế:
1. **Kiểm thử tự động (Unit Tests):** Thực thi bộ $23$ bài kiểm thử tự động thuộc $7$ class test kiểm tra tầng Controller, Service và GlobalExceptionHandler.
2. **Kiểm thử tích hợp 6 phân hệ nghiệp vụ cốt lõi & 2 tính năng mở rộng trên Postman (Port `8084`):**
   * **Health Check & Basic Auth:** Kiểm tra trạng thái dịch vụ và cơ chế phân quyền theo vai trò (`ROLE_SERVICE_ADVISOR`, `ROLE_CUSTOMER`, `ROLE_TECHNICIAN`, `ROLE_FOREMAN_QC`, `ROLE_USER`).
   * **Tra cứu triệu hồi OEM (`Recall Check`):** Kết nối sang cổng giả lập hãng (`mockoon-oem:3001`) kiểm tra VIN thuộc diện triệu hồi túi khí Takata và VIN không bị ảnh hưởng.
   * **Quản lý Đặt hẹn (`Appointments`) & Tiếp nhận (`Job Cards`):** Tạo lịch hẹn mới và chuyển đổi tự động từ Appointment sang Job Card (`from-appointment`), tự động kế thừa `vin` và `customerId`.
   * **Điều phối Công việc (`Job Tasks`) & Báo giá Dịch vụ (`Service Quotations`):** Thêm công việc sửa chữa, lập báo giá chi tiết từ danh sách phụ tùng (lưu định dạng `JSONB`), tính toán tự động tiền công, tiền phụ tùng, thuế GTGT ($10\%$) và tổng tiền thanh toán.
   * **Duyệt Báo giá, Nghiệm thu Chất lượng (`QC Inspections`) & Quyết toán (`Checkout`):** Khách hàng duyệt báo giá, hoàn tất công việc, tuân thủ nghiêm ngặt luồng trạng thái (`INTAKE` $\rightarrow$ `QUOTED` $\rightarrow$ `CUSTOMER_APPROVED` $\rightarrow$ `IN_PROGRESS` $\rightarrow$ `QC_PENDING` $\rightarrow$ `QC_PASSED` $\rightarrow$ `PAYMENT_PENDING`), tạo phiếu QC (`JSONB`) và xuất dữ liệu hóa đơn `InvoiceDTO`.
   * **Yêu cầu Bảo hành (`Warranty Claims`):** Kiểm tra tạo yêu cầu bảo hành hợp lệ (`JSONB` minh chứng ảnh) và chặn xe hết hạn bảo hành (`422 Unprocessable Entity`).
   * **Kiểm thử Chặn lỗi Nghiệp vụ & Phân quyền (`400`, `403`, `409`):** Chặn nhảy cóc trạng thái khi chưa có QC đạt, chặn truy cập trái quyền của tài khoản `customer` và chặn mã VIN sai định dạng.
3. **Tuân thủ giới hạn phạm vi MVP:** Không kiểm thử chức năng xác nhận thanh toán và đồng bộ lưu hóa đơn sang `finance-service` (do chưa nằm trong phạm vi MVP hiện tại).

---

## 2. Kết quả Chạy Kiểm thử Tự động (Maven Unit Tests)

Thực thi lệnh `mvn -f backend/pom.xml -pl workshop-service -am test` trên môi trường Java 21:

| STT | Class Kiểm thử | Số lượng `@Test` | Kết quả | Nội dung kiểm thử chính |
| :---: | :--- | :---: | :---: | :--- |
| 1 | `JobCardControllerTest` | $3$ | **PASS** | Kiểm thử REST API Job Card, phân quyền dữ liệu theo `customer` và luồng Checkout |
| 2 | `RecallControllerTest` | $4$ | **PASS** | Kiểm thử API tra cứu triệu hồi `/recalls/check/{vin}` và kiểm soát quyền sở hữu xe của khách hàng |
| 3 | `GlobalExceptionHandlerTest` | $1$ | **PASS** | Kiểm thử chuẩn hóa cấu trúc lỗi JSON `ApiError` (`status`, `message`, `timestamp`) |
| 4 | `AppointmentServiceTest` | $1$ | **PASS** | Kiểm thử tạo lịch hẹn, kiểm tra ràng buộc mã VIN tồn tại và trạng thái `BOOKED` |
| 5 | `JobCardServiceTest` | $5$ | **PASS** | Kiểm thử tạo Job Card từ Appointment, chặn nhảy cóc trạng thái, khóa hoàn tất khi thiếu QC `PASSED` và xuất `InvoiceDTO` |
| 6 | `JobTaskServiceTest` | $4$ | **PASS** | Kiểm thử thêm công việc, cập nhật trạng thái `FINISHED` và tự động tính lại tổng tiền công báo giá |
| 7 | `RecallServiceTest` | $5$ | **PASS** | Kiểm thử tích hợp `RestClient` gọi Mockoon OEM, lọc VIN triệu hồi và xử lý lỗi `502 Bad Gateway` |
| **Tổng** | **7 Test Classes** | **$23$** | **PASS 100%** | **`Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`** |

---

## 3. Kết quả Kiểm thử Tích hợp REST API Thực tế trên Postman (Port `8084`)

*(Toàn bộ 19 ảnh chụp màn hình minh chứng từng bước được đính kèm trong tài liệu `test workshop-service 1.docx`).*

### 3.1. Kiểm tra Trạng thái Dịch vụ & Tra cứu Triệu hồi OEM (`Recall Check`)

| Mã TC | Kịch bản kiểm thử | Method & Endpoint (Basic Auth) | Kết quả thực tế ghi nhận | Đánh giá |
| :---: | :--- | :--- | :--- | :---: |
| **Bài 1** | **Health / Status Check** | `GET /`<br>*(Auth: `advisor`)* | Trả về `200 OK` ($373\text{ ms}$): `{"service": "workshop-service", "status": "UP"}`. | **PASS** |
| **Bài 2A** | **Tra cứu VIN thuộc diện triệu hồi OEM** | `GET /api/v1/services/recalls/check/RL4BZ3CDX00000001`<br>*(Auth: `advisor`)* | Trả về `200 OK` ($353\text{ ms}$): `"recallFound": true`, trả về chiến dịch `"campaignId": "RC-2026-TAKATA-01"`, `"requiredPartCode": "AIRBAG-MODULE-01"`, `"laborHours": 1.5`. | **PASS** |
| **Bài 2B** | **Tra cứu VIN không thuộc diện triệu hồi** | `GET /api/v1/services/recalls/check/RL4BZ3CDX00000002`<br>*(Auth: `advisor`)* | Trả về `200 OK` ($141\text{ ms}$): `"vin": "RL4BZ3CDX00000002"`, `"recallFound": false`, `"campaigns": []`. | **PASS** |

---

### 3.2. Luồng Nghiệp vụ Khép kín: Đặt hẹn $\rightarrow$ Tiếp nhận $\rightarrow$ Công việc $\rightarrow$ Báo giá $\rightarrow$ QC $\rightarrow$ Quyết toán (`Checkout`)

| Mã TC | Kịch bản kiểm thử | Method & Endpoint (Basic Auth) | Kết quả thực tế ghi nhận | Đánh giá |
| :---: | :--- | :--- | :--- | :---: |
| **Bài 3A** | **Tạo lịch hẹn dịch vụ mới (`Appointments`)** | `POST /api/v1/services/appointments`<br>*(Auth: `advisor`)* | Trả về `200 OK` ($404\text{ ms}$). Sinh mã lịch hẹn `"id": "2a60d56d-8ded-4619-bb5d-958af6b3e6eb"` cho xe `RL4BZ3CDX00000001`, khách hàng `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`, `"mileageMilestone": 15000`, `"status": "BOOKED"`. | **PASS** |
| **Bài 3B** | **Chuyển lịch hẹn sang Lệnh sửa chữa (`from-appointment`)** | `POST /api/v1/services/job-cards/from-appointment/2a60d56d-8ded-4619-bb5d-958af6b3e6eb`<br>*(Auth: `advisor`)* | Trả về `201 Created` ($130\text{ ms}$). Tự động lấy `vin` và `customerId` từ lịch hẹn sang Job Card `"id": "e190167d-fac5-4ad8-b3f2-42e446f1e127"`, mã phiếu `"JC-20261113-64A76D0A"`, `"status": "INTAKE"`. | **PASS** |
| **Bài 4A** | **Thêm công việc vào Lệnh sửa chữa (`Job Tasks`)** | `POST /api/v1/services/job-cards/e190167d-.../tasks`<br>*(Auth: `advisor`)* | Trả về `201 Created` ($100\text{ ms}$). Tạo công việc `"id": "33a988d4-55e4-4ec1-a3e9-9e3785e4b0e5"`, `"standardLaborHours": 2.0`, `"hourlyRate": 300000`, `"status": "PENDING"`. | **PASS** |
| **Bài 4B** | **Tạo báo giá chi tiết từ danh sách phụ tùng (`JSONB`)** | `POST /api/v1/services/job-cards/e190167d-.../quotations/details`<br>*(Auth: `advisor`)* | Trả về `200 OK` ($127\text{ ms}$). Tạo báo giá `"id": "11adeb1c-7e8b-4802-a011-f23b6e71552d"`, tính đúng: `"totalLaborCost": 600000.00`, `"totalPartsCost": 1000000.00` ($4 \times 250.000$), `"taxAmount": 160000.00` ($10\%$), **`"grandTotal": 1760000.00`**, `"status": "DRAFT"`. | **PASS** |
| **Bài 4C** | **Khách hàng duyệt báo giá (`Approve Quotation`)** | `PATCH /api/v1/services/quotations/11adeb1c-.../approve`<br>*(Auth: `customer`)* | Trả về `200 OK` ($90\text{ ms}$). Trạng thái báo giá chuyển sang `"status": "APPROVED"`, ghi nhận thời điểm `"customerApprovedAt": "2026-11-13T16:28:23.108998435"`. | **PASS** |
| **Bài 4D** | **Hoàn tất công việc & Tuân thủ tuần tự luồng trạng thái Job Card** | 1. `PATCH .../tasks/33a988d4-.../complete`<br>2. `PATCH .../status?status=QUOTED`<br>3. `PATCH .../status?status=CUSTOMER_APPROVED`<br>4. `PATCH .../status?status=IN_PROGRESS`<br>5. `PATCH .../status?status=QC_PENDING` | Toàn bộ 5 bước đều trả về `200 OK` ($78\text{ ms} - 142\text{ ms}$). Công việc chuyển sang `"FINISHED"` (có `finishedAt`), Job Card đi đúng từng nấc trạng thái đến `"QC_PENDING"`. | **PASS** |
| **Bài 4E** | **Nghiệm thu chất lượng (`QC Inspection`) & Chuyển sang `QC_PASSED`** | 1. `POST .../job-cards/e190167d-.../qc-inspections`<br>2. `PATCH .../status?status=QC_PASSED` | 1. Tạo phiếu QC trả về `201 Created` ($96\text{ ms}$), lưu checklist `JSONB`, `"result": "PASSED"`.<br>2. Cập nhật trạng thái Job Card sang `"QC_PASSED"` trả về `200 OK` ($90\text{ ms}$). | **PASS** |
| **Bài 4F** | **Quyết toán Lệnh sửa chữa (`Checkout` xuất `InvoiceDTO`)** | `POST /api/v1/services/job-cards/e190167d-.../checkout`<br>*(Auth: `advisor`)* | Trả về `200 OK` ($98\text{ ms}$). Xuất hóa đơn tổng hợp: `"invoiceNumber": "SRV-JC-20261113-64A76D0A"`, `"subtotal": 1600000.00`, `"taxAmount": 160000.00`, **`"totalAmount": 1760000.00`**. | **PASS** |

---

### 3.3. Yêu cầu Bảo hành (`Warranty Claims`) & Chặn lỗi Nghiệp vụ / Phân quyền (`400`, `403`, `409`, `422`)

| Mã TC | Kịch bản kiểm thử | Method & Endpoint (Basic Auth) | Kết quả thực tế ghi nhận | Đánh giá |
| :---: | :--- | :--- | :--- | :---: |
| **Bài 5A** | **Tạo yêu cầu bảo hành cho xe còn hạn** | `POST /api/v1/services/warranty-claims`<br>*(VIN: `RL4BZ3CDX00000001`, Auth: `advisor`)* | Trả về `201 Created` ($138\text{ ms}$). Lưu thành công hồ sơ bảo hành `"id": 1`, `"status": "SUBMITTED"`, lưu chuỗi mảng ảnh `evidenceImages` định dạng `JSONB`. | **PASS** |
| **Bài 5B** | **Chặn yêu cầu bảo hành với xe đã hết hạn (`422`)** | `POST /api/v1/services/warranty-claims`<br>*(VIN: `RL4BZ3CDX00000003`, Auth: `advisor`)* | Trả về `422 Unprocessable Entity` ($73\text{ ms}$): `"status": 422`, `"message": "Warranty period has expired for VIN RL4BZ3CDX00000003"`. | **PASS** |
| **Bài 6A** | **Chặn nhảy cóc trạng thái từ `INTAKE` sang `COMPLETED` (`409`)** | `PATCH /api/v1/services/job-cards/44444444-4444-4444-4444-444444444444/status?status=COMPLETED`<br>*(Auth: `advisor`)* | Trả về `409 Conflict` ($73\text{ ms}$): `"status": 409`, `"message": "Invalid job card transition from INTAKE to COMPLETED"`. | **PASS** |
| **Bài 6B** | **Chặn tài khoản `customer` gọi API dành riêng cho Cố vấn/User (`403`)** | `POST /api/v1/services/appointments`<br>*(Auth: `customer`)* | Trả về `403 Forbidden` ($82\text{ ms}$): `"status": 403`, `"error": "Forbidden"`, chặn truy cập trái quyền thành công. | **PASS** |
| **Bài 6C** | **Chặn mã VIN không đủ 17 ký tự chuẩn (`400`)** | `GET /api/v1/services/recalls/check/VIN-SAI-999`<br>*(Auth: `advisor`)* | Trả về `400 Bad Request` ($66\text{ ms}$): `"status": 400`, `"message": "VIN must contain exactly 17 characters"`. | **PASS** |

---

## 4. Kết luận của QA (SV10)

* Toàn bộ **6 phân hệ nghiệp vụ cốt lõi**, tính năng **Tra cứu triệu hồi OEM (`Mockoon :3001`)**, luồng **Quyết toán (`Checkout`)** và **Phân quyền Basic Auth** trên nhánh `feature/workshop-service` đã hoàn thiện đầy đủ, vượt qua **$23/23$ bài Unit Test** và **$19/19$ bước kiểm thử tích hợp trên Postman**.
* Migration `007_workshop_completion.sql` (`JSONB` cho `checklist_items`, `parts_items`, `evidence_images`) và dữ liệu `workshop_seed.sql` tương thích hoàn toàn với PostgreSQL 17.
* **Đề xuất:** Nhánh `feature/workshop-service` **ĐẠT YÊU CẦU NGHIỆM THU 100% (QA PASS)** và sẵn sàng được duyệt (Approve / Merge) vào nhánh phát triển chung của nhóm.