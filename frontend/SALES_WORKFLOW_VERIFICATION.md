# Nhật ký triển khai và kiểm thử luồng Sales

Ngày ghi nhận **29/12/2026**. Nhánh `feature/payment`, commit nền `6f3f0279`. Kết quả kiểm thử frontend bao gồm bốn thay đổi đang ở working tree cho tính năng tự làm mới trạng thái.

## Công việc đã thực hiện

| Hạng mục | Thay đổi |
| --- | --- |
| Khuyến mãi báo giá | Khi tạo hoặc sửa báo giá, nhân viên chọn được chương trình đang hiệu lực và áp dụng hoặc gỡ qua Sales API. Màn hình hiển thị riêng chiết khấu thủ công và khuyến mãi. Quy tắc hiện hành chỉ cho áp dụng một trong hai. [CreateQuotePage.tsx](packages/sales/src/pages/sales/CreateQuotePage.tsx) |
| Yêu cầu điều chỉnh | `SALES_MANAGER` phải nhập ghi chú khi trả báo giá về `DRAFT`. Nhân viên thấy ghi chú và có thể sửa rồi gửi lại để duyệt. [QuotesPage.tsx](packages/sales/src/pages/sales/QuotesPage.tsx) |
| Thông tin bổ sung hợp đồng | Pháp nhân, nơi ký, lịch thanh toán dự kiến và điều kiện bàn giao được lưu trong Sales DB. Nhân viên phụ trách, Manager và Thu ngân có quyền xem cùng dữ liệu. Bản nháp có dữ liệu cũ trên trình duyệt có thể dùng nút **Lưu thông tin cũ vào hợp đồng**. [ContractDetailPage.tsx](packages/sales/src/pages/sales/ContractDetailPage.tsx) |
| Badge chờ duyệt | Sidebar Staff Portal và Admin Portal hiển thị cho `SALES_MANAGER` tổng số báo giá chờ duyệt, hợp đồng chờ duyệt và hợp đồng chờ xác minh bản scan. [use-sales-approval-count.ts](packages/sales/src/features/sales/hooks/use-sales-approval-count.ts) |
| Tự cập nhật trạng thái | Khi nhân viên đang xem hồ sơ chờ xử lý, màn Báo giá và Chi tiết hợp đồng kiểm tra trạng thái sau mỗi 30 giây ở tab đang hoạt động. Khi xác minh chữ ký hoàn tất, chi tiết hợp đồng tải lại ngày ký. Hai bài test mới kiểm tra ghi chú báo giá, ngày ký và việc dừng polling khi hồ sơ rời trạng thái chờ. [QuotesPage.test.tsx](packages/sales/src/pages/sales/QuotesPage.test.tsx), [ContractDetailPage.test.tsx](packages/sales/src/pages/sales/ContractDetailPage.test.tsx) |

## Quy tắc giữ VIN và migration

- `ContractService.insert()` chấp nhận lượt giữ VIN còn hạn ở `PENDING_DEPOSIT` hoặc `LOCKED` để tạo hợp đồng nháp. UI mở luồng **Tạo hợp đồng** từ lượt giữ `LOCKED` còn hạn. Khi xác minh chữ ký, backend yêu cầu lượt giữ ở `LOCKED` và có `depositId`. [ContractService.java](../backend/sales-service/src/main/java/com/mekong/sales/service/ContractService.java), [sales-contract-links.ts](packages/sales/src/pages/sales/sales-contract-links.ts)
- `sales_quotations.revision_note` là `VARCHAR(500)` và `sales_contracts.print_supplement` là `JSONB` với ràng buộc giá trị là object. Cả hai cột cho phép `NULL` cho hồ sơ cũ. Entity và mapper dùng đúng các trường tương ứng. `ContractPrintSupplement` kiểm tra khóa, kiểu và giá trị của dữ liệu gửi vào. [Migration 056](../Data%20Mekong-Auto/postgresql/migrations/056_sales_quote_revision_and_contract_print.sql)

## Kết quả kiểm thử thực tế

| Kiểm tra | Lệnh hoặc kịch bản | Kết quả |
| --- | --- | --- |
| Backend Sales | Từ `backend/`, `mvn -B -ntp -o -pl sales-service -am test` trong container kiểm thử JDK 21 | **PASS**. Sales Service 763/763, Common Library 3/3. Không có lỗi hoặc test bị bỏ qua. |
| PostgreSQL 17 | Chạy `devops/docker/database-init.sh` trên fixture khởi tạo mới và fixture nâng cấp từ schema trước migration 056. Chạy lại trên cả hai fixture | **PASS**. Xác nhận kiểu cột, ràng buộc JSON object, ghi chú báo giá và lịch thanh toán nhiều dòng vẫn đọc được sau khi chạy lại. |
| TypeScript | Từ `frontend/`, `npm run type-check` | **PASS** toàn bộ workspace, gồm `@mekong/sales`, Staff Portal và Admin Portal. |
| Build web | Từ `frontend/`, `npm run build` | **PASS** cả Customer Portal, Staff Portal và Admin Portal. Vite có cảnh báo kích thước bundle và annotation Rollup trong Zod. |
| Vitest | Từ `frontend/`, `npm run test -- --reporter=dot` | **PASS** 108/108 file, 640/640 test. |
| Vitest cho hai trang thay đổi | Từ `frontend/`, `npx vitest run packages/sales/src/pages/sales/QuotesPage.test.tsx packages/sales/src/pages/sales/ContractDetailPage.test.tsx --reporter=dot` | **PASS** 2/2 file, 14/14 test. |
| Diff | Từ gốc repo, `git diff --check` | **PASS**, mã thoát `0`. |

### Năm lớp JUnit được yêu cầu

| Lớp | Kết quả |
| --- | ---: |
| `ContractControllerTest` | 9/9 |
| `ContractServiceTest` | 28/28 |
| `QuotationControllerIntegrationTest` | 8/8 |
| `QuotationPromotionControllerTest` | 1/1 |
| `QuotationServiceTest` | 25/25 |

### Bằng chứng chạy

- Log Maven của lượt kiểm tra nằm tại `%TEMP%/mekong-sales-followup-5ogao9ns/maven.log`.
- Log bootstrap PostgreSQL 17 của hai kịch bản và các lượt chạy lại nằm tại `%TEMP%/mekong-sales-followup-pg17-7jlpeurm/`.
- Hai test polling xác nhận dữ liệu cập nhật từ phiên Manager khác qua API mô phỏng. Luồng liên portal trên môi trường đang sử dụng chưa được nghiệm thu. DB đang sử dụng chưa áp dụng migration 056 trong lượt kiểm tra này.

## Thu ngân bán xe · 30/12/2026

Nhánh `feature/payment`, thay đổi được ghi nhận tại commit `60426191`.

| Hạng mục | Thay đổi |
| --- | --- |
| Lịch sử phiếu thu | Bổ sung **Chỉ xem phiếu của hồ sơ đang chọn**. Bộ lọc gửi `sourceId` tới Finance, kết hợp với trạng thái `PENDING` hoặc `APPLIED`, và tải trang đầu khi đổi sang hồ sơ khác. [SalesReceiptHistory.tsx](apps/staff-portal/src/pages/finance/SalesReceiptHistory.tsx) |
| Thanh toán nhiều đợt | Tải `printSupplement.paymentSchedule` từ chi tiết hợp đồng. Bảng hiển thị đợt, ngày hẹn và số tiền dự kiến. Nội dung nhập tay được giữ nguyên nếu thiếu định dạng ngày hoặc số tiền. [ContractPaymentSchedule.tsx](apps/staff-portal/src/pages/finance/ContractPaymentSchedule.tsx) |
| Bảng thu hộ và chi thực tế đăng ký | Dùng dữ liệu hợp đồng để hiện tên khách, SĐT và VIN. Tìm theo tên có dấu hoặc không dấu, VIN, mã hợp đồng hoặc mã hồ sơ đăng ký. [SalesCashierPage.tsx](apps/staff-portal/src/pages/finance/SalesCashierPage.tsx) |
| In phiếu đăng ký | **In phiếu thu hộ** và **In phiếu chi** mở bản xem trước A4. Phiếu có mã giao dịch, mã hồ sơ, hợp đồng, khách hàng, VIN, số tiền bằng số và chữ, phương thức, số chứng từ, ghi chú, trạng thái đồng bộ và chỗ ký. [SalesReceiptPrintDialog.tsx](apps/staff-portal/src/pages/finance/SalesReceiptPrintDialog.tsx) |

### Kết quả kiểm thử của lượt này

Chạy từ thư mục `frontend/`.

| Lệnh | Kết quả |
| --- | --- |
| `npx vitest run apps/staff-portal/src/pages/finance apps/staff-portal/src/features/finance --reporter=dot` | **PASS** 4/4 file, 22/22 test, mã thoát `0`. |
| `npm run type-check` | **PASS** toàn bộ frontend workspace, mã thoát `0`. |

Test bao phủ lọc và phân trang theo hồ sơ, lịch thanh toán từ chi tiết hợp đồng, tìm khách và VIN trên cả hai bảng đăng ký, nội dung và thao tác in hai loại phiếu. Các bài test in chạy trong Vitest với API mô phỏng. Chưa thử trên máy in hoặc dữ liệu môi trường đang sử dụng. [SalesCashierPage.test.tsx](apps/staff-portal/src/pages/finance/SalesCashierPage.test.tsx)
