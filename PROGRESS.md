# Mekong Auto 3S — Tiến độ Sales

## Nghiệm thu FE Sales và Finance — 24/12/2026

- Nhánh hiện tại `feature/fe-sales-contracts-payments-reports` tại `96debd8`, đã push theo lệnh người dùng. FE hợp đồng, thu tiền, duyệt và báo cáo nằm trong `c55e95e`. Commit `96debd8` bổ sung kiểm tra object MinIO trước khi xác minh bản ký.
- Đã chốt ca ký qua Staff Portal và Admin Portal trên môi trường cô lập. PDF hợp lệ tải xuống khớp SHA-256 và xác minh trả `200 VERIFIED`. Ca thiếu object trả `404 CONTRACT_SIGNED_DOCUMENT_NOT_FOUND`, giữ nguyên workflow và `signedAt` rỗng. Bằng chứng `%TEMP%\mekong-signed-doc-e2e-20261224\two-cases-agent1.log`, SHA-256 `01CD0C074E94F7820BA97B21C74DCAC5BBFBADBC8594406ED692EC2AC02E2674`.
- Nghiệm thu tích hợp FE Sales, Identity, Sales, Finance và MinIO đạt trên môi trường cô lập tại `96debd8`, với AI scoring tắt. Luồng báo giá, giữ VIN, thu cọc, ký qua MinIO và thu theo đợt đã chạy. Với hợp đồng `HDMB-2026-0202` trị giá 1.415.000.000 VND, lần thử lại sau mất phản hồi giữ nguyên `Idempotency-Key` và `transactionId`. Sau cọc và đợt đầu, Sales và Finance cùng ghi nhận 250.000.000 VND. Sau đợt cuối, hợp đồng `FULLY_PAID`, số dư bằng 0. Log `%TEMP%\mekong-sales-fin-e2e-20261224\e2e-4stages.log`, SHA-256 `DED648EFF525F1678E1029890ED1EA308F5ED31E45767055E6D730AF34CA0C34`.
- Kiểm thử bổ sung đạt trên Staff Portal khi tạo và trình báo giá, giữ VIN và tạo hợp đồng nháp. Tổng giá trị, đã thu và còn phải thu trên UI khớp API ở ba mốc trên ba hợp đồng: sau cọc, sau thu một phần và tất toán. `GENERAL_MANAGER` nhận `403` khi gọi API duyệt báo giá. Trên hợp đồng `HDMB-2026-0203`, gọi đúng `POST .../workflow/review` với `decision=APPROVE` trả `403`, giữ `contractStatus=DRAFT` và workflow `PENDING_REVIEW`. Bằng chứng cùng thư mục gồm `e2e-supplement.log` cho các ca giao diện và `gm-review-403.log` cho ca duyệt hợp đồng, SHA-256 `6D1A6E2642509CBEBEE6EFC2FFD6BBB4B4E27E62238570FAD331E38050AD3945`.

## Merge develop mới nhất vào phụ kiện — 17/12/2026

- Người dùng giao fetch/merge develop, commit/push lại nhánh phụ kiện. `origin/develop` mới nhất đã lấy là `93ac57f2f7c86dfc7aace32028b44f5f8934df85`; nền nhánh `82d6dfc`. Merge không xung đột, 100 file upstream (Workshop/AI/devops/migration), không đổi Sales/common-library/backend pom.
- Maven JDK21.0.10 sau merge: `mvn -B -pl sales-service -am test`, 609 tests, 0 failures/errors/skipped, BUILD SUCCESS lúc `2026-12-17T12:47:56+07:00`, thời gian01:57. Log ngoài repo `%TEMP%\mekong-sales-accessory-develop-20261217-124553\maven-sales-test.log`, SHA256 `B25AAA09FCE96F89E66B109722C459122D4703A0AC9F41CF926ED97F4BBDFB83`.
- Không chạy suite Workshop/AI, không DB/migration/runtime hoặc E2E liên service; giữ nội dung upstream, không sửa hộ module khác. Chỉ merge develop vào feature, không merge ngược feature vào develop. Các trạng thái chưa có code Workshop/chưa merge develop bên dưới là lịch sử trước merge; không suy nguồn mới đã runtime PASS.

## B2 phụ kiện đã commit/push — 17/12/2026

- Theo lệnh người dùng, code B2 `ac1974e` đã push lên `origin/feature/sales-pre-delivery-accessory-installation`, nền dd6c848;15 file/1177 dòng thêm/66 dòng bỏ. Bao gồm HTTP adapter opt-in, ACK riêng, Idempotency-Key/Bearer, config/test/docs và ACK transaction/gate JobCard.
- Đã đối chiếu15 hash khớp task-357 đã609/609 unit/mock HTTP/security PASS. Không thay source hoặc chạy lại suite sau test; ngữ cảnh đóng gói riêng sau code. Không stage log/dump/credential hoặc nhánh deliveries.
- ACK wire vẫn chờ Workshop xác nhận. Chưa DB/migration037/runtime/consumer liên service/CI mới hoặc merge develop. Adapter vẫn mặc định unavailable, không tự bật deployment. Các ghi B2 uncommitted phía dưới là lịch sử trước push.

## Quay lại phụ kiện — triển khai adapter B2 theo contract ngày17/12

**Leader chốt B2 PASS unit/mock HTTP/security — task-357:** Nhánh phụ kiện nền dd6c848, JDK21.0.10 Maven kết thúc2026-12-17T12:11:42+07:00,609/609,0failures/errors/skipped,BUILD SUCCESS sau01:40. Leader đọc log, kiểm9 hash cuối và code ACK commit-then-throw/optional fields đúng báo cáo. Surefire còn2 XML deliveries21 tests của nhánh nguồn; chỉ tính các class Running trong task-357 được609, không nhầm630. Test binding context và timeout isolation đã đạt.

- Evidence ngoài repo `C:\Users\pc\.gemini\antigravity\brain\a4cce744-5fc3-4fb8-a5ab-5c93cbdf28f4\.system_generated\tasks\task-357.log`,SHA256 `2748DBF547D866C3D81B0F82DCF59293A9BE7FF8CD9FFDA0BC4DE300C2DD378C`.
- Chưa commit/push adapter B2. ACK JSON/envelope vẫn là mẫu đề xuất cần Workshop xác nhận; chưa SQL/migration037/commit durability/concurrency PostgreSQL và Workshop/Parts/Identity/Docker thật. Không suy mock HTTP PASS thành nối thật hoặc hai DB đã commit. Các lỗi task-327 phía dưới là lịch sử đã sửa; không chạy thêm suite khi source không đổi.

**Review code B2 task-327:** Source ACK/port/adapter/config/service/gate/test/docs đã có; JDK21.0.10 Maven tại11:53:41+07:00 ngày17/12 chạy605 test, 1 failure, 60 errors, 0 skipped. Leader kiểm log/hash15 file đều khớp.60 errors do ConfigurationProperties record có constructor phụ không chỉ định constructor binding;1 failure timeout handler đơn luồng làm case malformed cũng timeout. Agent2 sửa properties binding + HttpServer test isolation. Leader bổ sung Agent1: optional contractId/vin không được ép bắt buộc khi chưa có xác nhận wire, và mark failure trong validateSubmitAck rồi throw cùng TX2 sẽ rollback trạng thái; phải commit kết quả trước khi trả lỗi, không coi mock in-memory là DB durability. B2 NOT READY, chưa schema/DB/runtime/Workshop thật; mẫu ACK exact/envelope còn chờ xác nhận. Baseline598 không là kết quả code B2 mới.

- Đã chuyển về `feature/sales-pre-delivery-accessory-installation` tại dd6c848, working tree sạch trước cập nhật. B1 baseline598/598 PASS; nhánh nguồn API đã push tới1c45195 vẫn tách riêng, không dùng619 test bên đó thay test phụ kiện.
- Leader đọc cả contract Workshop–Sales và Workshop–Parts. Sales chỉ làm HTTP tới3 route Workshop: PUT ACK-only, GET aggregate, POST cancel; gửi operation UUID qua Idempotency-Key, Bearer phiên người dùng. Workshop tự gọi Parts API jobCardId hiện có, catalog/retailPrice snapshot/PO/ETA/release/issue; Sales không triển khai hoặc kiểm giả thành công những việc đó.
- Giao qua người dùng: Agent2 chốt DTO ACK/port trước, Agent1 sửa orchestration/service/gate/tests, Agent2 adapter/config/HTTP tests/docs, Agent3 review/Maven sau dừng sửa. ACK exact JSON/envelope chưa có mẫu trong contract: ghi giả định nội bộ và câu hỏi cụ thể cần Workshop xác nhận, không parse ACK thành snapshot eventSequence0/null giả. GET/cancel vẫn aggregate; không đổi hasher/payload đã đóng băng.
- Mặc định adapter unavailable, opt-in config an toàn/timeout hữu hạn; token chỉ lấy phiên JWT/Bearer hiện tại, không ghi/log/lưu token, không redirect credentials. Pending/retry/late ACK/cancel/version phải giữ đúng; gate phải có JobCard/QC reference, lắp đủ/QC đúng version/hash và tiền/PDI. Không tự mở policy kho A/B, miễn nghĩa vụ hoặc gọi Parts.
- Chưa có code B2 phụ kiện trong lượt Leader, chưa DB/runtime/migration/commit/push/merge develop. Migration037 giữ nguồn cũ đề xuất. Các ghi chú tạm dừng/chưa có contract phía dưới là lịch sử trước lệnh tiếp tục.

## Đã push Sales B1 — 17/12/2026

- Người dùng giao Leader commit/push rồi cập nhật kế hoạch. Code B1 đã push ở `acf37ad` lên `origin/feature/sales-pre-delivery-accessory-installation`, từ develop `03bdb1c`; 53 file code/test/migration đề xuất. Hash code chính vẫn khớp bản task-204 đã PASS 598/598.
- Tài liệu [kế hoạch](KE_HOACH_LAP_PHU_KIEN_TRUOC_BAN_GIAO_CHO_WORKSHOP.md) đã viết lại theo phạm vi thu gọn, API Sales thực tế, kết quả test, checklist chờ Workshop và PostgreSQL chưa kiểm; ba file ngữ cảnh cập nhật mốc bàn giao. Phần tài liệu đóng gói riêng sau commit code.
- Chưa chạy lại test vì không đổi source sau suite PASS; chưa apply migration/khởi động runtime/merge develop hoặc xác minh CI mới. Adapter vẫn unavailable; chờ contract và BE Workshop để tích hợp thật. Mô tả uncommitted/lỗi cũ dưới đây là lịch sử trước push.

## Bước A phụ kiện trước bàn giao — chốt lại phạm vi 17/12/2026

**CHỐT B1 Sales độc lập: PASS unit/mock/security — task-204:** JDK21.0.10, từ backend/ chạy `mvn -B -pl sales-service -am test`, kết thúc 2026-12-17T02:28:26+07:00 sau 04:40: 598 tests, 0 failures, 0 errors, 0 skipped, BUILD SUCCESS. Leader kiểm trực tiếp log và tổng Surefire XML đều khớp; review diff 13 context chỉ thêm 41 dòng mock, không xóa/sửa assertion. Các production hash controller/security/service/entity/gate và migration 037 khớp báo cáo. 60 context errors của task-181 đã hết, các lỗi cũ phía dưới là lịch sử.

- Evidence ngoài repo: `C:\Users\pc\.gemini\antigravity\brain\a4cce744-5fc3-4fb8-a5ab-5c93cbdf28f4\.system_generated\tasks\task-204.log`, SHA-256 `58AC04FAE86A0511C5D748BE49A02FC7AFC0CF7AC16D59C667AB984D142F04C8`. Hash chuẩn PromotionHttpPrecisionIntegrationTest trên đĩa là `DFB8B47F1FCC6D4F16A07FFCD29E49BAD2953D41A1BC8AB8F6198F0FE3F89CE5`; chuỗi trong báo cáo bị thiếu ký tự cuối, không phải source drift.
- Source chưa commit/push, HEAD nền vẫn `03bdb1cee80baa0971ce90faefe4bb66fa15f96e`. Không chạy thêm build/test sau khi suite đạt và chưa có thay đổi source mới. Chưa apply/replay migration 037/ddl-auto validate hoặc kiểm lock PostgreSQL thật; chưa adapter HTTP Workshop/JWT liên service/Docker runtime. Cần contract Workshop cập nhật trước tích hợp thật; không suy test mock là nghiệm thu môi trường. B1 PASS không cấp quyền tự mở DB/runtime/commit/push hoặc phase tiếp theo.

**Mốc mới nhất task-181 (2026-12-17T02:13:23+07:00):** Đã hết lỗi compile và matcher trùng. Suite Sales: 598 tests, 0 failures, 60 errors, 0 skipped; sáu class B1/liên quan đạt 51/51. Leader đọc root cause log và Surefire XML xác nhận errors ở 13 SpringBootTest cũ exclude datasource/JPA; chưa có mock ba repository phụ kiện. Hash service/SecurityConfig/VehicleHandoverServiceTest khớp báo cáo Agent 3. Rà thêm dependency cho thấy ContractSignFeatureSecurityTest và SalesFeatureGateIntegrationTest cũng thiếu ContractItemRepository (EntityManager/PlatformTransactionManager đã có). Giao Agent 1 sửa riêng test harness 13 file và hai mock còn thiếu, giữ production và assertions; Agent 3 kiểm lại rồi chạy Maven toàn suite. Chưa có lỗi assertion trong lượt này nhưng chưa PASS B1; DB/migration/concurrency và Workshop thật vẫn chưa nghiệm thu. Các lỗi compile/task-162 dưới đây là lịch sử đã xử lý.

**Mốc kiểm mới nhất task-162 (2026-12-17T01:59:52+07:00):** Maven JDK21.0.10 main compile 292 file PASS, testCompile 80 file FAIL tại VehicleHandoverServiceTest:389/408/433/454 vì ba method test và helper readyAccessoryRequest khai báo hai lần; chưa chạy test Sales. Leader đã đọc log task-162.log ngoài repo và đối chiếu hash service/gate/test/security khớp báo cáo. Mapping revision, replacement obligation và prior-version same-sequence/rejected fallback đã có trong source. SecurityConfig hiện có bốn cụm matcher phụ kiện (source-snapshot ở 91/133/162/202), khác với báo cáo nói hai; chỉ giao dọn về một cụm, không đổi policy. Agent 1 giữ một bản mỗi test/helper; Agent 2 giữ một cụm matcher đúng thứ tự; Agent 3 đợi source cuối rồi chạy lại Maven. B1 NOT READY, chưa có kết quả test mới hoặc nghiệm thu DB/Workshop thật; các lỗi mapping còn ghi phía dưới là lịch sử trước lượt compile này.

**Review vòng sửa B1 tiếp theo:** Agent 1 đã sửa static helper/cancellation outcome, cancel remote-version, reset giá khi reopen và gate nghĩa vụ miễn phí khi chỉ có request hủy. Agent 2 đã có controller, URL/converter/actor security, config unavailable và test Đợt 2. Chưa chạy Maven mới; source vẫn thiếu req.getRevision() trong toResponse nên chưa biên dịch được. Agent 3 đang chờ sửa mapping, chưa có số test mới.

- Leader chưa chấp nhận đánh giá PASS request thay thế: VehicleHandoverService vẫn return khi active request ready trước khi kiểm nghĩa vụ của request hủy trước đó; case request cũ bắt buộc camera, request mới chỉ lắp thảm có thể lọt gate. Chỉ có test canceled-only, chưa chứng minh replacement giữ đủ nghĩa vụ.
- Leader bổ sung: validateAndApplyPriorVersionCancellation chỉ chặn sequence nhỏ hơn, không so cùng sequence khác nội dung; outcome REJECTED_BY_WORKSHOP khi hủy v1 còn đưa local draft v2 sang SUBMITTED dù v2 chưa gửi. Cần regression tests tương ứng. Agent 2 dọn matcher phụ kiện trùng; Agent 3 sau báo cáo sửa cuối của cả hai tiến hành review/Maven đã được giao, không chờ hỏi lại quyền. B1 NOT READY; các trạng thái thiếu Đợt 2 dưới đây là lịch sử trước báo cáo này.

**Review code B1 qua báo cáo mới:** HEAD vẫn `03bdb1cee80baa0971ce90faefe4bb66fa15f96e`; Agent 2 Đợt 1 và Agent 1 đã có source uncommitted. Đợt 2 controller/security/config/tests HTTP chưa có. Agent 3 chạy `mvn -B -pl sales-service -am test` bằng JDK21.0.10, kết thúc 2026-12-17T01:29:09+07:00, BUILD FAILURE ở testCompile do static helper tham chiếu instance contractId tại PreDeliveryAccessoryServiceTest:367; chưa chạy test Sales. Log task-107.log tại thư mục evidence Agent 3 đã báo; Leader đã đọc log và đối chiếu đúng hash service/test/gate. Không chạy lại Maven hoặc sửa source trong lượt Leader.

- Blockers Leader bổ sung từ source: pending/unknown cancellation outcome bị đổi CANCEL_PENDING về SUBMITTED; gate chỉ tìm ACCESSORY tiền dương khi không có request active nên bỏ sót nghĩa vụ bắt buộc đã ghi nhận ở request bị hủy nhưng miễn phí; cancel draft v2 sau khi đã gửi v1 phải hủy đúng phiên bản từ xa, không chỉ gửi v2 chưa từng được Workshop nhận.
- Cần sửa thêm: reopen v+1 xóa giá/cancellation cũ, giữ sequence tăng toàn request; PATCH phải có revision trả cho caller và precondition bắt buộc ở API; source-snapshot không tự mở cho SYSTEM_ADMIN/GM theo đề xuất Agent 3. Đợt 2 dùng Staff-owner/Manager/Advisor/Foreman cho source tối thiểu, GM chỉ đọc API Sales thông thường. Chưa được tự thêm đường miễn nghĩa vụ; việc chưa có đường điều chỉnh thỏa thuận là giới hạn cần chốt riêng, không giao sửa bằng endpoint miễn trừ mới.
- Luồng triển khai tiếp: Agent 1 sửa nghiệp vụ/test; Agent 2 hoàn thiện Đợt 2 cùng revision response/test contract; Agent 3 đợi cả hai dừng sửa rồi kiểm lại và chạy Maven. B1 NOT READY; DB PostgreSQL/migration và Workshop/JWT liên service chưa nghiệm thu. Các ghi chú chưa có code dưới đây là lịch sử trước báo cáo này.

**Cập nhật lệnh mới:** người dùng yêu cầu đoạn ngắn gửi Workshop và prompt để phần Sales độc lập được làm trước, Workshop bổ sung sau. Leader soạn prompt B1 cho DTO/port/hash, nghiệp vụ/persistence/gate, controller/security và kiểm thử Sales. Chưa ai triển khai B1 tại thời điểm cập nhật này; chưa mở adapter live/DB/runtime/commit/push. Các ghi chú “chưa Bước B” phía dưới là kết luận ở vòng review trước. Agent 3 chỉ chạy Maven sau khi hai agent dừng sửa; SQL chỉ là đề xuất, không áp DB. Contract Workshop và tích hợp thật vẫn chưa xác nhận.

- Git đã kiểm: `feature/sales-pre-delivery-accessory-installation`, HEAD `03bdb1cee80baa0971ce90faefe4bb66fa15f96e`, nền develop. Trước cập nhật ngữ cảnh chỉ có file kế hoạch phụ kiện untracked. Chưa code, build/test, DB, Docker, commit/push trong đợt này.
- Đã đọc contract thiết kế Workshop và ba báo cáo khảo sát qua người dùng. Chúng là bằng chứng thiết kế/static source, không chứng minh tính năng đã triển khai hoặc runtime PASS. Người dùng yêu cầu tiếp tục Bước A với phạm vi thu gọn dưới đây.
- Sales ghi danh sách phụ kiện theo hợp đồng; nhận thông tin/giá/khả năng thực hiện Workshop để báo khách; nhận kết quả tổng hợp đúng phiên bản để kiểm gate. Không tính giá, sửa tiền hợp đồng hoặc thực hiện nghiệp vụ kho.
- Loại khỏi thiết kế Sales: client Parts, quantity reserved/issued/released, reservation/stock ledger, xuất từng phần, thuật toán ETA/fitment và điều phối Job Card. Workshop chịu trách nhiệm phối hợp Parts và chứng minh kết quả tổng hợp của mình.
- Giữ các bảo vệ tích hợp Sales: JWT/owner, nguồn contract/VIN/customer/owner từ server, request/version/phạm vi bất biến khi gửi, idempotency/retry và HTTP ngoài transaction, chặn kết quả cũ/late ACK, gate cạnh tranh create/submit/cancel/complete. Mức dữ liệu/tables/hash chỉ đề xuất đủ cho các bảo vệ này, không mặc định cần năm bảng hoặc snapshot kho đầy đủ.
- Quyết định người dùng: giữ chặn khi phụ kiện bắt buộc chưa hoàn tất/thiếu chi tiết; chỉ mở khi hoàn tất hoặc có điều chỉnh thỏa thuận được duyệt. Hủy yêu cầu/từ chối thực hiện không tự miễn nghĩa vụ. Hợp đồng cũ thiếu chi tiết không được tự gán mã phụ kiện/tính bắt buộc từ tổng ACCESSORY; cần đối chiếu thỏa thuận.
- Quyết định người dùng: bằng chứng dùng reference/metadata tài liệu có sẵn, không làm upload mới. Giá Workshop là thông tin có nguồn, không thành cơ chế định giá hoặc tự cập nhật hợp đồng Sales.
- Còn cần hợp nhất: DTO kết quả tổng hợp Workshop (đã xác nhận/lắp đủ/QC đạt gắn đúng phiên bản/phạm vi), thông tin giá/khả năng thực hiện, source-snapshot tối thiểu/RBAC, sửa-gửi lại/hủy và cơ chế xác minh điều chỉnh thỏa thuận. A/B hủy sau xuất kho chưa chốt, không tự coi hai lựa chọn trên là chọn A.
- Phân công Bước A qua người dùng: Agent 1 thu gọn nghiệp vụ/schema/gate; Agent 2 thu gọn contract/client/security và chuẩn đối chiếu dữ liệu; Agent 3 review hai thiết kế cùng ranh giới nghiệp vụ. Chưa duyệt Bước B. Contract Parts chi tiết và migration Workshop thuộc đầu mối Workshop–Parts, không yêu cầu Sales tự triển khai.
- Review báo cáo thu gọn: Agent 1 vẫn đề xuất kết quả lắp/QC theo dòng trong Sales và endpoint Manager miễn trừ mới; các phần này chưa được duyệt. Agent 2 còn mâu thuẫn giữ nguyên CurrentActorProvider (vẫn lọc bỏ role Workshop) và bỏ qua mọi sequence bằng sau hoàn tất (phải phát hiện cùng sequence khác nội dung). Agent 3 chưa nhận báo cáo Agent 1–2 nên chưa review interface/ownership của họ.
- Theo yêu cầu người dùng, Leader soạn yêu cầu BE Workshop trong hội thoại để người dùng chuyển: thống nhất PUT tiếp nhận, GET kết quả tổng hợp tại path gốc, POST cancel; dữ liệu nguồn theo phiên bản, giá có nguồn, xác nhận/lắp đủ/QC và kết quả hủy bền vững. Không tự gửi cho nhóm, không coi là Workshop đã đồng ý hoặc tính năng đã triển khai. Cần Workshop trả contract cập nhật và bằng chứng đúng nhánh/HEAD khi hoàn tất; chưa mở Bước B Sales.

## Bàn giao source lên nhánh mới — 12/12/2026

- **Mốc hiện tại:** `feature/sales-lead-contact-delivery` tại `09c4ebc6a4cce22a12ac594b1c6978d6aefb465e`. **Đã push** `d2bf361` và `09c4ebc` lên nhánh cùng tên. Chưa xác minh CI mới, PR/merge develop hoặc deployment nhóm. Lượt này chỉ cập nhật ba tài liệu, không chạy lại test/runtime và chưa commit/push phần tài liệu mới.
- Theo đính chính của người dùng, đích triển khai của nhóm là Docker. Đã bổ sung hướng dẫn Compose fresh/existing, Docker-native và helper `sales_docker_db.py` chạy SQL trong container bằng Unix socket, backup ngoài repo và tách manifest/backfill. Windows DB đã cập nhật không đồng nghĩa Docker volume đã cập nhật; chưa tác động volume existing của người dùng.
- Bộ Docker mở rộng đã **30 case PASS**, kiểm cả helper/backup restore/migration replay/backfill qua container. Code BE/FE không đổi trong lần bổ sung Docker; giữ kết quả gói nền 564 BE/55 FE. Hướng dẫn có cách dùng Docker-native không cần Python/psql host và helper Python tùy chọn có backup tự động.
- Nhánh `feature/sales-lead-contact-delivery` từ `53240d0`. Đã tích hợp develop `b99609f`, test-drive `411d1cc`, báo giá `4d0e3ab`; giữ cả catalog adapter mới và batch lookup P26. Người dùng giao Leader trực tiếp đóng gói/commit/push, loại trừ file prompt và dữ liệu máy cá nhân.
- Source có seed 400 contact từ đúng Customer, không gán contact giả cho 600 Lead còn lại; migration `026_sales_vin_mhf.sql`; bộ input/backfill manifest thủ công mặc định ROLLBACK, hướng dẫn [LEAD_CONTACT_DELIVERY.md](<Data Mekong-Auto/postgresql/upgrades/LEAD_CONTACT_DELIVERY.md>) và test Docker tái lập. Không backfill tự động trong bootstrap hoặc tự gán lịch sử chuyển đổi.
- Windows DB `mekong_sales` đã nâng qua pgAdmin theo lệnh: DDL019–025, 400 contact, bốn CHECK VIN MHF; tổng 1000 Lead/400 Customer giữ nguyên. Đã kiểm backup restore, rollback/replay/checksum và JAR validate/health trên clone. Evidence ngoài repo `%TEMP%\mekong-sales-db-sync-20261212\`. Không đổi DB Identity/Vehicle/Docker volume gốc, không chạy API live/FE/MinIO trong đợt này.
- UI chọn Lead trong đặt lịch có dạng `Tên · SĐT · Mã Lead`. Các trạng thái chưa commit/push, HEAD cũ hoặc DB chưa nâng cấp bên dưới thuộc các mốc lịch sử, không dùng thay kết quả bàn giao mới nhất.
- Kết quả bản `d2bf361`: **26 SQL cases PASS; 564/564 BE PASS; 55/55 Sales FE PASS; Staff type-check/build PASS**. Bản Docker `09c4ebc` mở rộng SQL suite lên **30 case PASS**, không phải 56. FE chạy tuần tự một worker sau khi lượt song song có 3 lỗi/timeout; giữ nguyên test/assertion. Log/checksum ngoài repo; script tái lập trong source. Prompt/dump/credential không được push.

| Phần bàn giao hiện tại | Đã có trong source/push | Còn giới hạn |
|---|---|---|
| P26 phân công lịch | Manager-only PATCH `/api/v1/sales/test-drives/{id}/assignment`, active staff, lịch SCHEDULED chưa bắt đầu, conflict/no-op; không đổi Lead owner | Không thêm audit schema; race PostgreSQL trên deployment chưa nghiệm thu |
| Ảnh GPLX | Upload hiện có; GET ảnh theo lịch đúng owner lịch/Manager/GM, chỉ ảnh hiện gắn với lịch; auth/gate/private storage giữ nguyên | Chưa smoke MinIO/HTTPS/JWT/browser thật; không tự bật storage flag |
| Dòng xe/phiên bản lịch | Bốn field xe nullable, batch lookup; giữ catalog API từ nhánh báo giá mới | Vehicle service production/HTTP chưa nghiệm thu |
| Tên/SĐT Lead | UI picker `Tên · SĐT · Mã Lead`; seed mới 400 contact, 600 chưa có nguồn giữ NULL | DB existing phải backfill theo manifest đã duyệt, không tự có dữ liệu khi clone |
| Migration Docker | Helper/container socket + backup; migration Sales đến026; rollback/commit/replay có test | Chưa chạy trên volume Docker existing của nhóm; không xóa volume/seed đè |
| Windows DB riêng | Đã SELECT sau COMMIT: 1.000 Lead/400 Customer/400 contact, bốn CHECK MHF | Không đại diện DB Docker, không sửa Identity/Vehicle |

Không có lệnh mở phase mới. Bước vận hành tiếp theo, nếu được giao, là kiểm container/volume Docker của nhóm, backup/restore rồi áp migration phù hợp; credential qua cấu hình riêng, không chat/log. Không nhầm với kết quả kiểm thử Docker cô lập.

## Lịch sử trước gói bàn giao 12/12

Mốc **08/12/2026**: nhánh `feature/sales-p26-test-drive-manager-support` tạo từ `0cde27429efda387e276856e8d6cc098b1b563a8`. Các trạng thái khảo sát/chưa commit phía dưới chỉ đúng tại thời điểm ghi nhận; xem mục hiện tại phía trên để biết kết quả đóng gói/push và môi trường DB.

## P26 — hỗ trợ FE lịch lái thử/Manager, bước A ngày 08/12

- Đã tạo nhánh riêng theo lệnh người dùng. Chưa sửa source/chạy test/runtime hoặc thao tác DB. Leader soạn prompt qua người dùng cho 3 agent khảo sát: upload GPLX; API lịch Manager/dữ liệu xe/phân công; reviewer/test/contract.
- API upload GPLX đã có. Lỗi FE “aligned with Sales v2 schema” phù hợp với feature gate khi thiếu một trong hai cờ test drive/storage; storage mặc định false. Chưa xác minh deployment/MinIO/HTTPS thực tế; không bật cờ mù hoặc bỏ guard bảo mật.
- Response lịch hiện có VIN, chưa có thông tin dòng/phiên bản; chưa có API phân công lại lịch. Cần chốt contract, quyền Manager, active staff, khóa/chống trùng lịch/no-op và cách lấy dữ liệu xe động. Chưa duyệt schema hoặc phạm vi sửa FE/Vehicle/AI/SQL.
- Bước tiếp: người dùng chuyển báo cáo 3 agent, Leader review/chốt plan và trả prompt triển khai theo kết quả; không tự mở bước code chỉ vì nhánh đã tạo.

## Quy định Leader đang áp dụng

Theo yêu cầu người dùng, công việc chính của Leader là **tạo prompt và xét duyệt cho 3 agent khác**. Khi chưa có lệnh thực hiện, Leader chỉ được chỉnh sửa đúng `AGENTS.md`, `BAN_GIAO_NGU_CANH_sales-service_v3_25-11-2026.md`, `PROGRESS.md`; được đọc source/Git/log sẵn có để review. Không tự triển khai code/SQL/config/test, tạo helper, chạy build/test/runtime/DB hoặc thao tác Git ghi. Báo cáo agent, lỗi hoặc backlog không tự mở phase mới. Commit/push chỉ khi được giao rõ.

Mặc định Agent 1–2 triển khai theo file sở hữu riêng, Agent 3 review độc lập; một đầu mối Git, không build chung target đồng thời. Quy định chi tiết tại [AGENTS.md](AGENTS.md); ngữ cảnh kỹ thuật tại [bàn giao Sales](BAN_GIAO_NGU_CANH_sales-service_v3_25-11-2026.md).

**Luật cố định bổ sung:** người dùng chuyển prompt và báo cáo giữa Leader với các agent. Leader không tự liên hệ/khởi chạy/giao việc trực tiếp; chỉ gửi prompt, nhận báo cáo qua người dùng và xét duyệt. Không tự bắt đầu việc mới khi đợt hiện tại đã hoàn tất.

## Tổng hợp lịch sử tại mốc 07–08/12 (đã có thay đổi sau đó)

| Hạng mục | Đã hoàn thành | Giới hạn nghiệm thu |
|---|---|---|
| FE Lead/Customer + Sales backend | Đã tích hợp 3 nhánh nguồn, sửa conflict/review, giữ workflow Sales. | Chỉ xác nhận theo commit nguồn đã tích hợp, không bao gồm thay đổi nguồn sau đó. |
| Lead nghiệp vụ | Contact riêng, chuyển Customer tường minh, staff directory, lịch sử phân công; leadCode; ký hợp đồng chuyển WON. | Manager tạo Lead vẫn cần assignedSalesStaffId; chưa có delete/archive Lead. |
| AI khi tạo Lead | Gọi FastAPI một lần trước transaction, lưu metadata, fallback vẫn tạo Lead; FE phân biệt SCORED/chưa chấm. | Model 1–3; không tự chấm lại, không bảo đảm độ chính xác ML cho toàn catalog. |
| SQL v1→v2 | Migration thủ công có mapping/timezone/archive/guard, rollback/replay/negative test đạt trên PostgreSQL 17 cô lập. | Chưa áp dụng/nghiệm thu DB gốc; mapping dữ liệu thật cần duyệt. |
| Bootstrap 6 DB | Global preflight trước ghi; legacy/unknown abort; fresh/replay kiểm chứng. | Preflight bảng/cột không thay full validate; có 3 thay đổi Workshop đã biết khi replay. |
| Hai SQL danh mục | `02_vehicle.sql`, `03_sales.sql` đã push: 8 dòng xe, 32 phiên bản, 300 VIN. | Không seed lại DB existing; cần mapping ID/code và rà dữ liệu tham chiếu. |
| Tests/CI tại mốc lịch sử | Sales local **534/534**; mốc đóng gói trước đó 489/489 và FE 123/123, type-check/build 3 portal. | CI thành công thuộc `83b9f29`; mốc local mới nhất 564 BE/55 FE/30 SQL xem đầu tài liệu. Test/mock không thay runtime production. |

## Chốt bổ sung binding và VIN–variant — 07/12/2026: PASS

- Điều phối qua người dùng: Agent 1 sở hữu `LeadScoringConfigTest.java`, Agent 2 sở hữu `VinReservationServiceTest.java`; Agent 3 review/Maven, Leader đối chiếu log/hash. Bổ sung 3 case binding default/property/env và 2 case VIN mismatch/match variant 32, tổng tăng từ 529 lên 534 test.
- Lượt đầu 3 test binding FAIL do test context thiếu conversion service. Đã sửa harness bằng `ApplicationConversionService` trước refresh; không sửa production hay bỏ/skip test.
- Bản cuối JDK 21.0.10: targeted **5/5 PASS**, full `mvn -B -pl sales-service -am test` **534 test, 0 failure/error/skipped**, hoàn tất `2026-12-07T04:35:50+07:00`; VIN service **11/11 PASS**.
- Hash config test `7927FABBC3970CD1301196E88C21AC7FC06C6F539A40EE9EB5743F5FA52BB9AE`; VIN test `3B0E54D2EF62059630C139CB97A1EDEEDC3009A5B249B3DD7607AF3C1F9DAC37`. Leader đã đối chiếu đúng bản cuối và log.
- Log full `%TEMP%\mekong-sales-ai-scoring\mvn-sales-am-test-pass.log`, SHA-256 `598BA7C8FE3435E3767A4410899FECA79F7233AE91EDC461EE126B9DC79E644A`. Targeted log `mvn-targeted-LeadScoringConfigTest.log`; giữ log lỗi cũ `mvn-sales-am-test-final.log` cùng thư mục.
- Đợt BE hoàn tất ở mức context/unit/mock/service regression, hiện 6 file test + DOCKER.md chưa commit/push. Không tạo JAR mới, không đổi production/config AI mặc định/schema/API, không tác động DB/container. DB catalog/AI thật model 4–8 vẫn chưa được nghiệm thu bởi đợt này; không tự mở phase tiếp.

## BE Sales: kiểm chứng catalog mở rộng — 07/12/2026, working tree

**Chẩn đoán 4 lỗi IDE — 04:45:03 ngày 07/12:** Agent 3 biên dịch sạch JDK 21 bằng `mvn -B -pl sales-service -am clean test-compile`, BUILD SUCCESS, 258 main + 72 test/helper Java được biên dịch lại. Hash LeadServiceTest không đổi; không tái hiện missing symbol bằng Maven. Chưa quan sát IDE hết đỏ hoặc xác định riêng cache/classpath/import project. Log `%TEMP%\mekong-sales-ai-scoring\mvn-clean-test-compile.log`, SHA-256 `0EE6E97605FC7EFD2F6FAA4750853A9B8DE31AE20E7380C728CAF3E8C5B0EA93`. Không sửa source. Compile không chạy test; 534 PASS vẫn thuộc lượt trước. JAR Sales trong target đã bị clean và chưa package lại; không dùng hash artifact lịch sử để khẳng định hiện có JAR chạy được.

- Phạm vi theo lệnh người dùng: chỉ BE Sales. Leader phân việc cho Agent 1–2, Agent 3 review độc lập/chạy Maven. Không tìm thấy giới hạn 3 model/12 variant trong code nghiệp vụ; giữ production code và AI allowlist mặc định 1–3.
- Thêm **40 lượt test** trong 4 file: model 4–8 vẫn tạo/đọc Lead với real client + mock HTTP không request, status UNSUPPORTED_INPUT/provenance null; mock capability tương lai gửi nguyên ID; adapter lookup 20 variant 13–32 kiểm ID/model/tên/giá, SQL bound SELECT; quotation/promotion variant 32 kiểm snapshot/tiền/no-op và negative guards. `DOCKER.md` làm rõ catalog nghiệp vụ khác capability AI.
- Maven JDK 21 offline từ `backend/`: `mvn -B -o -Dmaven.repo.local=C:\Users\pc\.m2\repository -pl sales-service -am test` đạt **529 test, 0 failure/error/skipped** lúc `2026-12-07T03:11:33+07:00`. Các lớp trọng tâm: adapter 25, scoring client 21, Lead service 12, Quotation service 23 test đạt. Lượt đầu thiếu dependency/cache và bị chặn Central, đã giải quyết bằng cache offline có sẵn, không đổi dependency.
- Evidence: `%TEMP%\mekong-sales-catalog-be-20261207\mvn-sales-catalog-test-offline.log`, SHA-256 `4CF0363C7A5B88182DE1D5C2B3EEB37A53160238709D2D15DD7260DA997FAA73`.
- Chỉ unit/mock/service regression; không đổi FE/AI/Vehicle/SQL/schema/API, không ghi DB/chạy container/JAR. Không package JAR, commit/push hoặc phát sinh CI mới. Chưa kết luận catalog DB thật hay AI model 4–8 đã nghiệm thu.

## AI Lead Scoring — đã hoàn tất bản code `83b9f29`

- `LeadService.create()` gọi `POST /api/ai/lead-score` một lần ngoài transaction ghi; retry cấp mã không gọi AI lại. Correlation UUID độc lập, không gửi contact/PII; không đổi ai-service/model trong đợt này.
- Probability hợp lệ 0..1 được đổi sang score 0..100, HALF_UP scale 2, classification theo level; lưu model_version và thời điểm chấm. Model chưa hỗ trợ hoặc thiếu budget không phát HTTP.
- Metadata API POST/GET/list: `aiScoringStatus`, `aiModelVersion`, `aiScoredAt`. Các trạng thái: SCORED, DISABLED, INSUFFICIENT_DATA, UNSUPPORTED_INPUT, UNAVAILABLE, INVALID_RESPONSE, NOT_SCORED.
- Lead mới vẫn tạo 201 khi AI lỗi; giá trị vật lý 0/COLD tương thích được gắn trạng thái chưa chấm/không khả dụng, không trình bày thành kết quả AI. Lead cũ giữ điểm nhưng NOT_SCORED. FE chỉ hiển thị điểm AI đã xác minh khi SCORED, hỗ trợ dữ liệu thiếu metadata; reload giữ trạng thái từ DB.
- Migration `025_sales_ai_scoring_metadata.sql` đã được duyệt riêng và có guard schema đầy đủ/partial metadata. DB legacy phải upgrade v1→v2 và tiếp tục migration phù hợp đến 025 trước JAR mới. Không áp dụng lên DB gốc trong đợt kiểm chứng.
- Model AI hỗ trợ ID 1–3 trong khi Sales có 1–8; timeout connect/read mặc định 500/1500 ms, không retry HTTP. Cấu hình qua SALES_AI_SCORING_ENABLED, AI_SERVICE_URL, SALES_AI_CONNECT_TIMEOUT_MS, SALES_AI_READ_TIMEOUT_MS, SALES_AI_SUPPORTED_MODEL_IDS.
- Đã sửa test YAML che main config và validation URL null/scheme. Build sạch cuối JDK 21 đạt **489 test, 0 failure/error/skipped**; FE Node 22 đạt **123 test/17 file**, type-check/build 3 portal đạt.

### Runtime và artifact cuối

| Case cô lập | Kết quả |
|---|---|
| FastAPI thật | probability 0.3716 → 37.16/COLD, SCORED, model `rf-balanced-v1`; GET/list giữ metadata. |
| Thiếu budget / model 4 | INSUFFICIENT_DATA / UNSUPPORTED_INPUT, không giả dữ liệu để gọi AI. |
| AI dừng | Vẫn tạo Lead, UNAVAILABLE. |
| Malformed `1e1000000` | Upstream nhận đúng 1 POST; Sales 201/INVALID_RESPONSE, 1.271 s; GET/list giữ trạng thái. |
| Timeout thật 3.5 s > 1500 ms | Upstream nhận đúng 1 POST, không retry; Sales 201/UNAVAILABLE, 2.43 s; GET/list giữ trạng thái. |

- JAR SHA-256: `AEF2EBCD17F5F95EA8AF1D1E52E800606C5CA1CD759A9AB1A1FD80AA64EA4AAB`.
- Maven log: `%TEMP%\mekong-sales-ai-scoring\mvn-clean-test-package-3.log`; SHA-256 `9D86E2624449BF877F4A49AF4DE6607DB003ACA379DC8570FF0F60896154EA3C`.
- FE logs: `%TEMP%\mekong-sales-ai-scoring\fe-node22-verify.log`, `fe-node22-vitest-clean.log`.
- Runtime: `%TEMP%\mekong-sales-ai-scoring\runtime-isolated-check.log`, `runtime-results.json`; malformed/timeout cuối: `runtime-malformed-timeout-20261207-015126.log` cùng thư mục. Các lượt lỗi DNS/quoting trước đó không thay bằng chứng case cuối.
- Runtime dùng tài nguyên cô lập, đã báo dọn tài nguyên test; không thay container/volume DB gốc. FE reload kiểm bằng test và GET/list, chưa có browser E2E JWT thật.
- CI đã ghi nhận: [Backend](https://github.com/Mekong-Auto/Mekong-Auto-Project/actions/runs/47688555292), [Frontend/Mobile](https://github.com/Mekong-Auto/Mekong-Auto-Project/actions/runs/47688556142), đều success cho mốc bàn giao.

## Nâng cấp legacy và bootstrap — `430163f`, danh mục — `cb85e1c`

- Đã tạo nhánh riêng `feature/sales-legacy-v1-upgrade` từ `9bc9757`; nội dung nay có trong chuỗi nhánh AI. Người dùng yêu cầu bảo toàn dữ liệu dù DB local/dump Sales được khảo sát rỗng.
- Đường nâng cấp: `Data Mekong-Auto/postgresql/upgrades/` gồm input schema, SQL nâng cấp, README, fixture schema v1 và bộ test PowerShell tái lập. Bootstrap không tự gọi upgrade. Giữ các test/fixture cần thiết; helper cục bộ, dump, checksum và evidence ngoài repo.
- Mapping tường minh cho quan hệ Customer–Lead–quotation–reservation–VIN, tiền/status/actor/ngày ký/PDI; không tự suy tiền thu/người sửa/ngày ký/PDI. Timestamp có dữ liệu phải có timezone nguồn; archive giữ phần legacy và kiểm khớp. Transaction/khóa/timeout, rollback và replay có guard.
- PostgreSQL 17 cô lập đã qua empty/populated fixtures, UTC/Asia_Ho_Chi_Minh, rollback nguyên trạng, replay; negative thiếu timezone/lệch quan hệ/archive, disabled/wrong-timing trigger, index thiếu LOCKED/thừa EXPIRED/đảo cột, CHECK tautology đều bị từ chối, không tự sửa catalog.
- Hash SQL cuối `F375567BB79A75767043754CA9FD2790993F77878A4BFD0378ACA6EDA367EE1B`; test script `8B9E5406F2A72F5A92ED3C676A241DF6BD1AEF6F7533FA6FC7EFCD24639E60AF`.
- Bootstrap preflight cả 6 DB trước mọi ghi, chặn legacy Sales/Vehicle trước khi chạm Identity; Identity migration có guard đúng DB/users. Fresh/replay đạt; lượt cuối catalog diff 0, unexpected data diff 0, **expected Workshop diff 3** (history +6, quotation sent_at backfill, package price/timestamp upsert). Không diễn giải thành mọi dữ liệu đều bất biến qua replay.
- Trước AI: build Sales **472/472**, restore Sales dump → upgrade/replay → JAR `ddl-auto=validate`/health và smoke Lead→Customer đạt. JAR lịch sử SHA-256 `6CF7BAE6998888665F9B36A08BBD30CCDAD798F0A613C442467E63FAACF2E17E`, không dùng thay JAR AI mới.
- Backup 6 dump `%TEMP%\mekong-docker-upgrade-20261206-113549\`; restore audit `%TEMP%\mekong-restore-audit-20261206-132044\`. Snapshot: Sales/Vehicle/Finance/Parts 0 dòng; Identity 68 dòng quyền/role, users 0; Workshop 25 service_bays. Không dùng số seed P17 làm số liệu DB Docker hiện tại.
- Evidence cuối: `%TEMP%\mekong-v1-upgrade-lead-final-tests.log`, `%TEMP%\mekong-v1-final-runtime-20261206-190358\`, `%TEMP%\mekong-docker-bootstrap-verify\run-20261206-192827\`.
- Hai file danh mục đã push riêng theo lệnh người dùng ở `cb85e1c`. Variant ID 2,3,4,10,11,12 đổi nghĩa và Hilux code đổi HILUX-REVO→HILUX; chưa có migration catalog existing được nghiệm thu. Lead interested model/quotation variant seed còn lệch. Không seed lại để ép khớp, không tự sửa AI model IDs.

## Tích hợp 3 nhánh và xử lý review — 03–05/12/2026

| Commit | Kết quả theo mốc |
|---|---|
| `40f000b` | Sửa LeadsPage bị mất nội dung gây TS1005/TS1109; frontend 104 test, type-check/build đạt. |
| `0349f68` | Merge backend, giải quyết conflict/stale tests; Sales 464 test, FE 104; CI xanh theo mốc. |
| `8c80a99` | Đồng bộ Lead FE–BE, contact riêng/chuyển Customer/phân công/lịch sử, bỏ WON thủ công; FE 117. |
| `415c0c9`, `b6f4914` | Nhánh `integration/sales-lead-customer` chứa Customer `46269d4`, Lead `80dda52`, backend `b6f8619`; Sales 470/FE 119, type-check/build 3 portal đạt. |
| `637381e` | Sửa review PR90–93: bỏ migration cũ/overload chết; guard SQL, giữ compatibility; dev staff allowlist; Sales 471, kiểm fresh/upgrade/replay và API chain cô lập. |
| `9bc9757` | Xóa `backend/sales-service/REVIEW_FIX_VERIFICATION.md` theo yêu cầu người dùng. |

Migrations chuyển Lead/Customer hiện dùng `023_sales_lead_customer_conversion.sql`, `024_sales_customer_sales_staff.sql`; không phục hồi hai file cũ đã loại `003_sales_lead_customer_conversion.sql`, `019_sales_customer_sales_staff.sql`. Vehicle dependency/profile đã trả về phạm vi phù hợp, không để gateway chờ Vehicle ngoài yêu cầu. Evidence review: `%TEMP%\mekong-sales-baselines\reviewfix-20261205-200716\`.

## Các phase trước — lịch sử, không phải hiện trạng môi trường

| Phase | Đã bàn giao |
|---|---|
| P1–P4 | Nền tảng/security, Customer, Lead/activities và phân công. |
| P5–P10 | Test drive, báo giá/duyệt, hợp đồng từ reservation, giữ VIN/gia hạn/hủy/hết hạn. |
| P11–P12 | Sales thu chi hộ và hồ sơ vay; Finance thực thu/chi/giải ngân còn riêng. P12 227 test, race/cleanup 41 UUID đạt. |
| P13 `3bb683d` | Bàn giao khi đủ tiền/PDI, idempotency; 253 test, cleanup 46 UUID; merge lịch sử `4e995b0`. |
| P14 `24d2910` | Finance cashier xác nhận cọc/snapshot tiền tuyệt đối; 306 test, 141 HTTP, 8 cặp race; cleanup 56 UUID; merge lịch sử `8abb9a6`. |
| P15 `b146092` | Analytics Manager/GM và Customer Progress; 342 test, cleanup 7 UUID. |
| P16 `7e62079` | Security/log filtering/runtime query measurement; 359 test, GET-only kiểm 24 case bật cờ/20 case tắt cờ. |
| P17 `167938d` | Snapshot contract items; 373 test, smoke/race/cleanup; merge develop lịch sử `4223e2d` từ `73c4dfe`. |
| P18 | Docker Sales/JDK 21 và smoke container dev; không đồng nghĩa JWT/Compose upstream đầy đủ. |
| P19 | FE Customers chỉ đọc API thật; 93 test, browser smoke 12/12 dev-header. Phạm vi Customer/Lead đã mở rộng ở các đợt tích hợp sau. |
| P20 | Guard migration 002 cho v2; không phải giải pháp chuyển legacy v1. |
| P21 | API upload GPLX/private storage phía Sales; live MinIO/HTTPS/Mobile E2E chưa nghiệm thu. |
| P22 | Sinh leadCode theo năm UTC; không tự backfill mã cũ. |
| P23 | API ký hợp đồng, signed_at và Lead WON theo policy. |
| P24 | Promotions và snapshot báo giá; không stack khuyến mãi. |
| P25 | Lead contact riêng, phân công/chuyển Customer và phạm vi sở hữu tiếp tục được tích hợp/sửa review. |

Evidence P13–P17 giữ tại `%TEMP%\mekong-sales-baselines\phase13\b21-verified\`, `phase14\live-20261125-045803\`, `phase15\live-20261125-073800\`, `phase16\live-20261125-094800\`, `phase17\live-20261125-215300\`. Các mốc này có đối chiếu baseline 15 bảng theo báo cáo từng phase; P11 chỉ count/updated_at, không suy có checksum toàn dòng. Số test cũ không phải số test hiện tại.

## Backlog và quyết định còn mở — chưa có lệnh triển khai mới

1. DB gốc: duyệt mapping/timezone/SQL, backup/restore và kế hoạch phục hồi trước upgrade; tiếp tục migration đến 025, validate/smoke bản JAR đúng hash.
2. Catalog: kế hoạch cập nhật existing, bảo toàn ID/tham chiếu, sửa seed liên kết khi được giao; AI hỗ trợ model 4–8 cần chủ AI xử lý.
3. Lead/AI: Manager tạo chưa phân công, delete/archive nếu cần; chấm lại sau cập nhật, feature calibration, ranking/analytics chỉ từ inference xác minh. Không tự mở rộng API/schema để làm các mục này.
4. Finance: ledger/idempotency transaction upstream, callback đã xác thực, thu chi hộ/giải ngân/hoàn cọc; Sales vẫn chỉ snapshot/reference. Hủy hợp đồng/giải phóng VIN cần nghiệp vụ và schema được duyệt riêng.
5. Identity/Vehicle/Customer: JWT thật và ownership end-to-end, Vehicle HTTP/Incoming ETA, Customer–Identity binding đã xác minh; VIN 360 còn riêng.
6. GPLX/MinIO/HTTPS/Mobile: API đã có không thay nghiệm thu storage/mobile thật. Không ghi backlog cũ “chưa có API upload” là hiện trạng.
7. Bảo mật/bằng chứng: chưa có xác minh xoay credential từng lộ ở `9084e41`; lưu bằng chứng bền vững ngoài TEMP nếu cần audit. Không commit secret/dump/helper máy cá nhân.

Leader chuẩn bị prompt và xét duyệt khi được giao; chỉ triển khai ngoài 3 tài liệu khi người dùng ra lệnh rõ. Danh sách này không tự kích hoạt công việc.
