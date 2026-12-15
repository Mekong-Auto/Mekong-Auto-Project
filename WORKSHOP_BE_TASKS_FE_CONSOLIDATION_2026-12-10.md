# Workshop BE — nối nốt API FE bỏ ngỏ (10/12/2026)

Phạm vi: chỉ FE (Staff Portal + Customer Portal + `@mekong/api-client`). Không sửa backend.
Đợt này KHÔNG chạy build/test theo quy định người dùng ("chỉ test khi được kêu"); các mục dưới đây là mô tả thay đổi + khoảng trống BE cần xử lý, chưa có bằng chứng runtime.

## 1. API BE đã được FE dùng lại

| Endpoint | Màn hình | Ghi chú |
| --- | --- | --- |
| `GET /customers?phone=&name=&page=&size=` | `staff-portal/src/shared/components/customer-picker.tsx` | Tra khách theo SĐT (chỉ ký tự số) hoặc tên; kết quả bấm chọn điền `customerId/fullName/phone`. |
| `POST /customers/counter` | cùng file | Tạo khách mới tại quầy (idempotent theo SĐT); trả `customerId` để dùng cho walk-in/đặt lịch. |
| `POST /customer-vehicles` | `staff-portal/src/pages/service/AppointmentsPage.tsx` (modal Đặt lịch mới) | Khi tra VIN ra 404 và đã chọn khách, hiện form tạo hồ sơ xe (biển số, mã model thuộc 8 mã hỗ trợ, hãng, dòng, năm SX, km). |
| `POST /appointments/{id}/remind` | `AppointmentsPage.tsx` (nút “Ghi nhắc”, panel “Cần nhắc”, drawer) | Modal chọn kênh PHONE/SMS/ZALO + kết quả CONFIRMED/NO_ANSWER/CALLBACK_LATER/WRONG_NUMBER + ghi chú ≤1000; sau khi lưu refetch danh sách. |
| `PATCH /job-cards/{jobCardId}/tasks/{taskId}/approval` | `customer-portal/src/pages/RepairTrackingPage.tsx` | Khách duyệt/từ chối hạng mục `PENDING_APPROVAL`; từ chối bắt buộc lý do trước khi gửi. |

FE đọc thêm các trường DTO trước đây bị bỏ qua:

- `StaffAppointment`: `noShowGraceMinutes` (thay hằng 15 phút), `arrivalToleranceMinutes`, `lastRemindedAt`, `lastRemindedBy`, `lastReminderResult`, `reminderCount`, `reminderDue`.
- `JobTask`: `approvalStatus`, `notes`.

Đã xoá module nhắc tạm localStorage `staff-portal/src/pages/service/appointment-reminders.ts` — trạng thái nhắc giờ chỉ lấy từ BE.

### Xác thực cho danh bạ khách

`WorkshopCustomerDirectoryController` / `RestIdentityCustomerClient` chuyển tiếp nguyên header `Authorization` sang identity-service, mà identity `/api/v1/internal/customers/**` bắt buộc `Bearer` JWT staff (role `SERVICE_ADVISOR`/`FOREMAN_QC`, `userType=INTERNAL`). Vì vậy:

- `searchStaffCustomers` / `createStaffCounterCustomer` nhận thêm tham số `accessToken` tùy chọn và gửi `Authorization: Bearer …`; `CustomerPicker` lấy từ `useAuth().session.accessToken`.
- Dev proxy `frontend/apps/staff-portal/vite.config.ts` đổi sang: chỉ gắn Basic khi request chưa có `Authorization`. Các API staff khác (không gửi Bearer) vẫn nhận Basic như trước.
- Hệ quả môi trường: workshop-service phải chạy với JWT bật (như `devops/docker/docker-compose.yml` đặt `WORKSHOP_JWT_JWK_SET_URI`) thì tra/tạo khách mới chạy. Chế độ Basic-only (JWK rỗng) sẽ 401 ở chính workshop trước khi kịp chuyển tiếp — đây là hạn chế cấu hình dev, không phải lỗi FE.

Đã bổ sung mapping lỗi mới trong `frontend/packages/api-client/src/workshop-errors.ts`: `REMINDER_RECENT`, `APPOINTMENT_REMINDER_INVALID`, `APPOINTMENT_INVALID_STATE`, `APPOINTMENT_NOT_FOUND`; lỗi 409 “VIN đã tồn tại” của tạo hồ sơ xe được bắt riêng tại form (BE dùng `ResponseStatusException`, không có mã `code`).

## 2. Khoảng trống BE còn lại

1. **`POST /customer-vehicles` không kiểm `modelCode` thuộc danh mục hỗ trợ.**
   `VehicleService.create` (`backend/workshop-service/src/main/java/com/mekong/workshop/service/VehicleService.java:83`) bỏ qua `VehicleModelCodes.SUPPORTED`, trong khi `AppointmentService.createAppointment` có kiểm (`AppointmentService.java:144`). Gọi API trực tiếp có thể tạo xe mã lạ rồi đặt lịch trả 422.
   Đề xuất: validate như appointment, trả 422 `VEHICLE_MODEL_CODE_UNSUPPORTED`.

2. **DTO lịch hẹn không trả `reminderGraceMinutes`.**
   `AppointmentResponseDTO` chỉ có `noShowGraceMinutes`, `arrivalToleranceMinutes`; grace thực tế nằm ở property `workshop.appointment.reminder-grace-minutes` (`AppointmentService.java:84-85`, `application.yml:14`). Copy trên UI đang hard-code “60 phút”; nếu đổi cấu hình sẽ sai. Đề xuất: thêm trường vào DTO giống hai grace còn lại.

3. **Hạng mục không trả lý do từ chối.**
   `JobTaskApprovalRequest.reason` chỉ ghi vào change log (`JobTaskService.approve`, `JobTaskService.java:518`); entity `JobTask` không có cột lý do. Khách quay lại trang không thấy lý do mình đã nêu, hỗ trợ viên cũng phải mở change log.
   Đề xuất: thêm `approvalReason` (và `approvalDecidedAt`) vào `JobTask`, hoặc endpoint đọc change log riêng cho khách.

4. **Tra khách tại quầy chỉ theo SĐT/tên.**
   `WorkshopCustomerDirectoryController.search` không nhận VIN/biển số. Khách quên SĐT nhưng có xe trong xưởng thì cố vấn không tra được.
   Đề xuất: thêm tham số `vin`/`licensePlate` hoặc endpoint tra ngược xe → chủ xe.

5. **Danh bạ khách dùng chung một header `Authorization` cho hai chặng auth.**
   Workshop xác thực bằng Basic (profile dev) nhưng `/customers/**` lại chuyển tiếp nguyên header sang identity, nơi bắt buộc Bearer JWT (`CustomerDirectoryController.authorize`, `CustomerDirectoryController.java:68`). Hai chặng không thể dùng chung khi workshop chạy Basic-only; FE buộc phải gửi Bearer thẳng qua proxy và workshop phải bật JWT.
   Đề xuất: workshop đọc token người dùng từ header riêng (vd. `X-User-Authorization`) và chuyển tiếp header đó, hoặc dùng service-to-service token cấu hình sẵn để gọi `/api/v1/internal/customers/**` thay vì mượn token người dùng.

## 3. Giới hạn xác minh đợt này

- Chưa chạy `tsc`/build/test (theo yêu cầu chỉ test khi được kêu).
- Chưa kiểm runtime với workshop-service/identity-service thật; các luồng cần token SERVICE_ADVISOR (customer-vehicles, customers, remind), CUSTOMER (task approval).
- Giao diện `CustomerPicker` mới cần thử tay: tra theo SĐT, tra theo tên, tạo khách mới trùng SĐT (200 idempotent), dán UUID thủ công; cần workshop-service chạy dev có JWT để danh bạ khách hoạt động.
