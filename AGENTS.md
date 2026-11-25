# Mekong Auto 3S

## Cấu trúc repo

- `backend/` chứa Maven reactor, `common-library`, API Gateway và các service Identity, Sales, Vehicle, Workshop, Parts, Finance.
- `frontend/` là npm workspace cho Staff, Customer và Admin Portal, cùng các package dùng chung như API client, auth và UI.
- `mobile-app/` chứa ứng dụng Expo. Xem quy ước riêng trong [mobile-app/AGENTS.md](mobile-app/AGENTS.md).
- `ai-service/` chứa API và mô hình chấm điểm lead, dự báo nhu cầu phụ tùng.
- `Data Mekong-Auto/postgresql/` chứa schema PostgreSQL và migration. Các SQL cùng tên ở thư mục cha dành cho SQL Server.
- `devops/`, `.github/workflows/`, `postman/` và `qa-reports/` chứa cấu hình triển khai, CI và bằng chứng kiểm thử.

## Tech stack

- Backend dùng Java 21, Maven, Spring Boot 3.5.16 và PostgreSQL 17.
- Web dùng React, TypeScript và Vite. Mobile dùng Expo và React Native.
- AI dùng Python, FastAPI và scikit-learn. Hạ tầng local dùng Docker Compose.

## Quy tắc code chung

- Giữ thay đổi trong module được giao. Tái dùng package, DTO, helper và test hiện có khi phù hợp. Giữ tương thích API với các bên đang sử dụng.
- Kiểm tra quyền và phạm vi sở hữu dữ liệu ở backend. Ghi tên tường minh cho tham số đường dẫn, query và header của Spring MVC.
- Với Sales, giữ API dưới `/api/v1/sales`, response `{data, message?, meta?}`, paging 1-based và lỗi gồm `status`, `code`, `message`, `details`, `timestamp`, `path`.
- Với Sales, dùng UUID cho ID, `BigDecimal` cho tiền và timestamp ISO-8601 có offset cho API. Đối chiếu mapping với SQL PostgreSQL v2 và giữ `ddl-auto=validate`.
- Giữ credential trong cấu hình local hoặc biến môi trường. `.env.example` chỉ chứa placeholder. Tránh ghi secret, dữ liệu cá nhân hoặc SQL nội bộ vào log và response.
- Từ `backend/`, chạy `mvn -pl sales-service -am test` bằng JDK 21 khi sửa Sales. Với luồng ghi dữ liệu, kiểm thêm quyền, retry, giao dịch và race khi có cạnh tranh. Chạy smoke trên JAR khi đổi route hoặc mapping DB.
- Kiểm thử trên DB dùng fixture riêng và ghi lại UUID để dọn. Giữ script checksum và bằng chứng trước/sau ngoài repo. Thực hiện thay đổi schema hoặc cleanup theo phạm vi đã được duyệt.

## Quy ước làm việc với Sales

- Mỗi phase tách bước A (khảo sát/plan) và bước B (code/test), dừng ở các mốc người dùng yêu cầu để chờ duyệt. Không tự bắt đầu phase mới chỉ vì nhánh đã được tạo.
- Giữ phạm vi trong `backend/sales-service` nếu chưa được giao riêng. Không tự đổi schema, thêm dependency hoặc sửa module khác; SQL schema chỉ là đề xuất.
- Quy tắc Git cho các phase Sales: phase mới tạo nhánh `feature/sales-p<số>-<tên>` từ HEAD mới nhất của chuỗi Sales hiện tại (mốc code Sales đã nghiệm thu là `7e62079`, được mang tiếp kèm cập nhật tài liệu trên `docs/sales-post-p16-progress-correction` để giữ cả code lẫn `AGENTS.md`/tiến độ); một đầu mối Git khi 3 agent dùng chung working tree; hoàn tất kiểm thử/cleanup thì agent được commit và push nhánh phase; không merge ngược vào nhánh phase cũ hoặc `feature/backend-sales`; merge, xóa nhánh và force-push không nằm trong quyền tự động.
- Người dùng tự chạy/dừng JAR Java 21 trong PowerShell riêng. Agent không khởi động/kill JAR; gọi HTTP bằng `curl.exe`, body JSON UTF-8 không BOM qua `--data-binary @file`. Kiểm tra hash JAR trước smoke để bảo đảm đúng bản build.
- Trước request ghi đầu tiên, lập baseline 13 bảng Sales và hai bảng Vehicle `vehicle_inventory`, `pdi_inspections`. Dùng marker riêng theo phase, lưu manifest UUID ngay khi API tạo thành công. Giữ script, hash và kết quả ngoài repo tại `%TEMP%\mekong-sales-baselines\<phase>\`; so count, checksum PK/`updated_at` và checksum toàn dòng trước/sau cleanup.
- SQL ghi thủ công phải được in nguyên văn, diễn tập `ROLLBACK` và được người dùng duyệt trước khi chạy thật; chỉ tác động fixture trong manifest. Cleanup một transaction, có guard FK hai chiều và đối chiếu `RETURNING`; guard/checksum lỗi thì dừng, không sửa để ép chạy. Không để `.phase-tmp/` khi báo cáo.

## Luồng xác nhận Finance của Sales sau P14

- Chỉ `FINANCE_CASHIER` được ghi qua `POST /api/v1/sales/vin-reservations/{reservationId}/confirm-deposit` và `POST /api/v1/sales/contracts/{contractId}/confirm-payment`. Kiểm cả URL security, `@PreAuthorize` và service; Manager/GM/Staff/Admin/Customer không được xác nhận tiền. Quyền GET và ownership hiện có giữ nguyên.
- Sales chỉ giữ snapshot: `deposit_id` là reference logic sang Finance; `confirmedPaidAmount` là tổng tiền đã thu tuyệt đối, gồm cả cọc, không phải khoản cộng thêm. Sổ giao dịch/idempotency giao dịch tiền thuộc Finance. P14 không kiểm số tiền cọc hoặc mức cọc tối thiểu, không lưu audit người/thời điểm xác nhận, không gán `signed_at` và không tạo `DISBURSED`.
- Confirm cọc: `PENDING_DEPOSIT` còn hạn → `LOCKED`; cùng reference khi `LOCKED` là no-op, reference khác hoặc đã dùng trên reservation khác → 409; `EXPIRED/CANCELLED/CONVERTED_CONTRACT` → 422. Khóa advisory theo depositId rồi khóa reservation; đọc trạng thái/hạn và thời gian DB sau khi có khóa dòng.
- Confirm thanh toán: số tiền > 0, không vượt `total_price` (422), không giảm `paid_amount` (409); bằng hiện tại là no-op khi các điều kiện trạng thái còn hợp lệ. Reservation phải `LOCKED` và có depositId; contract `CANCELLED` hoặc handover `COMPLETED` bị chặn. Nhỏ hơn giá → `DEPOSITED`, bằng giá → `FULLY_PAID`, cho phép từ `DRAFT` lên thẳng `FULLY_PAID`.
- Tiền tính bằng `BigDecimal`, `HALF_UP`, scale 2; request có phần lẻ có nghĩa quá hai chữ số bị từ chối (`1.001` → 400, `1.000` hợp lệ). `updated_at` do DB trigger quản lý: `saveAndFlush` + `refresh`; replay/no-op không UPDATE và phải giữ `xmin`/`updated_at`.
- Khi cần các dòng liên quan, giữ thứ tự khóa `contract → handover → reservation`. Không đổi policy hết hạn/hủy/gia hạn hoặc cổng P13: phải `FULLY_PAID`, đủ tiền và PDI `PASSED`; chỉ khi hoàn tất bàn giao mới chuyển reservation sang `CONVERTED_CONTRACT`.
- Cờ `sales.features.finance-confirmations-enabled` mặc định false, dev true. Khi tắt trả 503 theo cơ chế hiện có; security vẫn trả 401/403 cho người không có quyền trước khi xét cờ.
- Adapter Finance tương lai xác thực upstream rồi gọi lại `FinanceConfirmationService` bằng command và `ConfirmationContext` tin cậy (`Source.FINANCE_SERVICE`, actor có userId/role Finance). Không nhận actor/source từ body client và không tự mở callback bỏ qua xác thực.

Xem [README.md](README.md) để biết cách chạy dự án và [PROGRESS.md](PROGRESS.md) để xem tiến độ.
