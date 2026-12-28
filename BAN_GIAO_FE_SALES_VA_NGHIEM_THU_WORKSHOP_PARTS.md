# Bàn giao FE Sales và hướng dẫn nghiệm thu Workshop – Parts

**Cập nhật ngày 25/12/2026** · Gửi FE tiếp nhận Sales, FE 2 phụ trách Workshop và FE 3 phối hợp Parts, Vehicle.

**Việc cần làm tiếp** — Mở [mục 4](#4-nghiệm-thu-tích-hợp-workshop-và-parts), kiểm tra lại hợp đồng `HDMB-2026-0208` và hồ sơ VIN của xưởng. Yêu cầu phụ kiện đã gửi thành công. Lần chạy liên module dừng khi tạo Job Card vì Workshop trả `404 VEHICLE_NOT_FOUND`. Workshop đã hướng dẫn cách tạo hồ sơ VIN. Hai câu hỏi về thiếu hàng và liên kết công việc vẫn chờ trả lời.

**Mức bàn giao** — Đã triển khai phần Sales và kiểm tra độc lập trên môi trường cô lập. Còn thiếu bằng chứng thực tế từ lúc Workshop tiếp nhận xe đến khi Parts xuất hàng, xưởng lắp xong, QC đạt và Sales hoàn tất bàn giao. Phạm vi của FE là tự kiểm tra trên môi trường cô lập và phối hợp với xưởng, kho. Tester phụ trách nghiệm thu chính thức.

**Muốn tự kiểm tra ngay trên trình duyệt?** Mở [mục 4.6 · Hướng dẫn thao tác thủ công](#test-thu-cong). Phần A chỉ cần tài khoản chủ hợp đồng cho A1–A5. Phần C dành cho buổi kiểm tra chung với xưởng và kho.

## 1. Bản code cần nhận

- Nhánh `feature/sales-pre-delivery-accessories-ui`, HEAD lúc lập tài liệu `be93f5439d77c583f93c895cb9e9acbe7fe22901`. Máy thực hiện dùng `D:\HKDN\17.12.2026`.
- **Chỉ lấy HEAD trên sẽ thiếu giao diện bàn giao mới.** Bản kiểm thử còn dùng 10 file FE Sales đang sửa hoặc chưa được Git theo dõi. Trước khi chạy, đối chiếu bản bàn giao với danh sách bên dưới. Nếu thiếu, lấy đúng bản từ đầu mối Git của Sales. Không gom toàn bộ thay đổi ngoài phạm vi vào cùng gói.
- Trạng thái Git và kết quả kiểm thử trong tài liệu là ảnh chụp tại mốc trên. Không suy ra đã triển khai, chạy CI hoặc merge. Không push/merge vào `develop`, không tự tạo PR.

| Thư mục tính từ `frontend/packages/sales/src/` | File thuộc lượt FE cuối |
|---|---|
| `features/sales/services/` | `sales-api.ts`, `pre-delivery-accessories.ts`, `vehicle-handovers.ts`, `vehicle-handovers.test.ts` |
| `features/sales/hooks/` | `use-vehicle-handovers.ts` |
| `pages/sales/` | `ContractDetailPage.tsx`, `ContractPreDeliveryAccessories.tsx`, `ContractPreDeliveryAccessories.test.tsx`, `ContractVehicleHandover.tsx`, `ContractVehicleHandover.test.tsx` |

Dấu nhận diện bản đã kiểm tra bằng SHA-256, lấy 12 ký tự đầu. `ContractVehicleHandover.tsx` có mã `C7D058AB1BEC`, `ContractPreDeliveryAccessories.tsx` có mã `CB89828EC071`, `pre-delivery-accessories.ts` có mã `C749624E2F17`.

## 2. Tám đầu việc ban đầu và kết quả mới nhất

| Việc được giao | Phần đã thực hiện | Bằng chứng và giới hạn |
|---|---|---|
| 1. Hợp đồng tính tiền | Danh sách, chi tiết và bản in hiển thị hạng mục, giảm giá, tổng giá trị, đã thu và còn lại theo Sales. Dự toán đăng ký tách khỏi tiền xe. | Trước đối soát, `paidAmount = 0` chưa đủ để kết luận khách chưa cọc. Màn chỉ đọc không gọi `POST .../sync-balance` vì API này có thể cập nhật Sales. |
| 2. Cọc và phí trả trước | Thu cọc giữ VIN. Lập, sửa dự toán trước bạ, biển số, đăng kiểm và dịch vụ. Đã bổ sung API Finance, nối thu hộ, chi thực tế và đồng bộ về Sales. | Hồ sơ `DKH-2026-0201` đối chiếu được dự toán 35 triệu, thu hộ 35 triệu, chi 33 triệu, chênh 2 triệu đồng. Tiền xe đã thu vẫn 250 triệu, báo cáo thực thu và công nợ xe không đổi. Hợp đồng hủy bị từ chối cả hai thao tác với `422 CONTRACT_CANCELLED`. |
| 3. Kế toán thu tiền | Thu ngân dùng `/staff/finance/sales` để thu cọc, thu từng đợt, đối soát và kiểm tra lại giao dịch mất phản hồi. Tách số Finance và Sales khi `PENDING`. Chỉ mở thu tiếp sau khi đúng hợp đồng đã `APPLIED`. | Hợp đồng 820 triệu, cọc 50 triệu còn 770 triệu, thu thêm 100 triệu còn 670 triệu. Ca mô phỏng lệch số dư hiển thị Sales 0, Finance 50 triệu và khóa thu. Gửi lại dùng cùng khóa và cùng mã giao dịch. |
| 4. Kiểm tra liên thông | Kiểm tra Identity, báo giá, duyệt, giữ VIN, cọc, tạo hợp đồng, ký qua MinIO và thanh toán theo đợt. Đối chiếu giao diện với API. | Trên `HDMB-2026-0202`, giá trị 1.415.000.000 đồng, cọc và đợt đầu cộng 250 triệu. Khi tất toán, Sales và Finance cùng ghi 1.415.000.000 đồng, `FULLY_PAID`, còn 0. Kiểm thử cô lập, AI scoring tắt. |
| 5. Báo cáo nhân viên | Giữ chỉ số Lead, chốt, giao, chuyển đổi. Bổ sung doanh số ký, tiền thực thu và công nợ theo nhân viên, theo kỳ. | Kỳ 11/2025, nhân viên A thấy 1 tỷ đã ký, 650 triệu thực thu, 550 triệu công nợ. A chọn B nhận `403`. Quản lý và Giám đốc thấy thêm 40 triệu của B, tổng thu 690 triệu. |
| 6. Các màn FE giữ | Đối chiếu API, ranh giới công việc và các màn đã được giao bổ sung sau đó. | Xem mục 3. Các màn chưa có người nhận vẫn chờ trưởng nhóm FE xác nhận. |
| 7. Đại lý và quản lý | Đồng bộ quyền menu, route, nút duyệt và API. Giám đốc xem hồ sơ, tiến độ và báo cáo. Quản lý bán hàng duyệt báo giá, hợp đồng và xác minh bản ký. | `GENERAL_MANAGER` bị từ chối duyệt báo giá và hợp đồng với `403`, trạng thái không đổi. `SALES_MANAGER` duyệt thành công `200`. |
| 8. Duyệt và ký | Gửi duyệt, yêu cầu chỉnh sửa, duyệt, nộp bản ký, tải lại tiến độ, tải bản scan và xác minh. BE kiểm tra object MinIO trước khi ghi ngày ký. | `CTR-DOC-VALID` nộp PDF đọc được `201`, quản lý tải `200`, SHA-256 khớp, mở được PDF và xác minh `200 VERIFIED`. Staff thấy ngày ký trên `CTR-DOC-MAIN`. `CTR-DOC-MISS2` thiếu object trả `404`, vẫn chờ xác minh, `signedAt=null`. |

### Cách đọc số tiền và kiểm tra API

- **Báo cáo** dùng `GET /api/v1/finance/reports/sales-staff-revenue?from=...&to=...`. Kỳ theo giờ Việt Nam, tính từ `from` đến trước `to`. Doanh số là giá trị hợp đồng ký trong kỳ. Thực thu là tiền Finance ghi nhận thành công trong kỳ, có thể thuộc hợp đồng ký trước đó. Công nợ là số còn phải trả của các hợp đồng ký trong kỳ tại `debtAsOf`. Vì vậy không lấy doanh số trừ thực thu trong kỳ để suy công nợ.
- **Thu tiền xe** dùng `POST /api/v1/finance/sales/contracts/{contractId}/sync-balance` để đối soát chủ động. Đọc phiếu qua `GET /api/v1/finance/sales/receipts/{transactionId}`. Sau mất phản hồi, kiểm tra cùng `Idempotency-Key`, cùng nội dung, cùng `transactionId` và số đã thu chỉ tăng một lần.
- **Phí đăng ký** dùng `GET /api/v1/sales/contracts/{contractId}/registration-expense`. Thu ngân đọc `GET /api/v1/finance/registration-expenses/{id}`, ghi `POST` vào các đường dẫn con `/collections`, `/actual-spent` và đồng bộ lại bằng `/sync`. `{id}` là ID hồ sơ phí. Chưa có số chi thì hiển thị “Chưa ghi nhận”.
- **Bản ký** dùng `/api/v1/sales/contracts/{contractId}/workflow` với `POST /signed-document`, `GET /documents/{documentId}`, `POST /verify`. Đã thử file rỗng, sai loại, giả PDF, ID sai hợp đồng và thiếu object. Đường tải trả `401` khi chưa đăng nhập, `404` cho nhân viên khác chủ, `403` cho cố vấn dịch vụ. Giám đốc đọc được file nhưng không được xác minh.

## 3. Ranh giới giữa các nhóm

| Đầu mối | Đã có và việc cần tiếp nhận |
|---|---|
| FE Sales | Quản lý phân công lại lịch tương lai bằng `PATCH /api/v1/sales/test-drives/{id}/assignment`. Đã kiểm người mới thấy lịch, người cũ mất lịch, giữ nguyên VIN, giờ và chủ Lead. Trùng giờ `409`, sai quyền `403`, lịch bắt đầu hoặc hoàn tất `422`. |
| BE Sales và FE Customer Portal | Đã bổ sung migration Sales `054`, yêu cầu lái thử cho khách đăng nhập, danh sách, hủy, xem tiến độ hợp đồng. Màn `/customer/test-drives`, `/customer/appointments`, `/customer/contracts`, `/customer/contracts/:id/progress` dùng API Sales dưới `/api/v1/sales/me`. Đã kiểm gửi lại sau reload chỉ có một bản ghi, đổi tài khoản, quyền sở hữu và hiển thị 360–1440 px. E2E Customer dùng Sales và PG17 thật, Identity và Workshop mô phỏng. |
| FE Sales cần chốt tiếp | Phân biệt **yêu cầu của khách** và **lịch đã xác nhận**. BE nội bộ có `/api/v1/sales/test-drive-requests` với phân công, xác nhận, từ chối. Chưa thấy FE Staff/Admin gọi nhóm API hàng chờ này. Cần chốt nơi đặt màn. Ca xác nhận TD12 từng đạt, lượt chạy lại trả `409`, cần kiểm tra xung đột dữ liệu trước khi kết luận. |
| FE 2 và BE Workshop | Hồ sơ xe tiền giao, Job Card, xử lý thiếu hàng và dời lịch, liên kết công việc, tiến độ, QC. Xem mục 4. |
| FE 3 và Parts | Đối chiếu giữ hàng, nhập bù, xuất kho theo Job Card. Riêng `/staff/vehicle/vins` còn dùng mock theo lần rà soát, FE 3 nối `GET /api/v1/vehicles/inventory` và kiểm tra PDI tại `/api/v1/vehicles/{vin}/pdi-inspections`. |
| FE Admin và các màn khác | Đã có báo cáo Sales tại `/admin/reports`, `/admin/sales-manager/reports` và `/staff/sales/reports`. Tổng quan `/admin/executive` tạm hoãn theo kế hoạch của nhóm Admin. Màn Customer ngoài hai luồng trên chưa có xác nhận chủ sở hữu thì để trưởng nhóm FE phân công. |

## 4. Nghiệm thu tích hợp Workshop và Parts

### 4.1. Điểm dừng và hồ sơ dùng tiếp

**Bắt đầu bằng GET đối chiếu, sau đó đến bước 2 bên dưới nếu hồ sơ khớp.** Không tạo lại báo giá, hợp đồng, cọc, biên bản hoặc gửi lại yêu cầu đã `SUBMITTED`. Dữ liệu sau đây thuộc môi trường cô lập trên máy cũ. Trên máy khác, nếu chưa có dữ liệu tương ứng thì ghi **BLOCKED** và lấy bộ dữ liệu thử đã được cấp. Chỉ dùng các UUID dưới đây trên đúng bộ dữ liệu thử của máy cũ.

| Trường | Giá trị ghi nhận gần nhất |
|---|---|
| Hợp đồng | `HDMB-2026-0208` · `9437642d-d1f6-47e3-b34a-eb7190efc9f5` |
| VIN | `MR2KUAAG2N0057258` |
| Thanh toán | `FULLY_PAID`, tổng và đã thu cùng 820.000.000 đồng. Ảnh C06 vẫn hiển thị **Chưa ký**. Cần xác minh quy trình ký trước khi dùng hồ sơ để nghiệm thu bàn giao thực tế. |
| Biên bản | `1e2cf370-9368-4864-808b-29fcee4d1764` · `DRAFT` · 12 km |
| Yêu cầu Sales | `cc31ed76-7e51-4fa9-8809-114c2b00a08e` · `SUBMITTED` · `requestVersion=1` |
| Hạng mục bắt buộc | `salesItemId=56a6dffb-b8bb-45d9-879f-fe024c0688df` · `AIRBAG-MODULE-01` · 1 chiếc |
| `workItemsHash` | `sha256:a54f36bd804f0a2b3a3ae030845a0ef21e2e51b78dda2a9cb13e7b21567c8bdb` |
| Kết quả Sales đã thấy | `workshopExecutionStatus=null`, `qcStatus=null`, `handoverGateSatisfied=false`. Chưa có bằng chứng tạo thành công Job Card hay phiếu QC cho hồ sơ này. |

**Đã qua API** — Sales tạo và gửi yêu cầu, Workshop tiếp nhận. Thử hoàn tất khi chưa sẵn sàng trả `422 HANDOVER_ACCESSORIES_NOT_READY`. Lượt trước báo đánh giá giá thành công. Kiểm tra lại giá còn hiệu lực theo đúng phiên bản trước khi xác nhận.

**Workshop đã trả lời** — Lệnh PUT tiếp nhận phụ kiện chỉ lưu yêu cầu. Xe chưa bàn giao cần có hồ sơ `customer_vehicles` trước khi tạo Job Card. Dùng tài khoản cố vấn dịch vụ, VIN của hợp đồng và đúng chủ xe. Không sao chép VIN, khách hàng hay biển số trong ví dụ Workshop gửi.

**Hai câu hỏi đã gửi BE Workshop, chờ phản hồi trong trao đổi cũ**

1. Khi thiếu hàng, `confirm` kèm `jobCardId` sẽ gọi giữ hàng ở Parts. Nếu giữ thất bại, yêu cầu có thể chưa đạt `CONFIRMED`, trong khi `schedule-or-shortage` cần trạng thái này. Workshop cần xác nhận có đi theo nhánh xác nhận chưa gắn Job Card, báo thiếu rồi `sync-execution` khi có hàng hay dùng quy trình khác. Chưa dùng giả thuyết này làm quy trình chính thức.
2. API nào gắn `JobTask.sourceRequestItemId` với `salesItemId`? Bản `JobTaskCreateRequest` đang đọc chưa có trường này. Khi đồng bộ, Workshop chỉ tính hạng mục hoàn thành nếu tìm được công việc khớp ID và có trạng thái `FINISHED`. Chỉ có phiếu xuất kho hoặc phiếu QC vẫn chưa chứng minh đủ hạng mục.

### 4.2. Chuẩn bị trước khi chạy

- FE Sales mở `/staff/sales/contracts/{contractId}`. FE 2 mở màn xưởng và FE 3 mở màn kho tương ứng trên cùng dữ liệu. Ghi URL thực tế của từng màn. Nếu mới gọi được API thì ghi riêng phần UI chưa kiểm.
- Ghi nhánh, SHA, thay đổi chưa commit, bản build từng service, URL, vai trò và giờ chạy. Xác minh đúng DB test, migration Sales `037`, Workshop `036` và `050`. Chỉ kiểm tra hiện trạng, không tự chạy migration, reset DB hoặc sửa dữ liệu bằng SQL.
- Máy cũ có `%TEMP%\mekong-acc-gate-20261224\pg17data`. Lượt C06 dùng PG17 `55535` do cổng cũ `55460` thuộc dải Windows loại trừ. Xác minh cổng thực tế cho cả kiểm tra sẵn sàng và JDBC của mọi service. Không khởi động hai tiến trình trên cùng thư mục dữ liệu.
- Các cổng từng dùng gồm Redis `16379`, Identity `18081`, Sales `18082`, Vehicle `18083`, Workshop `18084`, Parts `18085`, Staff Portal `15174`. C01–C06 dùng proxy cục bộ `18090` cho Identity, Sales và Vehicle.
- Sales cần bật `sales.features.contracts-enabled`, `sales.features.vehicle-handovers-enabled`, `sales.workshop.pre-delivery-enabled` và cấu hình `WORKSHOP_SERVICE_BASE_URL`. Bật `sales.features.registration-expenses-enabled` khi schema tương ứng đã sẵn sàng để tránh lỗi nền như lượt cũ. Kiểm tra Workshop kết nối được Sales và Parts trước bước giữ hàng.
- Tận dụng các service đang hoạt động. **Mỗi lượt tối đa 20 phút** tính từ lúc chuẩn bị, kể cả build, khởi động và thử lại. Preflight tối đa 5 phút, HTTP 10 giây/request, UI 15 giây/bước. Dùng một hạn chót chung trong runner. Chỉ thử lại **một lần cho cả lượt** khi đã rõ nguyên nhân và có thay đổi cụ thể, chỉ chạy lại ca lỗi. Hết hạn hoặc vẫn lỗi thì dừng tác vụ do lượt đó tạo, giữ dữ liệu và tiến trình dùng chung.

### 4.3. Quy trình tiếp tục theo đúng thứ tự

Quy ước cho các đường dẫn dưới đây. `S = /api/v1/sales`, `W = /api/v1/services`, `P = /api/v1/parts`. Thay `{r}` bằng `salesRequestId`, `{h}` bằng `handoverId` và `{j}` bằng `jobCardId` thực tế. Mọi thao tác ghi chỉ thực hiện trên hồ sơ thử được phép.

**Bước 1 · FE Sales kiểm tra nguồn**

- Đọc `GET S/contracts/{contractId}`, `GET S/vehicle-handovers/{h}` và `GET S/accessory-installations/{r}`. Đối chiếu chủ sở hữu, VIN, SKU, ID, phiên bản, hash, số tiền, trạng thái. Đọc thêm `GET W/pre-delivery-accessories/{r}` để biết xưởng đã xử lý đến đâu. Nếu có người đã làm tiếp, dùng trạng thái mới sau khi đối chiếu, không lặp lệnh ghi.
- Trên màn hợp đồng, kiểm tra hai khối **Phụ kiện trước bàn giao (Workshop)** và **Bàn giao xe** cùng chọn yêu cầu đang hiệu lực. Khi chưa đủ điều kiện, nút hoàn tất phải khóa, có lý do, không mở hộp xác nhận và không phát sinh POST.
- Nếu cần kiểm riêng luồng tạo mới trên hồ sơ khác, dùng `POST S/contracts/{contractId}/accessory-installations`, sửa nháp bằng `PATCH S/accessory-installations/{r}?expectedRevision=...`, gửi bằng `POST S/accessory-installations/{r}/submit` kèm `Idempotency-Key`. Khi mất phản hồi, đối chiếu trước và dùng lại đúng khóa. ACK chỉ xác nhận đã tiếp nhận.

**Bước 2 · FE 2 và Workshop kiểm tra VIN, tạo Job Card nếu còn thiếu**

1. Đọc `customerId` của hợp đồng, sau đó `GET S/customers/{customerId}` lấy `userId` liên kết Identity. Đối chiếu ID này với chủ xe Workshop. Thiếu liên kết hoặc sai chủ thì dừng, không tự lấy ID nội bộ Sales thay thế.
2. Dùng `SERVICE_ADVISOR` gọi `GET W/vehicles/{vin}`. Chỉ khi xác nhận xe chưa tồn tại mới gọi `POST W/customer-vehicles`. Dùng VIN thật của hồ sơ test, `customerId` đã đối chiếu, biển tạm duy nhất, thông tin xe/khách hợp lệ và số km theo dữ liệu thử. Đọc lại để kiểm tra VIN và chủ xe trước khi đi tiếp.
3. Kiểm tra Job Card đang mở theo VIN và yêu cầu. Nếu đã có thẻ đúng mục đích, tái sử dụng. Nếu chưa có, gọi `POST W/job-cards` với `vin`, `customerId`, `serviceAdvisorId`, `foremanId`, `intakeOdometer`, `fuelLevel`, `initialSymptoms` ghi rõ mã yêu cầu và `serviceType=GENERAL_REPAIR`. Lưu `jobCardId`. Không tự gán ID nhân sự mẫu.

**Bước 3 · FE 2 xác nhận khả năng lắp, thiếu hàng và dời lịch**

- Kiểm tra giá và tính khả thi của từng hạng mục. Khi cần đánh giá lại, dùng `POST W/pre-delivery-accessories/{r}/evaluate-pricing`. Phải có giá hợp lệ, hạng mục khả thi trước khi xác nhận.
- Luồng đủ hàng dùng `POST W/pre-delivery-accessories/{r}/confirm` với `jobCardId`, `estimatedStartAt`, `estimatedCompletionAt`, `reason`, `advisorNotes`. Workshop gọi Parts để giữ hàng. Khi thiếu hàng, làm theo câu trả lời chính thức cho câu hỏi 1. Nếu chưa có thì ghi **BLOCKED tại bước xác nhận thiếu hàng**.
- Khi đủ điều kiện báo thiếu hoặc dời lịch, dùng `POST W/pre-delivery-accessories/{r}/schedule-or-shortage`. Ghi lịch mới, `scheduleChangeReason`, `partsEta` và `shortageItems[]` gồm `partNumber`, `partName`, `missingQuantity`, `eta`. Lưu ảnh màn Workshop.
- FE Sales bấm **Làm mới trạng thái** để gọi `POST S/accessory-installations/{r}/sync`. Đối chiếu `workshopConfirmation.status=CONFIRMED` và `workshopExecutionStatus=WAITING_PARTS` khi còn thiếu. Kiểm tra ETA chung, ETA từng SKU, lý do dời lịch, ngày giờ GMT+7 và nút hoàn tất vẫn khóa. Với ca chỉ đổi lịch, đối chiếu lịch mới, không tự gán thiếu hàng.

**Bước 4 · FE 3 và Parts đối chiếu giữ hàng, nhập bù và xuất kho**

- Đọc `GET P/job-cards/{j}`. Kiểm tra SKU, `quantityRequested`, `quantityIssued`, trạng thái và chứng từ giữ hàng. Workshop liên kết `quotationId=salesRequestId`, `quotationVersion=requestVersion`. Cần chứng minh giữ hàng còn hiệu lực cho đúng Job Card và nguồn này trước khi xuất.
- Nếu thiếu, FE 3 xử lý nhập bù theo nghiệp vụ Parts. Workshop xác nhận lại trạng thái giữ hàng. Không suy ra đã giữ hàng chỉ từ tổng tồn và không tạo lệnh giữ trùng từ Sales.
- Thủ kho `WAREHOUSE_STAFF` xuất qua `POST P/job-cards/{j}/issue` với thông tin nguồn, `requestId` duy nhất và `items[{partNumber, quantity}]`. Lưu khóa trước khi gửi, đối chiếu `issueId` và số lượng trước/sau. Nếu mất phản hồi, kiểm tra kết quả cũ trước khi gửi lại cùng khóa.
- Khi đã hết thiếu, Workshop cập nhật danh sách thiếu về `[]` và lịch thực tế. Sales đồng bộ lại, danh sách thiếu phải biến mất. Xuất đủ hàng chưa cho phép hoàn tất bàn giao nếu lắp đặt hoặc QC còn thiếu.

**Bước 5 · FE 2 và Workshop cập nhật tiến độ, QC**

- Chỉ tiếp tục khi có cách liên kết công việc chính thức ở câu hỏi 2. Ghi ID công việc, `sourceRequestItemId` và `salesItemId` tương ứng. Không cập nhật trực tiếp `job_tasks`, không gán kết quả QC giả.
- Trên xưởng, thực hiện công việc và QC theo quyền thực tế. Sau mỗi mốc, gọi `POST W/pre-delivery-accessories/{r}/sync-execution` với `{"jobCardId":"<UUID thực tế>"}`, sau đó đồng bộ về Sales như bước 3. Ghi lại `lastEventSequence`, phiên bản và hash. Dữ liệu cũ không được ghi đè tiến độ mới.
- Cần có bằng chứng cho đang lắp, lắp đủ nhưng QC chưa đạt, QC thất bại và sau kiểm tra lại đạt. Dùng hồ sơ thử riêng nếu quy trình xưởng không cho quay lại. Mọi mốc chưa đạt phải giữ khóa. Không sửa giá trị hợp đồng hoặc tiền đã thu theo giá xưởng.

**Bước 6 · FE Sales đối chiếu và hoàn tất có kiểm soát**

- Chỉ coi phụ kiện đạt khi Sales trả `handoverGateSatisfied=true`. Kiểm tra đồng thời `SUBMITTED`, xác nhận `CONFIRMED`, tiến độ `COMPLETED`, `mandatoryItemsCompleted=true`, `qcStatus=PASSED`, có `jobCardId`, `qcInspectionId`, `qcInspectedAt`, `verifiedVersion=requestVersion` và `verifiedWorkItemsHash=workItemsHash`.
- Xác minh đủ tiền, đúng VIN, điều kiện giữ xe, bản nháp, checklist, chứng từ chữ ký và PDI. `pdiPassedSnapshot=false` trước khi hoàn tất chưa chứng minh PDI thất bại. Sales kiểm tra trực tiếp Vehicle khi xử lý. Không bỏ qua PDI hoặc coi yêu cầu đã hủy là đã miễn nghĩa vụ.
- Chỉ trên hồ sơ được phép hoàn tất, kiểm tra mã hợp đồng và VIN trong hộp xác nhận rồi bấm một lần. Đối chiếu `POST S/vehicle-handovers/{h}/complete`, đọc lại GET biên bản và hợp đồng, tải lại trang, xác nhận `COMPLETED` chỉ đọc. Mất phản hồi thì đọc lại đúng ID trước, không tự lặp POST/PATCH. Nếu chưa được phép ghi, dừng ở bước kiểm tra điều kiện và ghi **BLOCKED** cho thao tác cuối.
- Khi còn thiếu, lưu mã lỗi thực tế, ví dụ `422 HANDOVER_ACCESSORIES_NOT_READY`, `HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED` hoặc `HANDOVER_PDI_NOT_PASSED`. Không ép bấm nút bị khóa. Bài kiểm tra từ chối qua API cần dùng hồ sơ chắc chắn chưa đạt.
- Theo hướng dẫn Workshop, sau khi giao xe và có biển thật, đối chiếu `POST W/integrations/sales-deliveries/sync` cập nhật đúng VIN, biển, ngày giao và bảo hành. Đây là ca sau bàn giao chưa kiểm chứng.

### 4.4. Kiểm quyền và ghi kết quả

| Vai trò | Cần kiểm tra trên API và màn hình |
|---|---|
| Nhân viên Sales sở hữu hợp đồng | Đọc, tạo/sửa nháp, gửi và đồng bộ trong phạm vi được phép. Không tự xác nhận thay xưởng hoặc xuất kho. |
| Nhân viên Sales khác chủ | Truy cập trực tiếp yêu cầu và biên bản bị từ chối `403`. Không hiển thị dữ liệu cũ sau đổi tài khoản. |
| Quản lý Sales | Đọc được cả hai hồ sơ, thao tác theo trạng thái hợp lệ. Chưa lấy kết quả GET thành bằng chứng quyền ghi thành công. |
| Giám đốc đại lý | API Sales đọc được, ghi yêu cầu và hoàn tất bị từ chối `403`. Staff Portal hướng dẫn đăng nhập Admin Portal khi có cổng riêng. Cần kiểm tra giao diện chỉ đọc trên cổng thực tế. |
| Workshop và Parts | Cố vấn tạo hồ sơ xe, xưởng xử lý công việc, người kiểm QC ghi kết quả, thủ kho xuất hàng. Ghi bằng chứng Sales bị từ chối khi gọi thao tác riêng của xưởng/kho. |

**Mẫu ghi một dòng cho mỗi mốc** — Khi sao chép bảng này, tách riêng bước thiếu hàng, dời lịch, xuất kho, QC chưa đạt, QC đạt và bàn giao. Ghi PASS khi đủ bằng chứng cho từng cột, FAIL khi kết quả sai kỳ vọng, BLOCKED khi chưa thực hiện được vì phụ thuộc.

| Mốc, giờ, người kiểm | ID, vai trò | API, HTTP, mã lỗi | UI trước → sau, nút bàn giao | Kết quả, log/ảnh, người xử lý tiếp |
|---|---|---|---|---|
| Tạo Job Card, lần trước | `HDMB-2026-0208` | `POST W/job-cards` → `404 VEHICLE_NOT_FOUND` | Sales đã gửi, chưa có QC, vẫn khóa | FAIL lần trước. FE 2 kiểm tra VIN rồi tiếp tục bước 2 |
| Lượt tiếp theo | … | … | … | … |

Lưu riêng ID giao dịch, phiên bản, hash, kết quả trước/sau và ảnh ở cả hai phía. Che dữ liệu khách hàng trước khi chia sẻ. Không gửi mật khẩu, JWT, cookie, file cấu hình bí mật hay bản sao DB. Nếu dừng, ghi bước cuối đạt, lỗi đầu tiên còn tồn tại, số lần thử lại, thời gian đã dùng và bước tiếp theo.

### 4.5. Lưu ý về script cũ trên máy thử

Các script dưới `%TEMP%\mekong-acc-gate-20261224\` nằm ngoài Git. Người nhận trên máy khác có thể thực hiện theo các bước API và UI ở trên. Nếu dùng lại script, lấy bản đã loại thông tin đăng nhập và kiểm tra cấu hình trước khi chạy.

- `run_acc_gate_continue.ps1` và `e2e_acc_gate_continue.mjs` là bản chuẩn bị tiếp tục. **Không chạy `ALL` hoặc script khởi tạo lại dữ liệu.** Đổi các tham chiếu cổng PG cũ theo cấu hình máy thử. Kiểm tra Parts đã sẵn sàng trước khi xác nhận có giữ hàng. Không đặt lại thời gian mỗi khi chuyển chặng.
- Sau đối chiếu bằng GET, chọn `STAGE2_VEHICLE` rồi `STAGE2_JOBCARD` nếu còn thiếu. `STAGE1` có gọi POST hoàn tất để thử chặn, không dùng làm bước kiểm tra chỉ đọc. Kiểm tra lại giá trước `STAGE2_PRICING`. Đừng dùng thông tin xe mẫu hoặc biển tạm cố định mà chưa đối chiếu.
- `STAGE3` đang giả định có `GET P/reservations?...`. Chưa tìm thấy mapping này trong controller Parts của bản đang rà soát. Cần đầu mối Parts chỉ ra nguồn kiểm tra reservation hợp lệ. Nếu chưa chứng minh được nguồn giữ hàng, dừng trước khi xuất.
- `STAGE4` hiện chủ động dừng với `BLOCKED_PENDING_WORKSHOP_LINK_API`. Chỉ thay bằng quy trình Workshop xác nhận. `STAGE5` còn kiểm sai điều kiện `pdiPassedSnapshot` và có thao tác hoàn tất thật. Cần chỉnh theo bước 6, giữ nguyên điều kiện đã qua bước 4 và QC.
- Chặng UI cũ tìm mã tiếng Anh. Giao diện hiển thị “Đang chờ phụ tùng”, “Chờ kiểm tra QC”, “Đạt QC” hoặc “Không đạt QC”. Đối chiếu nhãn trong đúng khối của hợp đồng. Không dùng kết quả mock thay cho nghiệm thu xưởng.

<a id="test-thu-cong"></a>

### 4.6. Tự tay kiểm thử trên trình duyệt

**Nếu chỉ có tài khoản Sales, làm phần A trước.** Bạn có thể kiểm tra màn hình và điều kiện chặn bàn giao mà không cần chạy script. Phần B dành cho hợp đồng thử mới. Phần C cần FE 2 và FE 3 cùng thao tác trên một yêu cầu.

**Chuẩn bị** · Kiểm tra bản FE ở mục 1 và môi trường ở mục 4.2. Dùng địa chỉ Staff Portal trên môi trường cô lập. `http://127.0.0.1:15174` chỉ dùng khi máy bạn đang chạy đúng bản local. Mỗi vai trò dùng một hồ sơ trình duyệt riêng. Mở **F12 → Network → Fetch/XHR**, bật **Preserve log**. Chọn từng dòng để xem **Status**, **Payload** và **Response**. Không gửi ảnh chứa token, cookie hay thông tin khách hàng.

Bấm giờ từ lúc chuẩn bị. Tối đa **20 phút** cả lượt, trong đó kiểm tra ban đầu tối đa **5 phút**, mỗi request **10 giây**, mỗi thao tác UI **15 giây**. Chỉ thử lại **một lần trong cả lượt** sau khi đã xử lý nguyên nhân, giữ nguyên hạn chót. Hết giờ hoặc vẫn lỗi thì dừng và ghi kết quả theo mục 4.4.

#### A. Kiểm tra Sales mà không ghi dữ liệu

Dùng hồ sơ ở mục 4.1 nếu còn nguyên trạng. Nếu nhóm cấp hồ sơ khác, thay mã, VIN, SKU và số km bằng dữ liệu của hồ sơ đó.

| Bước | Thao tác trực tiếp | Kết quả cần thấy |
|---|---|---|
| A1 | Đăng nhập bằng nhân viên sở hữu hợp đồng. Trên máy thử cũ dùng `sales.staff01`. Mở **Hợp đồng mua bán** tại `/staff/sales/contracts`, tìm `HDMB-2026-0208`, bấm **Xem chi tiết**. | Đúng VIN `MR2KUAAG2N0057258`. Có hai khối **Phụ kiện trước bàn giao (Workshop)** và **Bàn giao xe**. Sai VIN hoặc không tìm thấy hồ sơ thì dừng để kiểm tra môi trường và quyền. |
| A2 | Lọc Network theo `accessory-installations`, mở phản hồi GET danh sách. So với dòng phụ kiện trên màn hình. | Ở mốc cũ có `AIRBAG-MODULE-01` × 1, bắt buộc, **Đã gửi**. Chưa có QC, `handoverGateSatisfied=false`. Nếu xưởng đã cập nhật, ghi trạng thái mới và đối chiếu cùng ID. |
| A3 | Trong **Bàn giao xe**, bấm **Sửa nháp**, đổi thử **Số km (Odometer)** từ 12 sang 13 rồi bấm **Hủy**. Bấm **Tải lại biên bản**. | Vẫn là nháp 12 km. Khi lọc `vehicle-handovers` chỉ thấy truy vấn đọc, không có PATCH. |
| A4 | Khi phụ kiện chưa đạt, xem lý do chặn và kiểm tra nút **Hoàn tất bàn giao**. | Dù đã thu đủ 820 triệu đồng, nút vẫn khóa, không mở hộp xác nhận, không gửi `POST .../complete`. Nếu nút mở sai, chụp ảnh rồi dừng. |
| A5 | Bấm **Danh sách** trên trang chi tiết, mở lại đúng mã hợp đồng, sau đó nhấn F5. Xem **Console** và **Network**. | Hai khối hiển thị đúng hồ sơ, không tự gửi lại yêu cầu, không lặp request hoặc lỗi React. Ghi riêng lỗi HTTP theo mục 5. |
| A6 | Mở cùng đường dẫn bằng nhân viên khác chủ, quản lý bán hàng và giám đốc theo cổng được cấp. Đối chiếu mục 4.4. | Nhân viên khác chủ không đọc được dữ liệu. Quản lý thấy thao tác phù hợp trạng thái. Giám đốc chỉ xem. Nếu Staff chuyển sang Admin, ghi riêng kết quả kiểm tra trên Admin. |

**Lưu ý** · Với người có quyền sửa và yêu cầu `SUBMITTED`, nút **Làm mới trạng thái** gọi `POST .../sync`. Để kiểm tra chỉ đọc, dùng F5. **Tải lại biên bản** chỉ đọc lại biên bản.

#### B. Thử tạo và gửi từ đầu trên hợp đồng thử riêng

1. Chọn hợp đồng được phép ghi, chưa có yêu cầu phụ kiện. Bấm **Tạo yêu cầu phụ kiện**. Nhập **Mã tham chiếu thỏa thuận**, **Mã SKU** mà kho đã xác nhận, **Số lượng** là 1, chọn **Bắt buộc** rồi bấm **Lưu nháp**. Kiểm tra `201`, `DRAFT` và lưu ID.
2. Bấm **Sửa nháp** trong khối phụ kiện, sửa ghi chú rồi **Lưu nháp**. Kiểm tra PATCH trả `200`, cùng ID, revision tăng. Mở lại form để đọc ghi chú đã lưu.
3. Đóng form, bấm **Gửi Workshop** một lần. Khi thấy **Đã gửi**, chuyển cho FE 2 mã yêu cầu, phiên bản, VIN và SKU. Kiểm tra bàn giao vẫn khóa. Nếu mất phản hồi, đọc lại trạng thái và đối chiếu khóa gửi theo mục 4.3 trước khi thử lại. **Bỏ qua toàn bộ phần B với `HDMB-2026-0208`.**

#### C. Cùng xưởng và kho kiểm tra từng lần đổi trạng thái

Giữ trang chi tiết hợp đồng mở ở phía Sales. Sau mỗi lần xưởng xác nhận đã cập nhật nguồn, nhân viên Sales bấm **Làm mới trạng thái** một lần, xem phản hồi `/sync`, chụp cùng lúc trạng thái phụ kiện và điều kiện bàn giao. Nếu màn xưởng hoặc kho chưa có thao tác cần thiết, ghi **BLOCKED** cho bước UI và đối chiếu API ở mục 4.3 với đầu mối phụ trách.

| Mốc | Người thao tác và màn hình | Sales cần kiểm tra |
|---|---|---|
| C1 · Tiếp nhận | FE 2 mở **Lệnh sửa chữa** tại `/staff/service/job-cards`, nhập VIN vào **Lọc theo VIN…**, bấm dòng đúng xe. Nếu chưa có lệnh, cùng cố vấn dịch vụ kiểm tra hồ sơ VIN và tạo lệnh theo bước 2 mục 4.3. | Khớp chủ xe, VIN và `jobCardId` khi xưởng liên kết lệnh. Chưa có kết quả lắp và QC thì vẫn khóa. |
| C2 · Thiếu hàng hoặc dời lịch | FE 2 cập nhật lịch và lý do theo bước 3. FE 3 kiểm tra SKU trong **Quản lý tồn kho** tại `/staff/parts/inventory`. | Khi thiếu hàng, thấy **Đang chờ phụ tùng**, đúng SKU, số thiếu, ETA từng dòng và ETA chung. Khi chỉ dời lịch, kiểm tra giờ Việt Nam và lý do. |
| C3 · Xuất hàng | FE 3 mở **Giữ hàng & xuất kho** tại `/staff/parts/outbound`, dán UUID Job Card rồi bấm **Tra cứu**. Kiểm tra giữ hàng và nguồn theo bước 4. Chỉ thủ kho được giao mới xác nhận xuất trên hồ sơ thử. | Sau khi xưởng cập nhật hết thiếu, danh sách thiếu biến mất. Ghi mã phiếu và số đã xuất. Bàn giao tiếp tục khóa khi chưa lắp xong hoặc thiếu QC. |
| C4 · Lắp và QC | FE 2 mở **Việc của tôi** tại `/staff/service/tasks`, tìm theo số lệnh hoặc VIN. Kiểm tra liên kết hạng mục theo bước 5. Người kiểm định mở **Kiểm định QC** tại `/staff/service/qc`, chọn đúng xe và ghi kết quả thực tế. | **Không đạt QC** giữ khóa. Sau khi xử lý và kiểm lại đạt, đối chiếu **Đạt QC**, mã phiếu QC và toàn bộ điều kiện ở bước 6. Nếu chưa có ca QC lỗi, ghi chưa kiểm. |
| C5 · Xác nhận bàn giao | Trên hồ sơ thử đã ký và đủ điều kiện, nếu chưa có biên bản, chọn **Tạo biên bản bàn giao**, nhập dữ liệu thực tế và URL chữ ký được cấp rồi **Lưu bản nháp**. Bấm **Hoàn tất bàn giao**, kiểm tra mã hợp đồng và VIN. | Chỉ xem hộp thoại thì bấm **Hủy**. Chỉ khi được phép kết thúc hồ sơ thử mới bấm **Xác nhận hoàn tất** một lần. Sau F5, biên bản phải là `COMPLETED`, chỉ đọc. |

**Điểm dễ nhầm khi xuất kho** · Màn Parts có mã báo giá điền sẵn và phiên bản mặc định là 1. Đối chiếu `quotationId=salesRequestId` và `quotationVersion=requestVersion` với lần giữ hàng thực tế. Nếu không xác minh được cả hai trường, dừng trước **Xác nhận xuất kho vật lý**. Không tạo thêm lần giữ hàng để thử.

Ghi một dòng cho mỗi mốc theo mẫu ở mục 4.4, kèm ảnh UI và mã HTTP. Tách kết quả UI, API và phần chưa chạy. Chỉ chốt luồng liên module khi đã đối chiếu được cùng một yêu cầu ở cả ba phía.

## 5. Bằng chứng, giới hạn và việc còn lại

### Kết quả riêng phần phụ kiện và bàn giao

| Ca | Kết quả đã ghi nhận |
|---|---|
| Kiểm thử tự động | FE client 25/25, FE giao diện 17/17 ở hai lượt riêng, type-check Sales, Staff và Admin đạt. BE Sales 60/60 theo lượt tập trung trước đó. Đây là test đơn vị, mô phỏng và phân quyền. |
| C01–C03 | PASS. Đúng hợp đồng, SKU và hai khối UI. Mở nháp 12 km rồi hủy, không ghi. Khi phụ kiện chưa đạt, nút hoàn tất bị khóa, không mở xác nhận, không phát sinh POST hoàn tất. |
| C04 | PASS trong phạm vi API bốn vai trò và thông báo chặn đăng nhập Giám đốc ở Staff. Chưa kiểm UI Giám đốc trên Admin Portal hoặc quyền ghi thành công của quản lý trong ca này. |
| C05 | PASS. Tải lại và khôi phục sau khi giả lập lỗi GET phụ kiện `503`. Có thông báo lỗi, khóa bàn giao, thử lại lấy được dữ liệu. |
| C06 | **FAIL theo tiêu chí console sạch.** Chuyển chi tiết → danh sách → chi tiết bằng liên kết đạt, không có lỗi React Hook hay `pageerror`. Lượt độc lập bật cờ phí đăng ký, không mock, không còn `503`. Còn hai `404` và hai request bị hủy. |

`404 REGISTRATION_EXPENSE_NOT_FOUND` được FE xử lý thành “Chưa lập dự toán riêng cho hợp đồng này”. `/favicon.ico` trả `404` dù Staff có `/images/brand/favicon.png`, chuyển đầu mối giao diện chung kiểm tra khai báo icon. Hai `ERR_ABORTED` thuộc logo và GET danh sách biên bản, chưa xác định nguyên nhân. Không chạy lại C01–C06 chỉ để làm sạch log.

### Tra cứu bằng chứng

Đường dẫn sau tính từ `%TEMP%` trên máy đã chạy. Nếu gửi tài liệu riêng, người nhận cần xin bản log/ảnh đã che thông tin nhạy cảm khi cần đối chiếu. Không đưa thư mục tạm vào Git.

| Nội dung | Thư mục và file |
|---|---|
| Workshop – Parts | `mekong-acc-gate-20261224/e2e-acc-gate.log` · lần dừng tại Job Card |
| Sales C01–C05 | `mekong-acc-gate-20261224/sales-fe-be-run-v2/` · hai log kết thúc `131234.log`, `131432.log`, `checkpoint.json`, `screenshots/` |
| Sales C06 | `mekong-acc-gate-20261224/c06-diagnostic/c06-diag-20261225-131818.log` và `screenshots/` cùng thư mục |
| MinIO | `mekong-signed-doc-e2e-20261224/` · `focused-v2.log`, `remaining-3-cases.log`, `two-cases-agent1.log` |
| Sales – Finance và quyền | `mekong-sales-fin-e2e-20261224/e2e-4stages.log`, `gm-review-403.log` cùng thư mục và `mekong-820m-rbac-20261224/e2e-820m-rbac.log` |
| Báo cáo và phí | `mekong-staff-rev-20261224/e2e-staff-rev-v2.log`, `mekong-reg-exp-20261224/e2e-reg-exp-v3.log` và `reg-cancelled-fin.log` cùng thư mục phí |
| PostgreSQL Finance · 11/11 PASS trên PG17 cô lập | `mekong-finance-pg-it-20261224-215037/finance-pg-it.log` |
| Lái thử và Customer | `mekong-td-assign-20261224/e2e-td-assign-final.log` và `mekong-customer-fe-agent3-20261225/` với `part4/e2e-ui-results.log`, `part4-retry/e2e-ui-results.log`, `td15_16_18/results.log` |

**Mã nguồn để đối chiếu trong repo** · [Giao diện phụ kiện](frontend/packages/sales/src/pages/sales/ContractPreDeliveryAccessories.tsx) · [Giao diện bàn giao](frontend/packages/sales/src/pages/sales/ContractVehicleHandover.tsx) · [API Sales](backend/sales-service/src/main/java/com/mekong/sales/controller/PreDeliveryAccessoryController.java) · [Điều kiện phụ kiện](backend/sales-service/src/main/java/com/mekong/sales/entity/PreDeliveryAccessoryRequest.java) · [Bàn giao xe](backend/sales-service/src/main/java/com/mekong/sales/service/VehicleHandoverService.java) · [Nghiệp vụ Workshop](backend/workshop-service/src/main/java/com/mekong/workshop/service/PreDeliveryAccessoryService.java) · [API Parts](backend/parts-service/src/main/java/com/mekong/parts/controller/JobCardOutboundController.java)
