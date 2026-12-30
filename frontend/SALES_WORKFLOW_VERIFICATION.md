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

## Nghiệm thu runtime Nhóm 1 · 30/12/2026

Codex QA kiểm tra từ **13:48 đến 13:55 (UTC+7)** trên Docker local, nhánh `feature/payment`, HEAD `3234e36a`. Staff Portal dùng cổng `5174`, Admin Portal dùng `5175`, Gateway dùng `8080`. HTTP được ghi từ Fetch/XHR trên Chrome và được đối chiếu qua API. Sales chạy với `SALES_WORKSHOP_PRE_DELIVERY_ENABLED=true`.

**Kết luận. Chưa đạt nghiệm thu toàn nhóm.** Ba sai lệch cần xử lý hoặc xác nhận lại tiêu chí gồm CORS báo cáo Finance, lỗi đối soát `409` trên hợp đồng seed và mã `404` khi truy cập hợp đồng khác chủ.

| Mốc, giờ | Hồ sơ và vai trò | API, HTTP, mã lỗi | UI trước → sau | Kết quả |
| --- | --- | --- | --- | --- |
| 1. Test Drive Queue · 13:48:52–53 | `sales.manager`, `sales.staff01` | `GET /api/v1/sales/test-drive-requests` → `200`. Bộ lọc gửi `status=PENDING` → `200`, 0 dòng. | Cả hai mở được tab **Yêu cầu từ khách hàng**. Manager lọc được **Chờ xử lý**. | **PASS** tải và lọc. **BLOCKED** kiểm chứng các nút theo vai trò, phân công, xác nhận, từ chối và bắt `409` vì danh sách trống. |
| 2A. Hợp đồng và điều kiện bàn giao · 13:48:56 | `HDMB-2026-0203` · `sales.staff01` | GET chi tiết hợp đồng, yêu cầu phụ kiện và danh sách biên bản bàn giao → `200`. | Chi tiết có khối Workshop và bảng 4 điều kiện. Ban đầu hồ sơ chưa có yêu cầu phụ kiện hay biên bản bàn giao. | **PASS** phần đọc. **BLOCKED** kiểm chứng nút **Hoàn tất bàn giao** ở trạng thái khóa vì chưa có biên bản nháp để hiện nút. |
| 2B. Tạo, sửa và gửi yêu cầu phụ kiện · 13:53:35–38 | `HDMB-2026-0203` · `sales.staff01` · yêu cầu `5e945687-ffd5-402d-92db-0f5a80a7491e` | GET catalog `200`, POST tạo `201`, PATCH sửa `200`, POST gửi Workshop một lần `200`. | Chọn SKU `PT-000003` tự điền tên và mã. Nháp revision `0 → 1` rồi chuyển `SUBMITTED`. Bảng bàn giao hiện **Phụ kiện / QC chưa đạt**. | **PASS**. `handoverGateSatisfied=false` sau khi gửi. |
| 3A. Thu cọc và lịch sử phiếu thu · 13:53:33–34 | Lượt giữ VIN `6053e34f-582b-4408-9afa-548be8213fc6` · `finance.cashier` | GET lượt giữ còn hạn và GET lịch sử phiếu thu với `sourceId` đã chọn → `200`. | Chọn được lượt giữ, thấy thông tin liên hệ và hạn giữ. Bộ lọc lịch sử gửi đúng mã hồ sơ. | **PASS**. |
| 3B. Đối soát hợp đồng và in lại · 13:53:34–13:55:11 | `HDMB-2026-0203`, `HDMB-2026-0188` · `finance.cashier` | POST `sync-balance` qua Gateway cho `0203` → `200 APPLIED`, Sales và Finance cùng ghi nhận 899.100.000 ₫. Đối soát trên UI cho `0188` → `409 SALES_RECONCILIATION_REQUIRED`. | Mở được bản xem trước A4 của phiếu thu cũ. Hồ sơ `0203` có lịch dự kiến 2 đợt và 2 phiếu `APPLIED`. Hồ sơ đã thanh toán đủ nên bị loại khỏi danh sách còn phải thu. | **PASS** lịch sử, in lại và đối soát API cho `0203`. **FAIL** đối soát UI cho `0188`. **BLOCKED** hiển thị lịch nhiều đợt và trạng thái `PENDING` trong form thu vì thiếu hồ sơ phù hợp. |
| 3C. Thu hộ và chi thực tế đăng ký · 13:53:35–13:55:09 | `DKH-2026-0201` · `finance.cashier` · giao dịch `2479a379-df45-4dd5-8670-21775a58aac4` | GET tóm tắt Finance `200`. POST `actual-spent` → `201 APPLIED`. | Ghi đúng một khoản thử 10.000 ₫. Chi thực tế tăng từ 1.800.000 ₫ lên 1.810.000 ₫, chênh lệch còn 190.000 ₫. Nút **In phiếu chi** mở bản xem trước A4. | **PASS**. |
| 4. Kho xe và PDI · 13:53:33–13:55:11 | VIN seed `MR0DB9CD6T5178203` · `vehicle.wh`, `sales.staff01` · bản ghi `2dd95dd1-b30c-4a36-bb0b-3251fe58f201` | GET kho xe `200` với 300 VIN, GET lịch sử `200`, POST `pdi-inspections` → `201`. | Tìm theo VIN, lọc tồn kho và PDI hoạt động. `PENDING → PASSED`, lịch sử `0 → 1`, dòng VIN hiện **Đạt PDI**. Sales xem được lịch sử và không thấy form ghi. | **PASS**. |
| 5A. Quyền sở hữu và hàng chờ duyệt · 13:48:53–13:49:03 | `HDMB-2026-0203` · `sales.staff01`, `sales.staff02`, `sales.manager`, `gm.director` | Chủ hồ sơ và Director đọc `200`. Nhân viên khác chủ nhận `404 CONTRACT_NOT_FOUND`. Review queue Manager `200`, Staff và Director `403 FORBIDDEN`. | Nhân viên khác chủ bị chặn. Staff thấy báo cáo cá nhân, Manager vào được hàng chờ, Director xem được màn theo dõi ở chế độ chỉ đọc. | **PASS** quyền truy cập. **FAIL** tiêu chí HTTP kỳ vọng `403` khi khác chủ. **BLOCKED** thao tác duyệt vì hàng chờ trống. |
| 5B. Báo cáo, Console và favicon · 13:49:03–13:55:11 | Staff Portal và Admin Portal | Favicon PNG `200`. Preflight Finance `OPTIONS` trực tiếp cổng `8086` trả `403`, thiếu `Access-Control-Allow-Origin`. GET báo cáo doanh thu qua Gateway `200`. | Không ghi nhận React `pageerror` hoặc `404 /favicon.ico`. Console báo CORS tại `sales-staff-revenue` và `collections`. | **PASS** D-16. **FAIL** báo cáo Finance trên trình duyệt và tiêu chí Console sạch. |

**BLOCKED theo phạm vi lượt kiểm tra.** Upload MinIO, D-01/migration `055` và Phần C Parts/Workshop QC.

Yêu cầu phụ kiện, khoản chi thử và bản ghi PDI vẫn còn trên dữ liệu QA để đối chiếu. Lượt nghiệm thu chỉ thao tác trên trình duyệt và API.

### Bằng chứng runtime

Các tệp nằm ngoài repo trong thư mục `qa-group1-20261230` của workspace. Nhật ký ghi HTTP và lỗi Console, còn ảnh chụp giới hạn vùng hiển thị và che dữ liệu nhạy cảm.

- [Fetch/XHR và phân quyền](../../qa-group1-20261230/discovery.json), [phụ kiện và Thu ngân](../../qa-group1-20261230/verify.json), [PDI, đối soát và CORS](../../qa-group1-20261230/finish.json).
- [Bảng điều kiện bàn giao sau khi gửi](../../qa-group1-20261230/02-workshop-handover-gate-after.png), [bản xem trước phiếu A4 đã che dữ liệu](../../qa-group1-20261230/03-receipt-print-a4-masked.png), [xác nhận ghi PDI](../../qa-group1-20261230/04-pdi-saved.png).
