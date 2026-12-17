# Kế hoạch lắp phụ kiện trước bàn giao — Sales B1 đã push, chờ Workshop

## 1. Mốc bàn giao ngày 17/12/2026

- Nhánh: `feature/sales-pre-delivery-accessory-installation`.
- Nền develop: `03bdb1cee80baa0971ce90faefe4bb66fa15f96e`.
- Commit code B1: **`acf37ad` — `feat(sales): add pre-delivery accessory requests and handover gate`**, đã push lên origin.
- Phạm vi commit code: 53 file thuộc BE Sales, test và migration Sales đề xuất. Không sửa Workshop/Parts/Identity/FE.
- **Sales B1 độc lập đã đạt unit/mock/security: 598/598 test PASS.**
- **Đang chờ Workshop xác nhận contract và bàn giao BE tương ứng để nối adapter HTTP thật.**
- Migration PostgreSQL, cạnh tranh DB thật, JWT liên service và Docker runtime chưa được nghiệm thu. Commit/push không đồng nghĩa đã triển khai.
- Tài liệu này cập nhật sau khi push code B1 và thay thế kế hoạch rộng trước đây. Các báo cáo/prompt cũ cần đọc theo ranh giới nghiệp vụ mới dưới đây.

## 2. Ranh giới nghiệp vụ đã được người dùng chốt

| Bên | Trách nhiệm |
|---|---|
| Sales | Ghi danh sách phụ kiện khách muốn lắp theo hợp đồng; số lượng; phần bắt buộc trước bàn giao; reference/metadata thỏa thuận. Nhận thông tin/giá/khả năng thực hiện từ Workshop để báo khách và kiểm gate bàn giao. |
| Workshop | Tiếp nhận, xác nhận khả năng thực hiện, cung cấp giá có nguồn; tạo Job Card/điều phối/lắp đặt/QC; làm đầu mối phối hợp Parts và trả kết quả tổng hợp cho Sales. |
| Parts | Phối hợp Workshop về danh mục, fitment, tồn kho, giữ/xuất/nhập vật tư, xuất từng phần và nguồn ETA. |
| Finance | Giữ luồng tiền hiện có. Không tự mở scope thu thêm/hoàn tiền/thuế từ tính năng này. |

Các quyết định cố định:

- Staff lập yêu cầu; Workshop xác nhận. Không thêm bước Sales Manager duyệt trước khi gửi Workshop.
- Sales không tự tính giá, không gọi Parts, không quản lý reservation/tồn kho hoặc tái hiện thuật toán điều phối.
- Giá Workshop trả là thông tin tham chiếu; không tự cập nhật `totalPrice`, thuế hoặc `paidAmount` của hợp đồng.
- Sales chỉ cần kết quả tổng hợp đã xác nhận, đã lắp đủ phụ kiện bắt buộc và QC đạt cho đúng request/phiên bản/phạm vi; bằng chứng chi tiết nằm ở Workshop.
- **Gate — phương án 1:** nghĩa vụ phụ kiện bắt buộc chưa hoàn tất hoặc thiếu thông tin xác minh vẫn chặn bàn giao, đến khi hoàn tất hoặc có điều chỉnh thỏa thuận được duyệt.
- Hủy request hoặc Workshop từ chối không tự xóa nghĩa vụ hợp đồng; phụ kiện bắt buộc miễn phí cũng phải được bảo vệ.
- **Bằng chứng — phương án 1:** reference và metadata tài liệu đã có; bản đầu không làm upload/private storage.
- Hai lựa chọn phương án 1 này không phải phê duyệt phương án A hủy sau xuất kho. Sales nhận outcome hủy tổng hợp; chính sách vật tư thuộc phối hợp Workshop–Parts và cần xác nhận riêng.
- B1 chưa thêm endpoint tự miễn nghĩa vụ. Cách ghi nhận/kiểm chứng điều chỉnh thỏa thuận được duyệt cần chốt phạm vi riêng trước khi bổ sung.

## 3. Sales B1 đã có trong source

- Request/items và operation bền vững; revision cho sửa draft, requestVersion và workItemsHash cho phạm vi đã gửi.
- Nguồn contract/VIN/customer/owner lấy server; model/variant qua `VehicleClient.findByVin()`.
- Create/list/detail/patch/submit/sync/cancel và source-snapshot theo phiên bản.
- TX1 lưu lệnh → HTTP ngoài transaction/row lock → TX2 áp kết quả; retry dùng lại operation ID.
- Chống late ACK hồi sinh request hủy; kiểm identity/version/hash/sequence, conflict khi cùng sequence khác nội dung.
- Hủy đúng remote version khi đang soạn phiên bản mới; outcome pending không mở gate, CANCELLED là trạng thái kết thúc.
- Reopen xóa hiệu lực giá/xác nhận/QC cũ khỏi kết quả hiện hành, giữ sequence và dấu đối chiếu remote snapshot.
- Gate giữ nghĩa vụ ở request đã hủy/phiên bản trước; request thay thế phải đáp ứng phụ kiện và số lượng bắt buộc còn lại.
- JWT/owner được kiểm; role Workshop chỉ được đọc source-snapshot tối thiểu, không được mở quyền sang API Sales khác.
- Adapter hiện là `UnavailableWorkshopPreDeliveryClient`, trả `503 WORKSHOP_SERVICE_UNAVAILABLE`; không có kết quả CONFIRMED/COMPLETED giả trong sản phẩm.
- Cấu hình `sales.workshop.pre-delivery-enabled=false`, base URL mặc định rỗng. Chỉ bật cờ không tạo ra HTTP adapter thật; còn cần triển khai sau khi contract được xác nhận.

Mã nguồn chính: [service](backend/sales-service/src/main/java/com/mekong/sales/service/PreDeliveryAccessoryService.java), [controller](backend/sales-service/src/main/java/com/mekong/sales/controller/PreDeliveryAccessoryController.java), [gate bàn giao](backend/sales-service/src/main/java/com/mekong/sales/service/VehicleHandoverService.java), [DTO tổng hợp Workshop](backend/sales-service/src/main/java/com/mekong/sales/client/WorkshopSummarySnapshot.java), [chuẩn hash](backend/sales-service/src/main/java/com/mekong/sales/util/PreDeliveryWorkItemsHasher.java).

## 4. API Sales đã triển khai ở B1

Path dưới đây nằm sau `/api/v1/sales`. API có source và kiểm thử không đồng nghĩa đã smoke trên DB/runtime thật.

| Method | Path | Quyền / Điều kiện |
|---|---|---|
| POST | `/contracts/{contractId}/accessory-installations` | CAR_SALES_STAFF owner / SALES_MANAGER; tạo draft |
| GET | `/contracts/{contractId}/accessory-installations` | Staff owner / Manager / GENERAL_MANAGER |
| GET | `/accessory-installations/{salesRequestId}` | Staff owner / Manager / GENERAL_MANAGER |
| PATCH | `/accessory-installations/{salesRequestId}?expectedRevision={revision}` | Staff owner / Manager; bắt buộc revision hợp lệ |
| POST | `/accessory-installations/{salesRequestId}/submit` | Staff owner / Manager; Idempotency-Key |
| POST | `/accessory-installations/{salesRequestId}/sync` | Staff owner / Manager; nhận kết quả qua client Workshop |
| POST | `/accessory-installations/{salesRequestId}/cancel` | Staff owner / Manager; Idempotency-Key |
| GET | `/pre-delivery-accessories/{salesRequestId}/source-snapshot?requestVersion={v}` | Staff owner / Manager / SERVICE_ADVISOR / FOREMAN_QC |

- Response theo envelope Sales `{data, message?, meta?}`; lỗi theo quy ước Sales hiện có.
- Response request có `revision`; PATCH thiếu/sai expectedRevision trả 400, revision cũ trả 409.
- Source-snapshot không cấp cho SYSTEM_ADMIN/GENERAL_MANAGER chỉ vì họ có role đó; dev headers không giả được role Workshop.
- PUT/GET/cancel sang Workshop hiện đi qua port nội bộ và adapter unavailable. DTO wire vẫn chờ Workshop xác nhận.

## 5. Điều kiện gate bàn giao

Giữ nguyên `FULLY_PAID`, `paidAmount >= totalPrice` và PDI PASSED. Kết quả phụ kiện hiện hành phải thỏa:

1. Yêu cầu ở trạng thái phù hợp, không đang gửi/hủy hoặc đã bị hủy.
2. Workshop xác nhận `CONFIRMED`.
3. `executionStatus=COMPLETED`, `mandatoryItemsCompleted=true`, `qcStatus=PASSED`.
4. Có tham chiếu QC/thời điểm QC; verifiedVersion và verifiedWorkItemsHash khớp phiên bản/phạm vi hiện hành.
5. Request thay thế hoặc phiên bản mới không làm mất nghĩa vụ bắt buộc đã ghi nhận trước đó.

ACK, có giá, đủ hàng hoặc đã xuất kho không thay thế kết quả lắp đủ/QC đạt. Sales không cần dữ liệu kho để kiểm gate. Lock order Sales giữ `contract → handover → accessory_request → reservation`; chưa có bằng chứng cạnh tranh PostgreSQL thật.

## 6. Yêu cầu BE Workshop còn cần bàn giao

Sales chỉ cần gọi ba API dự kiến tại `/api/v1/services/pre-delivery-accessories`:

| Method | Path | Kết quả cần thống nhất |
|---|---|---|
| PUT | `/{salesRequestId}` | ACK tiếp nhận phiên bản; chưa phải xác nhận thực hiện |
| GET | `/{salesRequestId}` | Kết quả tổng hợp mới nhất đã commit |
| POST | `/{salesRequestId}/cancel` | Nhận lệnh hủy và trả outcome tổng hợp |

Không thêm GET `/summary` song song khi chưa có thống nhất mới.

Workshop cần xác nhận:

- [ ] Payload nguồn: request/version/hash, contract/VIN/customer/owner/model/variant, danh sách phụ kiện/số lượng/bắt buộc, reference/metadata thỏa thuận.
- [ ] Role chuẩn `CAR_SALES_STAFF`, Sales Manager; quyền Advisor/Foreman cho thao tác Workshop; đối chiếu Staff-owner từ nguồn Sales, kể cả replay.
- [ ] DTO tổng hợp: identity/version/hash/sequence; confirmation; sourcedPricing nullable có nguồn/tham chiếu; executionStatus; mandatoryItemsCompleted; qcStatus; JobCard/QC reference; verifiedVersion/hash; thời gian và cancellation.
- [ ] Giá chỉ để Sales báo khách; không dùng 0 thay cho chưa có giá, không tự đổi tiền hợp đồng Sales.
- [ ] Kết quả xác nhận/QC gắn đúng phạm vi; bảo vệ kết quả hoàn tất khỏi thay đổi qua đường API cũ làm Sales giữ kết quả đã mất hiệu lực.
- [ ] eventSequence tăng xuyên phiên bản; GET cùng sequence có nội dung bất biến; replay cùng operation/payload không tạo trùng.
- [ ] Cancel đến trước PUT/late ACK; outcome có cancelOperationId gốc; outcome từ chối đã commit vẫn GET được sau HTTP 409.
- [ ] Dữ liệu Job Card/nhân sự thật, không tạo customer_vehicles giả hoặc trộn namespace; giữ unique open VIN.
- [ ] Guard các đường status/task/cancel/handover/QC/billing cũ; không thu trùng khoản thuộc hợp đồng Sales.
- [ ] OpenAPI/payload mẫu, enum/nullability, envelope/error/HTTP code, ma trận quyền, nhánh/HEAD, migration và log test đúng phiên bản.

Workshop tự phối hợp Parts về fitment, giữ/xuất/nhập vật tư, ETA và phân quyền kho; không yêu cầu Sales xây phần đó. Contract Workshop cũ mới là đầu vào thiết kế, không phải bằng chứng đã có BE hoặc đã chạy tích hợp thật.

## 7. Bằng chứng kiểm thử B1

- JDK 21.0.10; từ `backend/`: `mvn -B -pl sales-service -am test`.
- Kết thúc `2026-12-17T02:28:26+07:00`, thời gian 04:40, **BUILD SUCCESS**.
- Sales **598 tests, 0 failures, 0 errors, 0 skipped**; Leader đối chiếu log, Surefire XML và hash production chính.
- 13 test context cũ chỉ bổ sung mock repository cần thiết, không giảm assertion hoặc bỏ test.
- Evidence `task-204.log` giữ ngoài repo; SHA-256 `58AC04FAE86A0511C5D748BE49A02FC7AFC0CF7AC16D59C667AB984D142F04C8`.
- Đây là unit/mock/security; JWT ký thật trong test với JWKS in-process không thay cho nghiệm thu Identity–Sales–Workshop đang chạy thật.
- Không chạy lại test chỉ vì cập nhật tài liệu; source chính vẫn khớp bản đã kiểm.

## 8. Migration và các phần chưa nghiệm thu

[037_sales_pre_delivery_accessories.sql](<Data Mekong-Auto/postgresql/migrations/037_sales_pre_delivery_accessories.sql>) hiện là migration đề xuất trong source, chưa áp DB hoặc đăng ký bootstrap. Có ba bảng requests/items/operations; không backfill phụ kiện giả từ tổng tiền.

- [x] Sales B1 độc lập và security.
- [x] Full Maven suite 598/598 PASS.
- [x] Commit code B1 và push nhánh tính năng.
- [ ] PostgreSQL 17 cô lập: migration apply/replay/negative guard, mapping ddl-auto=validate, revision/lock/race thật.
- [ ] Contract tổng hợp cập nhật được Workshop xác nhận.
- [ ] Adapter HTTP thật, forward Bearer và xử lý lỗi theo contract đã xác nhận.
- [ ] Tích hợp Sales–Workshop có JWT thật; kiểm mất response, replay, version và gate xuyên service.
- [ ] Docker smoke, CI và deployment tương ứng được xác minh.

Chỉ clone source chưa đủ để DB existing có bảng mới. Không áp migration hoặc chạy runtime từ kế hoạch này khi chưa có lệnh phù hợp; không chạy lại base seed hoặc xóa volume để nâng DB.

## 9. Thứ tự tiếp tục

1. Nhận contract cập nhật và mốc code/bằng chứng Workshop; hợp nhất DTO/error/RBAC tối thiểu.
2. Kiểm migration và cạnh tranh DB Sales cô lập khi được giao; có thể tách khỏi tiến độ Workshop.
3. Bổ sung adapter thật sau khi contract được xác nhận, rồi kiểm tích hợp đúng artifact/config.
4. Docker smoke/triển khai và PR/merge chỉ theo phạm vi được giao tiếp theo. Chưa merge develop hoặc xác minh CI mới.
5. Điều phối agent và trao đổi các nhóm qua người dùng theo AGENTS.md.

Luồng [đồng bộ xe/chủ xe sau bàn giao](SALES_WORKSHOP_YEU_CAU_DONG_BO_SAU_BAN_GIAO.md) là công việc riêng, không thay thế kế hoạch này.
