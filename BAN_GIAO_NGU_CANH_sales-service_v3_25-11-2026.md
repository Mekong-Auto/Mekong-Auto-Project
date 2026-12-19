# BÀN GIAO NGỮ CẢNH – sales-service (Mekong Auto 3S)

## Đồng bộ develop vào phụ kiện theo lệnh — 17/12/2026

Leader đã fetch và merge develop `93ac57f2f7c86dfc7aace32028b44f5f8934df85` vào nhánh phụ kiện nền `82d6dfc`, không xung đột và không đổi source Sales/common-library/pom. Giữ các thay đổi Workshop/AI/devops nguyên bản upstream. Maven JDK21 sau merge đạt609/609,0failure/error/skipped, BUILD SUCCESS tại `2026-12-17T12:47:56+07:00`; log ngoài repo xem PROGRESS.md, SHA256 `B25AAA09FCE96F89E66B109722C459122D4703A0AC9F41CF926ED97F4BBDFB83`.

Commit/push lần này chỉ đưa develop vào feature; chưa merge feature vào develop. Không DB/migration/runtime hoặc suite Workshop/AI/E2E mới. Code Workshop hiện diện trong nền không phải nghiệm thu ACK/wire thật; các mô tả chưa merge develop/chưa có source upstream dưới đây là lịch sử.

## B2 phụ kiện đã push để bàn giao — 17/12/2026

Theo lệnh người dùng, `ac1974e` đã push lên nhánh `origin/feature/sales-pre-delivery-accessory-installation`, nền dd6c848.15 file code/test/docs Sales đúng hash đã609/609 PASS task-357; không chạy lại suite vì code không đổi. Ba tài liệu ngữ cảnh đóng gói riêng sau commit code, không evidence/credential/log.

ACK official JSON/envelope còn chờ Workshop; adapter opt-in mặc định unavailable. Chưa PostgreSQL037/durability/concurrency hoặc runtime Workshop/Parts/Identity/Docker/CI/deploy, chưa merge develop. Nhánh nguồn deliveries giữ riêng; các ghi B2 chưa commit/push phía dưới là lịch sử.

## Task hiện hành: tiếp tục phụ kiện B2, chỉ Sales

**B2 phụ kiện PASS unit/mock HTTP/security:** task-357 JDK21.0.10 kết thúc2026-12-17T12:11:42+07:00:609/609,0failure/error/skipped; Leader kiểm log/9hash và XML theo class thực chạy. Hai XML deliveries cũ21 tests trong target không thuộc nhánh này nên không cộng vào609. Evidence SHA256 `2748DBF547D866C3D81B0F82DCF59293A9BE7FF8CD9FFDA0BC4DE300C2DD378C`, đường dẫn xem PROGRESS.md. Chưa commit/push B2, ACK wire chính thức còn chờ Workshop, DB/migration037/durability/concurrency và runtime liên service chưa nghiệm thu. Các NOT READY task-327 bên dưới là lịch sử.

**Review task-327:** B2 có source nhưng Maven605 tests/1failure/60errors/0skipped, chưa đạt. Leader đọc log/hash15 file đúng báo cáo. Agent2 sửa constructor binding properties và test timeout HttpServer; Agent1 sửa optional ACK field và failure state commit (throw sau commit, không rollback mất outcome). ACK còn DTO đề xuất chưa mẫu wire chính thức; không runtime/DB/commit/push. Các ghi chưa có code B2 phía dưới là lịch sử trước lượt review này.

Theo lệnh người dùng đã quay về `feature/sales-pre-delivery-accessory-installation` HEAD dd6c848, sạch trước ghi ngữ cảnh. Nhánh nguồn1c45195 không merge vào đây. Hai contract Downloads Workshop–Sales/Workshop–Parts ngày17/12 là đầu vào: adapter Sales PUT ACK-only, GET aggregate, POST cancel, operation UUID qua Idempotency-Key. Workshop tự vật tư/giá/ETA/PO/Parts; Sales chỉ nhận giá tổng hợp và kết quả cuối, giữ gate.

Leader giao prompt qua người dùng: Agent2 DTO ACK/port trước rồi HTTP adapter/config/docs/test, Agent1 service/ACK/gate/nghiệp vụ và test, Agent3 review/Maven JDK21. ACK exact JSON/envelope cần Workshop xác nhận mẫu; không suy thành snapshot hoặc fake success. Mặc định unavailable, opt-in Bearer phiên hiện tại, timeout/redirect guard; không token lưu DB/dev fallback. Baseline598 PASS B1, chưa test B2 phụ kiện. Chưa DB/migration/runtime/commit/push/merge hoặc sửa Workshop/Parts; source kế hoạch tracked, các mô tả tạm dừng ở dưới là lịch sử.

## Mốc code đã push — 17/12/2026

Nhánh `feature/sales-pre-delivery-accessory-installation`, commit code `acf37ad` đã push lên origin theo lệnh người dùng, nền develop `03bdb1c`. B1 độc lập gồm request/version/operation, API/security và gate; 598/598 unit/mock/security PASS theo task-204. Không đổi source sau lần kiểm này. Tài liệu kế hoạch và ba tài liệu ngữ cảnh được cập nhật/đóng gói riêng sau code.

Đọc [kế hoạch hiện hành](KE_HOACH_LAP_PHU_KIEN_TRUOC_BAN_GIAO_CHO_WORKSHOP.md) để tiếp tục: chờ contract/BE Workshop, adapter thật; migration 037/PostgreSQL concurrency và runtime liên service chưa nghiệm thu. Chưa merge develop hoặc xác minh CI/deployment. Các mô tả chưa commit/chưa có quyền commit và test lỗi bên dưới là lịch sử trước mốc push này, không phải trạng thái bàn giao mới nhất.

## Quyết định phạm vi phụ kiện trước bàn giao — 17/12/2026

**B1 đã được Leader chốt PASS ở phạm vi unit/mock/security:** task-204 trên JDK21.0.10, `mvn -B -pl sales-service -am test`, kết thúc 2026-12-17T02:28:26+07:00: 598/598 PASS, 0 failure/error/skipped, BUILD SUCCESS. Leader kiểm log/Surefire XML/hash production chính và diff 13 test context chỉ thêm mock, giữ assertion. Log ngoài repo tại thư mục tasks của Agent 3, SHA-256 `58AC04FAE86A0511C5D748BE49A02FC7AFC0CF7AC16D59C667AB984D142F04C8`; xem PROGRESS.md để lấy đường dẫn đầy đủ. Các trạng thái NOT READY/test lỗi bên dưới là lịch sử đã xử lý. Chưa commit/push; migration/PostgreSQL concurrency và Workshop/JWT liên service/Docker thật vẫn chưa nghiệm thu, adapter mặc định unavailable. Chưa tự mở phase tiếp theo.

**Kết quả mới nhất task-181:** JDK21 đã compile/testCompile và chạy 598 test Sales: 0 failure, 60 error, 0 skipped; 51 test B1/liên quan PASS. Lỗi hiện tại là test context cũ thiếu mock repository phụ kiện sau khi thêm bean mới. Leader đã đối chiếu log/XML/hash và giao Agent 1 bổ sung ba mock repo trong 13 test context, thêm ContractItemRepository cho ContractSignFeatureSecurityTest và SalesFeatureGateIntegrationTest; không sửa production/skip assertion. Agent 3 chạy lại suite theo quyền đã giao. B1 vẫn NOT READY, chưa DB hoặc Workshop thật. Các ghi chú test chưa compile phía dưới là lịch sử trước lượt này.

**Review mới nhất task-162:** Main compile 292 file PASS trên JDK21.0.10; testCompile FAIL vì ba test và một helper trùng trong VehicleHandoverServiceTest, chưa chạy test Sales. Leader đã đối chiếu log kết thúc 2026-12-17T01:59:52+07:00 và hash bốn file service/gate/test/security. Revision mapping, replacement gate và prior-version cancellation đã sửa trong source. Agent 1 dọn khai báo test trùng giữ assertions; Agent 2 dọn bốn cụm matcher phụ kiện về một cụm đúng vị trí; Agent 3 chạy Maven lại sau báo cáo sửa cuối, không xin lại quyền. B1 NOT READY, adapter vẫn unavailable, chưa DB/runtime/Workshop thật. Những dòng lỗi revision hoặc Đợt 2 chưa có phía dưới là lịch sử.

**Review source B1 mới nhất:** Agent 1 đã làm nghiệp vụ/entity/repository/gate và migration 037 đề xuất; Agent 2 đã làm DTO/port/hash Đợt 1, chưa làm controller/security Đợt 2. Maven JDK21 của Agent 3 thất bại testCompile tại PreDeliveryAccessoryServiceTest:367, chưa chạy test Sales; Leader đã xác minh log và hash ba file service/test/gate khớp báo cáo. B1 chưa đạt. Cần sửa cancellation pending/unknown outcome, cancel đúng remote version khi đang soạn v2, gate giữ cả nghĩa vụ miễn phí đã hủy, reset thông tin phiên bản cũ và PATCH revision, rồi hoàn thiện Đợt 2 trước khi Agent 3 chạy lại. Không tự mở source cho Admin/GM hoặc thêm endpoint miễn trừ. Các mô tả chưa có code B1 phía dưới là lịch sử trước báo cáo này; chưa áp DB/khởi động runtime/commit/push hoặc nghiệm thu Workshop thật.

**Lệnh tiếp theo của người dùng:** soạn đoạn gửi Workshop và prompt làm Sales độc lập trước để Workshop bổ sung sau. Leader đã chuyển kế hoạch sang B1 theo prompt qua người dùng: Agent 2 DTO/port/hash rồi controller/security, Agent 1 nghiệp vụ/persistence/gate, Agent 3 review/Maven JDK21 sau khi hai agent dừng sửa. Chưa có code B1 tại thời điểm ghi; adapter Workshop thật và nghiệm thu tích hợp còn chờ contract. Không giả kết quả thành công, không chạy DB/runtime/Docker/commit/push; migration chỉ là đề xuất trong source. Những dòng “đang Bước A/chưa triển khai” dưới đây mô tả mốc trước lệnh này.

**Mốc hiện tại:** workspace `D:\HKDN\17.12.2026`, nhánh `feature/sales-pre-delivery-accessory-installation`, HEAD `03bdb1cee80baa0971ce90faefe4bb66fa15f96e` từ develop. Các mốc nhánh bên dưới là lịch sử. Đang hoàn thiện Bước A, chưa triển khai code/SQL hoặc chạy test/runtime cho tính năng này.

Người dùng đã thu gọn trách nhiệm Sales: ghi danh sách phụ kiện khách muốn lắp theo hợp đồng, nhận thông tin/giá/khả năng thực hiện Workshop để báo khách, và chặn bàn giao khi nghĩa vụ phụ kiện bắt buộc chưa hoàn tất. Sales không tự tính giá hoặc cập nhật tiền hợp đồng từ phản hồi Workshop.

Workshop làm việc với Parts về fitment, giữ/xuất/nhập hàng, xuất từng phần, ETA và điều phối. Sales nhận kết quả tổng hợp đã xác nhận, đã lắp đủ và QC đạt cho đúng request/phiên bản/phạm vi đã gửi. Không đưa trạng thái/quantity kho, Parts client hoặc thuật toán điều phối vào Sales. Bằng chứng thực thi chi tiết nằm ở Workshop; Sales chỉ cần tham chiếu và dữ liệu đủ kiểm kết quả tổng hợp.

**Hai lựa chọn đã được người dùng chốt:**

- Giữ gate khi nghĩa vụ phụ kiện bắt buộc chưa hoàn tất hoặc thiếu chi tiết; chỉ mở sau hoàn tất hoặc điều chỉnh thỏa thuận được duyệt. CANCELLED/REJECTED của request không tự xóa nghĩa vụ hợp đồng. Giữ kiểm đủ tiền và PDI. Tổng ACCESSORY không đủ suy mã/số lượng hoặc tự kết luận mọi phụ kiện đều bắt buộc trước bàn giao; trường hợp thiếu chi tiết phải đối chiếu thỏa thuận.
- Bằng chứng khách hàng dùng reference và metadata tài liệu đã có. Bản đầu không thêm upload hoặc private storage.

Hai lựa chọn này không phải chốt phương án A/B hủy sau xuất kho. Sales thiết kế lệnh/kết quả hủy tổng hợp, không quyết định quy trình nhập trả của Workshop–Parts. Không dùng chi tiết kho chưa chốt làm lý do dừng phần khảo sát Sales độc lập.

Leader đã review ba báo cáo Bước A và yêu cầu thu gọn: Agent 1 nghiệp vụ/schema/gate; Agent 2 contract tổng hợp/client/security và version/hash nếu cần; Agent 3 review độc lập. Vẫn giữ ownership/JWT, nguồn dữ liệu server, phiên bản/phạm vi đã gửi, idempotency, HTTP ngoài transaction và chống kết quả cũ/race bàn giao. Số bảng, chi tiết DTO, source-snapshot và bằng chứng điều chỉnh thỏa thuận còn là thiết kế cần hợp nhất, chưa được coi là API/schema đã có.

Chỉ cập nhật ba tài liệu ngữ cảnh theo quyền Leader, chưa commit/push; không sửa file kế hoạch untracked hoặc source. Quyết định mới của người dùng ưu tiên hơn các đề xuất rộng trong kế hoạch, báo cáo và prompt cũ.

## Gói chia sẻ source — 12/12/2026

**Mốc Git:** nhánh `feature/sales-lead-contact-delivery`, HEAD `09c4ebc6a4cce22a12ac594b1c6978d6aefb465e`. Đã push hai commit: `d2bf361` (P26, contact, seed, migration và regression) → `09c4ebc` (helper/hướng dẫn Docker và kiểm chứng mở rộng). File prompt không nằm trong Git; dump/manifest dữ liệu thật, credential và log local không nằm trong gói. Chưa xác minh CI mới hoặc PR/merge develop/deployment. Cập nhật ba tài liệu lần này chỉ ở working tree, không chạy lại test/runtime.

**Đính chính môi trường:** nhóm chạy Docker Compose. Lượt cập nhật Windows DB ở phần lịch sử không cập nhật volume Docker. Gói bổ sung đường Docker-native và helper `sales_docker_db.py`: chạy đúng container/socket, backup Custom + SHA-256 ngoài repo trước SQL ghi, lọc migration Sales, chạy manifest/backfill có rollback mặc định. Không tự cập nhật volume Docker existing; cần chạy quy trình trong hướng dẫn ở môi trường đó.

Kiểm bổ sung Docker: **30 case PASS**, gồm check đúng socket, backup/restore 1.000 Lead, migration replay và backfill rollback/commit chạy bằng helper. Evidence `%TEMP%\mekong-contact-delivery-docker-cli-test.log`; không chạy lại BE/FE vì lần bổ sung này chỉ đổi helper/test SQL và tài liệu, không đổi production BE/FE.

Nhánh mới `feature/sales-lead-contact-delivery` từ `53240d0`, chứa các merge develop/test-drive/báo giá và code P26 đang bàn giao. Theo yêu cầu người dùng, Leader trực tiếp đóng gói/kiểm thử/commit/push lên nhánh mới; file prompt và toàn bộ backup/log/credential local nằm ngoài commit.

Kiểm gói nền `d2bf361`: **26 case SQL/PostgreSQL17 PASS**, **564/564 Sales JDK21 PASS**, **55/55 Sales FE PASS** (một worker, không file parallelism), Staff TypeScript/build PASS. Sau bổ sung Docker `09c4ebc`, tổng SQL suite là **30 case PASS**, không cộng số hai lượt. Lượt FE song song có 3 lỗi/timeout, lượt tuần tự sau Maven đạt mà không nới assertion hoặc bỏ test. Evidence ngoài repo: `%TEMP%\mekong-contact-delivery-package-test.log`, `mekong-contact-delivery-maven.log`, `mekong-contact-delivery-fe-sequential.log`, `mekong-contact-delivery-fe-build.log`.

- Seed `03_sales.sql` bổ sung tên/SĐT chỉ cho 400 Lead có Customer tương ứng, ngay khi INSERT; `ON CONFLICT DO NOTHING` giữ dòng existing, 600 Lead không nguồn vẫn NULL. Không chạy lại base seed để nâng DB có dữ liệu.
- `026_sales_vin_mhf.sql` cập nhật bốn CHECK VIN đúng source, validate dữ liệu và kiểm row hash bất biến, có thể replay. Backfill contact existing là script thủ công tách khỏi bootstrap, theo manifest UUID/fingerprint và trường đã duyệt, không ghi đè contact đang đúng; file mặc định ROLLBACK, chỉ đổi câu cuối khi được duyệt COMMIT. Hướng dẫn đầy đủ: [LEAD_CONTACT_DELIVERY.md](<Data Mekong-Auto/postgresql/upgrades/LEAD_CONTACT_DELIVERY.md>).
- Bộ test `test_sales_contact_delivery.py` dùng PostgreSQL 17 Docker riêng: fresh seed 1000/400/600, CHECK MHF bằng DML thật, guard source/owner/contact drift, rollback/replay và bảo toàn xmin/timestamp. Không đưa fixture dữ liệu thật hoặc dump vào repo.
- DB Windows qua pgAdmin đã áp DDL019–025 (giữ status promotion legacy), backfill 400 contact và bốn CHECK MHF. Đã SELECT sau COMMIT: 1.000 Lead, 400 Customer, 400 contact hoàn chỉnh, 600 chưa có nguồn; conversion provenance vẫn NULL. Trường nghiệp vụ/owner/tiền/điểm AI giữ nguyên; updated_at của dòng được điền contact đổi theo trigger hợp lệ. Identity/Vehicle và volume PostgreSQL Docker không bị thay đổi.
- Backup `%TEMP%\mekong-sales-db-sync-20261212\mekong_sales-before-sync.dump`, SHA-256 `EF8A15F165D878E9C31DEB6D2D4E533EA21A8DD59F32B80C81671C0A03842A0F`; giữ nguyên bản gốc. Clone restore chỉ loại metadata cột pg_attver không tương thích stock PostgreSQL17; row hash đối chiếu độc lập 13/13 bảng khớp. Các lượt rollback/replay và JAR Hibernate validate/health UP trên bản sao đã đạt; không đồng nghĩa API live/FE/MinIO đã nghiệm thu.

### Contract P26 đã có trong gói push

- `PATCH /api/v1/sales/test-drives/{id}/assignment`, body `{salesStaffId}`: Manager-only ở URL/controller/service; nhân viên nhận active Sales, chỉ lịch SCHEDULED chưa bắt đầu. Cùng staff không ghi lại; trùng slot trả409, trạng thái cuối/đã bắt đầu trả422. Không đổi owner Lead hoặc các hồ sơ khác; không thêm bảng audit phân công.
- `GET /api/v1/sales/test-drives/{id}/license-image`: Staff owner lịch/Manager/GM đọc đúng managed image hiện gắn với lịch; legacy external URL trả422, không fetch URL tùy ý. Owner lịch mới không vì thế có quyền mọi ảnh của Lead; endpoint ảnh theo Lead giữ ownership cũ. No-store/nosniff và stream cleanup giữ nguyên.
- TestDriveResponse thêm nullable `modelId`, `modelName`, `variantId`, `variantName`; list dùng batch lookup. Giữ nguyên catalog `listModels/listVariantsByModelId` từ nhánh báo giá, không thay bằng adapter cũ. Picker Lead trong FE hiển thị tên/SĐT/mã Lead.
- Upload `POST /api/v1/sales/test-drives/license-images` tái dùng, không thêm endpoint trùng. Cả đọc ảnh theo lịch lẫn endpoint ảnh cũ chịu test-drive/storage gate. Cần MinIO private, HTTPS public origin, credential riêng và authenticated fetch phía FE; code/test PASS không chứng minh lỗi upload deployment đã hết.

### Người nhận clone và chạy Docker

Lấy nhánh `feature/sales-lead-contact-delivery` và làm theo [LEAD_CONTACT_DELIVERY.md](<Data Mekong-Auto/postgresql/upgrades/LEAD_CONTACT_DELIVERY.md>). Fresh Compose dùng base/seed và migration từ source; existing container cần backup/restore, kiểm schema rồi migration theo service. Helper `sales_docker_db.py` hỗ trợ `check`, `backup`, `migrate`, `run`; dùng socket container nên không cập nhật nhầm PostgreSQL Windows. Backfill contact chỉ theo manifest UUID/fingerprint được duyệt, mặc định rollback; không đưa manifest thật vào Git. Không chạy lại base03 trên existing hoặc dùng `down -v` để xóa dữ liệu.

Trạng thái nghiệm thu: Windows Sales DB đã cập nhật; Docker cô lập đã qua 30 case; **volume Docker existing của nhóm chưa cập nhật/nghiệm thu**. JWT/Identity, Vehicle HTTP, MinIO/HTTPS/browser và race DB thật còn riêng. Không tự mở bước rollout khi chưa được giao.

## Lịch sử khảo sát và nghiệm thu trước gói 12/12

Nội dung ngày 07–08/12 dưới đây được giữ làm lịch sử, kể cả lời ghi chưa commit/push hoặc chưa có endpoint. Không dùng các mốc đó thay hiện trạng đầu tài liệu. Khi người khác clone, họ có schema/seed/migration/script/test, nhưng DB của họ vẫn phải chạy quy trình phù hợp; không tự có dữ liệu của máy người phát triển.

Cập nhật **08/12/2026**: nhánh mới `feature/sales-p26-test-drive-manager-support`, nền `0cde27429efda387e276856e8d6cc098b1b563a8`. Commit nền chứa regression và tài liệu đã push trên nhánh AI, không gồm file prompt. P26 đang bước khảo sát/plan, chưa sửa source. Các mốc `83b9f29` và working tree ngày 07/12 bên dưới là lịch sử. Giữ tên file cũ để các liên kết bàn giao tiếp tục dùng được.

## Yêu cầu FE mới — P26, bước A

- FE yêu cầu upload ảnh GPLX trong đặt lịch xe và bổ sung API cho màn quản lý. Ảnh đính kèm nêu: hiện chỉ có VIN, chưa có dòng/phiên bản và chưa có phân công lại nhân viên; xem đây là các mục cần audit/chốt contract, chưa phải API đã triển khai.
- Upload đã tồn tại: `POST /api/v1/sales/test-drives/license-images`, multipart `leadId`/`file`, response `{data:{imageId,licenseImageUrl,contentType,sizeBytes}}`; GET ảnh qua route có auth. `SalesFeatureWebConfig` yêu cầu cả cờ test drive và storage. Storage mặc định false, dev không tự bật storage; đây là cơ chế có thể trả thông báo aligned v2 trong ảnh, chưa xác minh request/runtime cụ thể.
- Cần agent khảo sát nguyên nhân gate/config/storage/HTTPS, cách FE sử dụng URL có auth; không thêm endpoint upload trùng, không bật public bucket hoặc bỏ guard. Luồng phân công cần policy Manager, active staff, chống trùng lịch/race và no-op được đề xuất trước khi code. Dữ liệu xe cần tra động qua adapter, không hardcode catalog.
- Leader chỉ gửi prompt qua người dùng cho 3 agent audit độc lập; chưa trực tiếp liên hệ agent. Chờ báo cáo để chốt phạm vi triển khai. Không runtime/DB/migration hoặc sửa ngoài Sales; đổi schema chỉ là đề xuất cần duyệt riêng.

## 1. Vai trò Leader và cách điều phối

Theo lệnh người dùng ngày 07/12/2026, Leader chủ yếu **tạo prompt và xét duyệt cho 3 agent khác**, không mặc định làm thay agent. Quy định đầy đủ tại [AGENTS.md](AGENTS.md).

- Luật cố định bổ sung: người dùng là trung gian duy nhất. Leader gửi prompt để người dùng chuyển cho agent, nhận báo cáo qua người dùng rồi review/soạn prompt tiếp; không tự liên hệ, khởi chạy hoặc giao việc trực tiếp cho các agent. Cách điều phối trực tiếp ở đợt trước chỉ là lịch sử.
- Khi chưa có lệnh thực hiện, Leader chỉ chỉnh sửa `AGENTS.md`, file bàn giao này và `PROGRESS.md`. Được đọc source, Git status/diff và log có sẵn để review/soạn prompt; không tự sửa code/SQL/config/test/tài liệu khác, tạo file hỗ trợ, chạy test/build/runtime/DB hoặc thao tác Git ghi.
- Chỉ trực tiếp triển khai khi người dùng yêu cầu rõ hành động/phạm vi. Báo cáo lỗi, kết quả agent, backlog hoặc quyền của phase cũ không tự cấp lệnh triển khai mới. Cập nhật 3 tài liệu không bao gồm commit/push.
- Mặc định Agent 1 và Agent 2 nhận phần triển khai không chồng file; Agent 3 review độc lập. Prompt nêu HEAD nền, mục tiêu, file sở hữu, giới hạn, phụ thuộc, kiểm thử, bằng chứng, điều kiện dừng. Trả prompt trong hội thoại nếu chưa được yêu cầu tạo file.
- Một đầu mối Git do người dùng giao; không build chung `target/` đồng thời. Chốt hash/log sau khi agent ngừng sửa. Xét duyệt từng mục PASS/FAIL/chưa xác minh, tách mock, PostgreSQL cô lập, runtime và DB gốc. Không coi báo cáo hoặc JAR cũ là bằng chứng bản cuối.
- Giữ bước A (khảo sát/plan) và B (code/test); dừng đúng mốc người dùng yêu cầu. Không tự mở phase tiếp theo.

## 2. Lịch sử Git và phạm vi đã tích hợp đến mốc AI

- Workspace: `D:\HKDN\hỗ trợ fix`; remote `https://github.com/Mekong-Auto/Mekong-Auto-Project.git`.
- Nhánh tại mốc lịch sử: `feature/sales-ai-lead-scoring`; HEAD code `83b9f2906ca2bdfefb6eefa8f6517eb21a3ea81e`. Nhánh hiện tại `feature/sales-lead-contact-delivery` và các merge develop/test-drive/báo giá được ghi ở đầu tài liệu.
- Ba nhánh nguồn đã tích hợp theo commit tại đợt bàn giao: Customer `feature/tao-giao-dien-customer` (`46269d4`), Lead `feature/tao-giao-dien-lead` (`80dda52`, đã nằm trong Customer), backend `feature/lead-customer-backend` (`b6f8619`). Không tự kết luận các thay đổi phát sinh sau các mốc này cũng đã đồng bộ.

| Mốc | Nội dung |
|---|---|
| `40f000b` | Khôi phục `LeadsPage.tsx` bị cắt còn 12 dòng; sửa lỗi TypeScript trên nhánh `fix/staff-sales-leads-page`. |
| `0349f68` | Merge backend Lead/Customer vào nhánh sửa FE, xử lý conflict và hồi quy. |
| `8c80a99` | Đồng bộ FE–BE Lead: contact riêng, chuyển Customer tường minh, danh sách nhân viên/lịch sử phân công, bỏ đổi WON thủ công. |
| `415c0c9`, `b6f4914` | Tích hợp 3 nhánh vào `integration/sales-lead-customer`, giữ luồng Sales hiện có. |
| `637381e`, `9bc9757` | Sửa các mục review PR90–93; bỏ migration/overload cũ, siết dev staff; xóa `backend/sales-service/REVIEW_FIX_VERIFICATION.md` theo yêu cầu. |
| `430163f` | Nhánh riêng `feature/sales-legacy-v1-upgrade`: migration bảo toàn v1, bootstrap an toàn, kiểm thử PostgreSQL 17, VIN MHF. |
| `cb85e1c` | Push hai SQL PostgreSQL `02_vehicle.sql`, `03_sales.sql` với danh mục 8 dòng xe/32 phiên bản. |
| `83b9f29` | Sales gọi AI khi tạo Lead, lưu metadata, FE phân biệt điểm thật với chưa chấm. |

CI đã ghi nhận cho `83b9f29`: [Backend thành công](https://github.com/Mekong-Auto/Mekong-Auto-Project/actions/runs/47688555292), [Frontend/Mobile thành công](https://github.com/Mekong-Auto/Mekong-Auto-Project/actions/runs/47688556142). Đây là kết quả workflow đã bàn giao, không thay thế runtime production.

### Kiểm chứng catalog chỉ trong BE Sales — 07/12/2026, chưa commit

Người dùng giao chỉ làm phần thuộc BE Sales. Agent 1 và Agent 2 triển khai kiểm thử ở các file riêng; Agent 3 review độc lập và là đầu mối Maven. Khảo sát xác nhận code nghiệp vụ đã nhận model/variant động, không có giới hạn 3 dòng/12 phiên bản cần sửa. Không hardcode giới hạn 8/32 hoặc thêm policy cấm xe khác model quan tâm của Lead.

- Thay đổi chỉ trong `backend/sales-service`: `LeadScoringClientTest`, `LeadServiceTest`, `DevJdbcVehicleClientTest`, `QuotationServiceTest`, `DOCKER.md`. Giữ nguyên production code, config AI mặc định, API/schema/dependency; không sửa FE, AI, Vehicle, SQL hay DB gốc.
- Thêm 40 lượt regression: model 4–8 qua real scoring client với mock HTTP không request vẫn tạo/đọc Lead đúng ID và metadata chưa hỗ trợ; capability tương lai qua mock gửi nguyên ID, không suy AI thật đã hỗ trợ; lookup đủ variant 13–32 giữ model/tên/giá và SQL bind; quotation variant 32 cùng promotion Veloz/snapshot/replay, unknown variant và promotion sai model còn bị chặn.
- Maven JDK 21: `mvn -B -o -Dmaven.repo.local=C:\Users\pc\.m2\repository -pl sales-service -am test` từ `backend/` đạt **529/529 test, 0 failure/error/skipped**, kết thúc `2026-12-07T03:11:33+07:00`. Lượt đầu dùng cache mặc định thiếu dependency và không truy cập được Central; lượt offline dùng cache có sẵn đạt, không đổi dependency.
- Log `%TEMP%\mekong-sales-catalog-be-20261207\mvn-sales-catalog-test-offline.log`, SHA-256 `4CF0363C7A5B88182DE1D5C2B3EEB37A53160238709D2D15DD7260DA997FAA73`. Kết quả là unit/mock/service regression, không thay nghiệm thu DB catalog hoặc AI thật cho model 4–8. Không package/chạy JAR mới, không commit/push; CI nêu trên vẫn thuộc commit `83b9f29`.

### Nghiệm thu bổ sung binding và VIN–variant — PASS lúc 04:35:50 ngày 07/12/2026

Sau audit do người dùng chuyển, Agent 1 bổ sung 3 test binding trong `LeadScoringConfigTest`; Agent 2 bổ sung 2 test mismatch/match variant 32 trong `VinReservationServiceTest`. Agent 3 review và chạy Maven; Leader chỉ đối chiếu bằng chứng, không chạy thay.

- Lượt đầu: 534 test, 3 failure tại test context chuyển chuỗi thành List<Integer>. Agent 1 sửa harness bằng `ApplicationConversionService` trong initializer trước tạo bean; giữ đủ case, không sửa production/YAML/dependency.
- Bản cuối: targeted `LeadScoringConfigTest` **5/5**, full `mvn -B -pl sales-service -am test` **534/534**, 0 failure/error/skipped; `VinReservationServiceTest` **11/11**. JDK 21.0.10, kết thúc `2026-12-07T04:35:50+07:00`.
- Hash bản được nghiệm thu: `LeadScoringConfigTest.java` = `7927FABBC3970CD1301196E88C21AC7FC06C6F539A40EE9EB5743F5FA52BB9AE`; `VinReservationServiceTest.java` = `3B0E54D2EF62059630C139CB97A1EDEEDC3009A5B249B3DD7607AF3C1F9DAC37`.
- Evidence tại `%TEMP%\mekong-sales-ai-scoring\`: targeted `mvn-targeted-LeadScoringConfigTest.log` (SHA-256 `EFF8086F8D86C83B2B6587CF4F2533EC8085D6D2074DD84C95C877E23CAFF9E1`); full `mvn-sales-am-test-pass.log` (SHA-256 `598BA7C8FE3435E3767A4410899FECA79F7233AE91EDC461EE126B9DC79E644A`). Log failure `mvn-sales-am-test-final.log` giữ nguyên để đối chiếu.
- Chốt PASS phạm vi Spring context/unit/mock/service regression. Tổng thay đổi BE đang chờ commit là 6 file test + DOCKER.md; không thay production, API/schema/default AI, không package/chạy JAR hoặc tác động DB/container. Không kết luận DB thật có catalog mới hoặc AI thật đã hỗ trợ model 4–8. Không tự mở phase hay commit/push.

## 3. Contract và quy tắc kỹ thuật cần giữ

**Chẩn đoán IDE cập nhật 07/12 lúc 04:45:03 +07:** Agent 3 đã chạy `mvn -B -pl sales-service -am clean test-compile` bằng JDK 21, biên dịch lại 258 main và 72 test/helper Java, BUILD SUCCESS. Cả 4 class IDE báo thiếu đều tồn tại/tracked/đúng package; hash `LeadServiceTest` vẫn `40DBB3A28D3A8A4C62701048E7C2952AB2538C4DA03BD581E6D9EAC7D8756B48`. Không tái hiện lỗi bằng javac, chưa xác định cụ thể nguyên nhân IDE hoặc quan sát hết lỗi; ưu tiên reload Maven/Java Language Server, kiểm JDK 21 và Maven project import. Không sửa source để che diagnostic. Log `%TEMP%\mekong-sales-ai-scoring\mvn-clean-test-compile.log`, SHA-256 `0EE6E97605FC7EFD2F6FAA4750853A9B8DE31AE20E7380C728CAF3E8C5B0EA93`. Đây là compile, không phải chạy lại 534 test. Sau clean, JAR `sales-service/target/sales-service-1.0.0-SNAPSHOT.jar` không còn; thông tin JAR AEF2EBCD... trong tài liệu là lịch sử, không coi là artifact đang có trên đĩa.

- Java 21, Spring Boot 3.5.16, PostgreSQL 17, `ddl-auto=validate`; không tự thêm dependency hoặc mở phạm vi ngoài module được giao.
- Sales dùng `/api/v1/sales`, response `{data, message?, meta?}`, paging 1-based; lỗi `{status, code, message, details, timestamp, path}`. ID UUID, tiền BigDecimal/HALF_UP scale 2, timestamp API có offset.
- Staff chỉ thao tác dữ liệu thuộc phạm vi được giao; Manager quản lý Sales; GM chỉ đọc. Finance xác nhận tiền theo ngoại lệ riêng bên dưới; không cấp quyền đó cho Manager/Admin/Customer. Giữ kiểm tra URL, method và service/ownership.
- Spring MVC đặt tên tường minh cho path/query/header. PATCH rỗng/giống hệt phải giữ timestamp; `updated_at` do trigger quản lý, response sau ghi dùng flush/refresh. Không lộ SQL, token, secret hoặc PII trong log/response.
- Dev auth chỉ profile dev + bật cờ + loopback, cấm production/staging. Không trộn Bearer và dev header. Dev staff directory dùng allowlist `sales.security.dev-staff-ids` (`SALES_DEV_STAFF_IDS`), không chấp nhận UUID bất kỳ; JWT mode còn phụ thuộc Identity thật.
- Vehicle HTTP adapter và Finance upstream đầy đủ chưa nghiệm thu; `DevJdbcVehicleClient` chỉ dành dev, không coi adapter này là tích hợp production.
- Giữ giới hạn chạy JAR, baseline/manifest, SQL ghi và cleanup trong AGENTS.md. Người dùng tự chạy/dừng JAR mặc định; các lần chạy container cô lập trước đây là bằng chứng theo phạm vi đã được giao, không cấp quyền chạy lần mới.

## 4. Sales và Lead hiện đã có

- Customer: API danh sách/chi tiết/tạo/sửa và phạm vi sở hữu; FE Customers đã tích hợp API. Customer ID khác Identity user ID, `user_id` nullable; chưa có luồng liên kết tài khoản đã xác minh đầy đủ.
- Lead: tạo bằng contact riêng, không buộc tạo Customer trước; vẫn giữ tương thích request `customerId` cũ. Có xem/sửa, hoạt động, phân công, danh sách nhân viên, lịch sử phân công phân trang và luồng match/preview/chuyển Customer tường minh. `contactEmail`/`contactAddress` tùy chọn ở backend.
- `leadCode` được sinh theo năm UTC `LEAD-YYYY-NNNN`, không tự backfill mã cũ. Staff tạo tự gán mình; **backend hiện vẫn yêu cầu Manager truyền `assignedSalesStaffId`**. Không ghi rằng Manager tạo Lead chưa phân công đã đồng bộ hoàn toàn chỉ vì UI có lựa chọn để trống.
- Trạng thái tiến tới `CONTACTED/TEST_DRIVEN/NEGOTIATING`, LOST theo policy; không PATCH WON thủ công. Luồng ký hợp đồng (`POST /contracts/{id}/sign`) ghi `signed_at` và chuyển Lead WON theo policy/khóa hiện có. Xác nhận tiền không thay vai trò của ký hợp đồng.
- Test drive: chống trùng lịch theo VIN/staff, hoàn tất/hủy/feedback. Sales đã hỗ trợ VIN WMI `MHF` ngoài danh sách trước đó; DB existing phải có constraint phù hợp.
- Quotation: nháp/submit/approve/reject, tính tiền BigDecimal; P24 có promotions và snapshot khi áp dụng/thay/bỏ trên DRAFT, không cộng chồng. Hợp đồng đã có snapshot items từ báo giá (P17); không còn backlog “chưa ghi item/chưa ký”.
- VIN reservation: giữ xe/gia hạn/hủy/hết hạn, xác nhận cọc; hợp đồng từ reservation; thu chi hộ, hồ sơ vay, bàn giao, analytics và Customer Progress đã có phạm vi Sales được nghiệm thu trước đây. Không suy rằng mọi màn hình Staff/Customer đã nối toàn bộ API.
- Còn thiếu nghiệp vụ: hủy hợp đồng/giải phóng VIN/hoàn tiền đồng bộ; xóa hoặc lưu trữ Lead nếu cần; xác minh liên kết Customer–Identity; Finance ledger/giải ngân/quyết toán thực tế; Incoming/ETA/VIN 360 theo upstream.

### Xác nhận tiền và bàn giao (giữ policy P14)

Chỉ `FINANCE_CASHIER` ghi `POST /vin-reservations/{id}/confirm-deposit` và `POST /contracts/{id}/confirm-payment`. Sales giữ reference/snapshot, không giữ sổ giao dịch Finance.

- Confirm cọc: PENDING_DEPOSIT còn hạn → LOCKED; cùng reference khi LOCKED là no-op, reference khác/trùng nơi khác → 409; trạng thái cuối → 422. Advisory theo depositId trước khóa reservation, lấy thời gian DB sau khóa.
- `confirmedPaidAmount` là tổng tuyệt đối gồm cọc, > 0, không vượt giá và không giảm; bằng hiện tại là no-op nếu các guard còn hợp lệ. Reservation phải LOCKED và có depositId; chặn contract CANCELLED/handover COMPLETED. Thiếu tiền → DEPOSITED, đủ → FULLY_PAID, cho phép từ DRAFT lên thẳng FULLY_PAID.
- Khóa `contract → handover → reservation` khi cần các dòng này. Không tự đổi lock graph của luồng ký/Lead hoặc policy hủy. Confirm không tự ký, không tự tạo DISBURSED. No-op giữ `xmin/updated_at`.
- Hoàn tất bàn giao đòi FULLY_PAID + đủ tiền + PDI PASSED; khi hoàn tất mới chuyển reservation CONVERTED_CONTRACT. Cờ finance-confirmations mặc định false/dev true; 401/403 xử lý trước 503 do cờ tắt.

## 5. AI Lead Scoring — bản mới nhất

### Luồng và dữ liệu lưu

`LeadService.create()` gọi `POST /api/ai/lead-score` **một lần trước transaction ghi**, không gọi lại khi retry cấp mã Lead. HTTP correlation dùng UUID riêng, không gửi contact/PII làm định danh. Không sửa mô hình hoặc code ai-service trong đợt này.

- Thành công: xác minh response/correlation, probability hữu hạn trong 0..1, level/model_version hợp lệ; `aiScore = probability × 100`, HALF_UP scale 2; classification theo level. Lưu status SCORED, model version và thời điểm chấm.
- AI hiện chỉ hỗ trợ model ID 1–3; Sales có ID 1–8. ID chưa hỗ trợ → UNSUPPORTED_INPUT và không gọi HTTP; thiếu min/max budget → INSUFFICIENT_DATA, không tự bù dữ liệu thiếu bằng 0. Không tự ánh xạ ID mới sang model khác.
- New Lead dùng các đặc trưng khởi tạo theo prototype hiện có (prior score/classification và bộ đếm liên hệ bằng giá trị ban đầu); đây không phải bằng chứng độ chính xác ML. Cần chủ AI xác nhận feature contract/calibration khi mở rộng model, nguồn và missingness.
- AI lỗi vẫn tạo Lead HTTP 201. Giá trị vật lý tương thích có thể là 0/COLD, nhưng metadata phân biệt với kết quả AI thật; không có cơ chế tự chấm lại hay ghi đè điểm cũ khi upstream lỗi.

| `aiScoringStatus` | Ý nghĩa |
|---|---|
| SCORED | Đã nhận và xác minh kết quả AI; có version/thời điểm. |
| DISABLED | Tắt tích hợp bằng cấu hình. |
| INSUFFICIENT_DATA | Thiếu dữ liệu cần thiết để gửi chấm. |
| UNSUPPORTED_INPUT | Model/input chưa được AI hỗ trợ; gồm upstream 400/422. |
| UNAVAILABLE | Timeout/network hoặc upstream không khả dụng (401/403/429/5xx). |
| INVALID_RESPONSE | Response malformed/không hợp lệ, kể cả probability cực lớn. |
| NOT_SCORED | Lead cũ/chưa có bằng chứng inference. |

Metadata trả qua POST/GET/list: `aiScoringStatus`, `aiModelVersion`, `aiScoredAt`. Migration [025_sales_ai_scoring_metadata.sql](<Data Mekong-Auto/postgresql/migrations/025_sales_ai_scoring_metadata.sql>) thêm 3 cột, guard đúng DB/schema/type, chặn trạng thái chỉ có một phần metadata. Lead cũ giữ điểm đã có nhưng NOT_SCORED; không tự gán provenance.

FE Lead hiển thị badge trạng thái, chỉ coi SCORED là điểm/phân loại AI thật; dữ liệu thiếu metadata là chưa xác minh. KPI HOT/filter dùng trạng thái phù hợp; reload lấy metadata đã lưu, không biến fallback thành kết quả AI. Sửa budget/contact chưa tự chấm lại. Sort `aiScore` backend vẫn theo giá trị DB, chưa phải ranking chỉ từ inference đã xác minh; analytics legacy cũng cần đánh giá riêng.

### Cấu hình và kiểm thử

- `SALES_AI_SCORING_ENABLED` mặc định true; `AI_SERVICE_URL` mặc định `http://ai-service:8000`; connect/read mặc định 500/1500 ms (`SALES_AI_CONNECT_TIMEOUT_MS`, `SALES_AI_READ_TIMEOUT_MS`); supported IDs mặc định `1,2,3` (`SALES_AI_SUPPORTED_MODEL_IDS`). Không retry HTTP AI, không theo redirect; base URL/timeout được validate.
- Test overlay chỉ tắt AI trong `src/test/resources/config/application.yml`, giữ cấu hình main. Đã bỏ `src/test/resources/application.yml` từng che main gây 157 context errors; sửa kiểm tra null/scheme của `LeadScoringConfig`. Lỗi IDE missing symbol cũ không được coi là lỗi Maven hiện tại khi build sạch đã pass.
- Build/package JDK 21 của mốc `83b9f29`: `mvn -B -pl sales-service -am clean test package`, **489 test / 0 failure / 0 error / 0 skipped**. Frontend Node 22: **123 test**, type-check và build 3 portal đạt theo log bàn giao. Đợt regression BE bổ sung 529 test xem mục 2; không tạo JAR mới.
- JAR lịch sử tại mốc AI SHA-256: `AEF2EBCD17F5F95EA8AF1D1E52E800606C5CA1CD759A9AB1A1FD80AA64EA4AAB`; không dùng hash này để xác nhận JAR hiện tại. JAR validate DB clone ngày12/12 có SHA-256 `F41CD9E3A631FF250CBD2CD6915C96EB5796AA701B6C8D8036149E3A236DA4C6`.
- Runtime PostgreSQL 17 + FastAPI cô lập: kết quả thực probability 0.3716 → score 37.16/COLD, status SCORED/version `rf-balanced-v1`; POST/GET/list giữ nguyên. Thiếu budget, model 4 và upstream ngừng đều có fallback phù hợp.
- Malformed riêng: upstream nhận 1 POST, trả `1e1000000`; Sales 201/INVALID_RESPONSE (1.271 s), GET/list giữ status, không có model version/thời điểm.
- Timeout riêng: upstream nhận 1 POST và chờ 3.5 s > read timeout 1500 ms; Sales 201/UNAVAILABLE (2.43 s), không retry, GET/list giữ status. Không dùng lượt probe DNS lỗi trước đó làm bằng chứng malformed.
- Reload FE đã kiểm bằng test và GET/list; **chưa phải browser E2E JWT thật**. Tài nguyên runtime tạm đã được báo dọn; không dùng DB gốc.

## 6. Legacy v1 → v2, bootstrap và hai SQL danh mục

### Cách nâng cấp bảo toàn

Các file trong [postgresql/upgrades/README.md](<Data Mekong-Auto/postgresql/upgrades/README.md>) là đường nâng cấp thủ công; không tự được bootstrap gọi. Người dùng đã chọn bảo toàn dữ liệu ngay cả khi dump Sales khảo sát rỗng.

- `sales_v1_to_v2_input_schema.sql` khai báo mapping; `sales_v1_to_v2.sql` khóa nguồn/mapping, kiểm tính tương thích, chạy transaction và bảo toàn trường legacy vào archive. Không suy tiền thu, actor cập nhật, ngày ký, PDI hoặc liên kết Lead chỉ để qua constraint.
- Timezone nguồn phải khai báo rõ khi có timestamp; không mặc định mọi `timestamp(3)` là UTC. Kiểm quan hệ Customer–Lead–quotation–reservation–VIN và tính nhất quán archive. Schema trộn/unknown hoặc mapping sai phải abort sạch.
- Replay kiểm catalog thực: bảng/cột, các FK/CHECK/index trọng yếu, predicate index, trigger enabled/timing/function. Catalog sai bị từ chối, không tự sửa. Đã diễn tập ROLLBACK và replay; có negative thiếu LOCKED/thừa EXPIRED, đảo cột index, CHECK tautology, disabled/AFTER trigger, thiếu timezone, lệch liên kết/archive.
- Bộ test `test_sales_v1_to_v2.ps1` và fixture v1 trong repo là kiểm thử tái lập có ích, không phải file tạm cần xóa. Helper/checksum/log chạy từng lần để ngoài repo. Không khôi phục file `REVIEW_FIX_VERIFICATION.md` đã xóa.
- Migration v1→v2 không thay thế migration metadata AI: DB chạy code mới phải có các migration phù hợp đến 025 rồi mới `ddl-auto=validate`.

Hash cuối đã đối chiếu trên đĩa:

| Artifact | SHA-256 |
|---|---|
| `sales_v1_to_v2.sql` | `F375567BB79A75767043754CA9FD2790993F77878A4BFD0378ACA6EDA367EE1B` |
| `test_sales_v1_to_v2.ps1` | `8B9E5406F2A72F5A92ED3C676A241DF6BD1AEF6F7533FA6FC7EFCD24639E60AF` |
| `025_sales_ai_scoring_metadata.sql` | `9B7F6EC6827206A051D90B98FB7BF269FAEF4C117527748719E516AF4A4F15B1` |

### Bootstrap và hiện trạng DB

`devops/docker/database-init.sh` preflight chỉ đọc toàn bộ 6 DB trước pha ghi: FRESH/EXISTING/LEGACY_OR_UNKNOWN. Chỉ cần một DB legacy/unknown là dừng trước mọi ghi, kể cả Identity. EXISTING bỏ SQL nền/seed, chỉ chạy migration service theo thứ tự số; không tự nâng cấp legacy. Preflight dựa bộ bảng/cột yêu cầu, không thay kiểm catalog đầy đủ hoặc Hibernate validate.

Fresh/replay/legacy abort và guard sai DB/thiếu users của `001_identity.sql` đã kiểm trên PostgreSQL 17 cô lập. Lượt kiểm bootstrap cuối không có catalog diff hoặc data diff ngoài kỳ vọng; **3 thay đổi Workshop đã biết** vẫn có: status history thêm 6 dòng, backfill quotation `sent_at`, upsert giá/timestamp maintenance package. Không tuyên bố replay toàn 6 DB không ghi gì.

Snapshot restore 6 dump ngày 06/12 đã đối chiếu SHA-256: Identity 6 bảng/68 dòng (roles 11, permissions 24, role_permissions 33; users 0), Sales 10 bảng/0 dòng, Vehicle 5 bảng/0 dòng, Finance 8 bảng/0 dòng, Parts 8 bảng/0 dòng, Workshop 9 bảng/25 dòng service_bays. Đây là snapshot backup, không phải kiểm đếm DB đang chạy hiện tại. Các số seed P11–P17 thuộc môi trường khác/lịch sử, không dùng làm hiện trạng Docker legacy.

**Chưa áp dụng/nghiệm thu migration trên DB/volume gốc `docker_postgres_data`.** SQL, fixture và JAR validate trên bản sao đã đạt không đồng nghĩa môi trường thật đã sẵn sàng. Trước áp dụng thật cần backup/restore đã xác minh, mapping/timezone được duyệt, SQL ghi có duyệt và kế hoạch phục hồi.

### Danh mục xe mới

Hai file [02_vehicle.sql](<Data Mekong-Auto/postgresql/02_vehicle.sql>) và [03_sales.sql](<Data Mekong-Auto/postgresql/03_sales.sql>) đã push `cb85e1c`: **8 dòng xe, 32 phiên bản, 300 VIN** (không phải 32 model ID AI).

Không chạy lại seed mới trên DB có dữ liệu: variant ID 2,3,4,10,11,12 đã đổi nghĩa; Hilux model ID 3 đổi code `HILUX-REVO` → `HILUX` có nguy cơ conflict khi replay seed cũ. Cần mapping/catalog migration riêng nếu cập nhật DB existing. Seed Lead interested model và quotation variant còn có trường hợp lệch; chưa tự chỉnh vì không thuộc tích hợp AI.

## 7. Bằng chứng ngoài repo và phần còn mở

| Hạng mục | Vị trí bằng chứng local đã bàn giao |
|---|---|
| Review PR90–93 | `%TEMP%\mekong-sales-baselines\reviewfix-20261205-200716\` |
| Backup 6 DB + SHA-256 | `%TEMP%\mekong-docker-upgrade-20261206-113549\` |
| Schema survey / restore audit | `%TEMP%\mekong-sales-v1-survey-20261206-120020\`; `%TEMP%\mekong-restore-audit-20261206-132044\` |
| Migration test cuối trước AI | `%TEMP%\mekong-v1-upgrade-lead-final-tests.log` |
| Runtime restore/upgrade/validate trước AI | `%TEMP%\mekong-v1-final-runtime-20261206-190358\` |
| Bootstrap cuối | `%TEMP%\mekong-docker-bootstrap-verify\run-20261206-192827\` |
| Maven AI cuối | `%TEMP%\mekong-sales-ai-scoring\mvn-clean-test-package-3.log` |
| Malformed/timeout AI cuối | `%TEMP%\mekong-sales-ai-scoring\runtime-malformed-timeout-20261207-015126.log` |

File `%TEMP%` không đi theo clone và có thể bị Windows dọn; cần lưu trữ ngoài repo nếu muốn giữ audit. Test/fixture tái lập trong repo vẫn cần thiết; không commit dump, secret, dữ liệu test runtime hoặc script cục bộ không cần cho dự án.

Còn mở: nâng cấp DB gốc; mở rộng model AI/đặc trưng và chấm lại; Manager tạo Lead chưa phân công; sort/analytics chỉ từ inference đã xác minh; catalog existing/seed đồng bộ; JWT Identity thật, Vehicle HTTP, Finance ledger/callback/giải ngân/thu chi hộ; Customer Identity binding; hủy/hoàn tiền; GPLX private MinIO + HTTPS + Mobile E2E; xác minh xoay credential từng lộ ở `9084e41`. P21 đã có API upload GPLX phía Sales, nên không ghi là chưa triển khai upload; phần tích hợp storage/mobile thật vẫn chưa nghiệm thu.

Không có mục nào ở trên tự cấp lệnh mở phase. Leader chỉ đề xuất prompt/xét duyệt cho đến khi người dùng giao thực hiện.
