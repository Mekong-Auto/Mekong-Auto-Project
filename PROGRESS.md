# Mekong Auto 3S — Tiến độ Sales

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
