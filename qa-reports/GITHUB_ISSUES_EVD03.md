# DANH MỤC 12 GITHUB ISSUES LỊCH SỬ ĐÃ KHẮC PHỤC — MINH CHỨNG `EVD_03` (ĐỀ TÀI 16: MEKONG AUTO 3S)

> **Người thực hiện kiểm thử & nghiệm thu:** Mai Xuân Hiển (**SV10 — QA Automation & DevOps**)  
> **Kho mã nguồn:** `https://github.com/Mekong-Auto/Mekong-Auto-Project/issues`  
> **Tổng quan:** Toàn bộ **12/12 Issues (`Closed — QA Verified Fixed`)** đều là các lỗi thực tế do chính SV10 phát hiện trong quá trình kiểm thử độc lập trên Postman (ngày `05/11/2026` cho `workshop-service`, đợt kiểm thử độc lập `ai-service`) và quá trình đóng gói tích hợp Docker Staging (`21/11 – 24/11/2026`). Tất cả đã được các thành viên phụ trách sửa dứt điểm và kiểm thử hồi quy đạt **100% PASS**.

---

## BẢNG TỔNG HỢP 12 ISSUES ĐÃ ĐÓNG & NGHIỆM THU (`EVD_03`)

| STT | Mã Bug | Phân hệ | Mức độ | Tiêu đề lỗi phát hiện | Trạng thái | Đối chiếu khắc phục & Hồi quy |
| :-: | :---: | :---: | :---: | :--- | :---: | :--- |
| 1 | **BUG_AI_01** | `ai-service` | Major | Gửi JSON rỗng `{}` vào `POST /api/ai/lead-score` không báo lỗi mà vẫn trả về `200 OK` | **Closed** | SV09 sửa tại `app/main.py` (`0ff2217`) — Postman `1.4` PASS (`422`) |
| 2 | **BUG_AI_02** | `ai-service` | Major | Hai trường `has_test_drive` và `has_quotation` bị mô hình bỏ qua, không đổi `probability` | **Closed** | SV09 train lại đủ 15 cột (`0ff2217`) — Postman `1.6–1.7` PASS |
| 3 | **BUG_AI_03** | `ai-service` | Minor | Chưa chặn ràng buộc logic khi nhập `budget_min > budget_max` (`900tr > 500tr`) | **Closed** | SV09 thêm `@model_validator` (`0ff2217`) — Postman `1.5` PASS (`422`) |
| 4 | **BUG_WS_01** | `workshop-service` | High | Khách hàng (`ROLE_USER` / `CUSTOMER`) bị chặn `403 Forbidden` khi duyệt/từ chối Báo giá | **Closed** | SV04 mở quyền tại `SecurityConfig.java:72` — Postman `E2E_06.6` PASS |
| 5 | **BUG_WS_02** | `workshop-service` | High | Thiếu `ROLE_FOREMAN_QC` và cho phép Kỹ thuật viên (`TECHNICIAN`) tự chấm `QC Passed` | **Closed** | SV04 thêm `foreman` & chặn `TECHNICIAN` (`SecurityConfig.java:82,141`) — `TC_RBAC_04,05` PASS |
| 6 | **BUG_WS_03** | `workshop-service` | Med-High | Cho phép chuyển Job Card sang `QC_PASSED` & `PAYMENT_PENDING` khi chưa có phiếu QC đạt | **Closed** | SV04 chặn ngay tại `JobCardService.java:198-205` — `TC_RBAC_03` PASS |
| 7 | **BUG_WS_04** | `workshop-service` | Medium | Tạo lịch hẹn (`POST /appointments`) thiếu trường bắt buộc trả về `409` thay vì `400` | **Closed** | SV04 validate sớm tại `AppointmentService.java:51-64` — trả `400` chuẩn |
| 8 | **BUG_WS_05** | `workshop-service` | Low-Med | Cập nhật trạng thái Bảo hành với ID không tồn tại (`99999`) trả về `400` thay vì `404` | **Closed** | SV04 đổi sang `HttpStatus.NOT_FOUND` tại `WarrantyClaimService.java:104` |
| 9 | **BUG_WS_06** | `workshop-service` | High | Khi `JobTask` hoàn thành làm đổi tiền công, báo giá tính lại `grandTotal` nhưng quên tính lại VAT 10% | **Closed** | SV04 sửa `recalculateLaborAndQuotation` tại `JobTaskService.java:158-163` — `TC_FIN_02` khớp 100% |
| 10 | **BUG_WS_07** | `workshop-service` | Low | Tạo phiếu QC với `jobCardId` không tồn tại chưa kiểm tra trả về `404 Not Found` | **Closed** | SV04 kiểm tra `existsById` tại `QcInspectionService.java:28-30` |
| 11 | **BUG_DOCKER_01** | `workshop-service` | Critical | Lỗi khởi động container Docker (`No default constructor found`) khi có 2 constructor thiếu `@Autowired` | **Closed** | SV04 sửa tại **PR #31 (`af25dee`)** & **PR #34 (`20b0045`)** — `smoke-test.ps1` 9/9 PASS |
| 12 | **BUG_DEVOPS_01** | `mockoon-oem` | Major | Cổng giả lập hãng mới có 4 VIN triệu hồi và chứa mã xe 15 ký tự sai chuẩn ISO 17 ký tự | **Closed** | SV10 cập nhật đủ 50 VIN 17 ký tự tại **PR #30 (`0137336`)** — `Sim02 2A.1` PASS |

---

## Mẹo bổ sung ảnh chụp màn hình Postman để điểm báo cáo đạt tối đa

Sau khi chạy lệnh đồng bộ dưới đây, bạn có thể mở các Issue từ `#1` đến `#8` trên giao diện web GitHub, bấm **Edit** và dán (`Ctrl + V`) trực tiếp các tấm ảnh chụp màn hình Postman có sẵn trong file `bug ai-service.docx` và báo cáo `workshop-service` ngày 05/11/2026:

```powershell
# Lệnh cập nhật đè sạch sẽ toàn bộ 12 Issue đã tạo trên GitHub:
powershell -ExecutionPolicy Bypass -File .\devops\scripts\create-github-issues.ps1 -SyncExisting
```
