# Mekong Auto 3S

## Gói bàn giao hiện tại — 12/12/2026

- Nhánh hiện tại **`feature/sales-lead-contact-delivery`**, HEAD **`09c4ebc6a4cce22a12ac594b1c6978d6aefb465e`**. Hai commit đã push theo lệnh người dùng: `d2bf361` (P26/contact/seed/migration/test) và `09c4ebc` (đường nâng cấp Docker). Không coi là đã merge develop, deploy hoặc CI mới đã xanh; các trạng thái này chưa xác minh. Cập nhật ba tài liệu lần này chưa commit/push và không chạy lại test/runtime.
- Môi trường của nhóm là **Docker Compose**. DB Windows đã cập nhật không đại diện volume Docker. Gói có hướng dẫn Docker-native qua `database-init` và helper `sales_docker_db.py` chạy psql/pg_dump trong đúng container bằng Unix socket; không cần PostgreSQL client/credential trên host. Helper backup ra ngoài repo trước SQL ghi, giữ guard legacy và manifest; không tự start/stop hoặc sửa volume. Chưa áp dụng migration vào volume Docker existing của người dùng.
- Đường Docker đã kiểm **30 case PASS**, gồm helper chạy đúng container socket, Custom backup restore được 1.000 Lead, migrate replay bất biến và backfill rollback/commit qua helper. Không có thay đổi BE/FE trong lần bổ sung Docker; kết quả 564 BE/55 FE trước đó thuộc gói nền.
- Người dùng giao Leader trực tiếp đóng gói, tạo nhánh mới và commit/push. Nhánh bàn giao: `feature/sales-lead-contact-delivery`, nền `53240d0` (đã chứa develop `b99609f`, test-drive `411d1cc`, báo giá `4d0e3ab`). Giữ code P26 và thay đổi FE hiển thị tên/SĐT; không đưa file prompt, backup, credential hay log local vào Git.
- Source bổ sung seed contact cho 400 Lead liên kết Customer; 600 Lead chưa có nguồn giữ NULL. Migration mới `026_sales_vin_mhf.sql` đồng bộ bốn CHECK VIN; script backfill existing theo manifest nằm riêng trong `postgresql/upgrades/`, mặc định ROLLBACK, không chạy tự động trong bootstrap. Xem `Data Mekong-Auto/postgresql/upgrades/LEAD_CONTACT_DELIVERY.md` và bộ test Docker tái lập cùng thư mục.
- DB Windows `localhost:5432/mekong_sales` đã được nâng DDL019–025 và CHECK MHF qua pgAdmin theo lệnh người dùng: giữ 1.000 Lead/400 Customer, điền tên/SĐT cho 400 Lead từ đúng Customer, không giả dữ liệu cho 600 Lead khác; không tự chuyển đổi Customer, đổi owner/status/tiền/điểm AI. DB Identity/Vehicle và Docker volume gốc chưa thay đổi.
- Backup và bằng chứng local ngoài repo tại `%TEMP%\mekong-sales-db-sync-20261212\`; đã restore, rehearsal rollback, replay UPDATE0, kiểm checksum 13 bảng và JAR mới ddl-auto=validate/health UP trên bản sao. Guard đầu phụ thuộc collation đã dừng/rollback trước DDL; kiểm độc lập row-hash xác nhận 13/13 bảng khớp trước khi dùng checksum chuẩn hóa C. JAR SHA-256 `F41CD9E3A631FF250CBD2CD6915C96EB5796AA701B6C8D8036149E3A236DA4C6`; không chạy API live hoặc nghiệm thu FE/JWT/MinIO thật.
- Các mốc nhánh, chưa commit/push và DB chưa nâng cấp ngày 07–08/12 phía dưới là lịch sử, không phải hiện trạng gói bàn giao này. Luật Leader qua người dùng tiếp tục áp dụng ngoài công việc trực tiếp đã được giao.
- Kiểm tra gói `d2bf361`: **26 case PostgreSQL Docker PASS**, **564/564 test Sales JDK21 PASS**, **55/55 test Sales FE PASS** khi chạy tuần tự một worker, Staff type-check/build PASS. Gói Docker `09c4ebc` mở rộng thành **30 case PASS**, không cộng 26+30 thành 56. Lượt FE song song ban đầu có 3 lỗi/timeout; chạy tuần tự không đổi assertion đã đạt. Đây là bằng chứng local/cô lập, không phải CI/deployment. Log ngoài repo, script test tái lập trong source; prompt/dump/credential không nằm trong commit.
- P26 đã có code và test trong `d2bf361`: Manager-only `PATCH /api/v1/sales/test-drives/{id}/assignment` (body `salesStaffId`, active Sales, SCHEDULED chưa bắt đầu, chặn conflict/no-op); không đổi owner Lead hoặc tạo audit schema. `GET /api/v1/sales/test-drives/{id}/license-image` chỉ đọc đúng ảnh của lịch theo owner lịch/Manager/GM. Response lịch bổ sung modelId/modelName/variantId/variantName bằng batch lookup, nullable khi Vehicle không khả dụng. UI chọn Lead hiển thị tên/SĐT/mã Lead.
- Upload GPLX cũ vẫn yêu cầu test-drive và storage flags, MinIO private, public origin HTTPS và auth; việc thêm API/test không tự bật cấu hình deployment. Không tuyên bố lỗi upload FE đã hết nếu chưa smoke MinIO/HTTPS/browser thật. API catalog models/variants từ nhánh báo giá được giữ nguyên cùng batch lookup P26.
- Với Docker fresh: Compose `database-init` dùng seed/migration từ source. Với Docker existing: backup/restore và xác định schema, chạy migration trong container bằng helper, backfill chỉ theo manifest đã duyệt. Không chạy lại base03 để nâng DB existing, không dùng `down -v`, không nhầm cổng Windows5432 là Docker PostgreSQL. Hướng dẫn: [LEAD_CONTACT_DELIVERY.md](<Data Mekong-Auto/postgresql/upgrades/LEAD_CONTACT_DELIVERY.md>).

## Vai trò Leader — quy định của người dùng ngày 07/12/2026

- **Luật cố định bổ sung:** người dùng là trung gian duy nhất giữa Leader và 3 agent trợ lý. Leader gửi prompt trong hội thoại để người dùng chuyển, nhận báo cáo qua người dùng, xét duyệt và soạn prompt tiếp theo khi cần. Không tự liên hệ, khởi chạy hoặc giao việc trực tiếp cho agent. Quy định này thay thế cách điều phối trực tiếp trước đó.
- Công việc chính của Leader (Technical Lead) là tạo prompt, phân công và xét duyệt kết quả của 3 agent khác. Mặc định Agent 1 và Agent 2 triển khai theo phần việc không chồng lấn; Agent 3 review độc lập. Prompt phải nêu phạm vi, file sở hữu, phụ thuộc, điều kiện dừng, kiểm thử và bằng chứng cần bàn giao. Không tự khởi động agent hoặc giao chạy công việc mới khi người dùng chưa giao việc đó.
- **Khi người dùng chưa ra lệnh thực hiện, Leader chỉ được chỉnh sửa 3 file:** `AGENTS.md`, `BAN_GIAO_NGU_CANH_sales-service_v3_25-11-2026.md`, `PROGRESS.md`. Leader được đọc source, Git status/diff và bằng chứng có sẵn để soạn prompt, cập nhật ngữ cảnh, xét duyệt; không tự sửa code, SQL, cấu hình, test hay tài liệu khác; không tạo script/file hỗ trợ.
- Ngoài 3 file trên, Leader chỉ trực tiếp thực hiện khi người dùng yêu cầu rõ hành động và phạm vi. Không tự chạy build/test, khởi động/dừng JAR hoặc container, ghi DB, migration, cleanup, tạo/chuyển nhánh, stage/commit/push/merge hay triển khai. Khi đã có lệnh rõ, thực hiện trong phạm vi được giao và không hỏi lại quyền đã được duyệt cho cùng công việc.
- Báo cáo của agent, lỗi CI/IDE, backlog, nhánh đã tạo hoặc quyền của phase cũ không tự trở thành lệnh triển khai mới. Nếu chỉ được yêu cầu review hoặc tạo prompt, dừng ở kết luận và prompt; không sửa hộ các lỗi phát hiện. Prompt mặc định trả trong hội thoại, không tự lưu thành file ngoài 3 file cho phép.
- Xét duyệt phải đối chiếu nhánh/HEAD, file/hash, thời điểm và log đúng bản cuối; tách kết quả unit/mock, SQL cô lập, runtime thật và triển khai trên DB gốc. Thiếu bằng chứng thì ghi chưa xác minh, không suy PASS từ lời báo cáo hoặc JAR cũ. Không build đồng thời vào cùng `target/`; chỉ chốt JAR sau khi các agent đã dừng sửa.
- Khi dùng chung working tree, chỉ một đầu mối Git được người dùng giao. Không tự ghi đè, dọn hoặc commit thay đổi ngoài phạm vi của người khác. Việc cập nhật 3 tài liệu không bao gồm quyền tự commit/push.
- Quy định này thay thế quyền tự triển khai/commit/push của Leader trong tài liệu và prompt cũ. Các giới hạn module, schema, SQL ghi, JAR và quyền tài chính bên dưới tiếp tục áp dụng; ngoại lệ phải nằm trong lệnh rõ của người dùng.

## Lịch sử khảo sát nhánh P26 — 08/12/2026

Mục này ghi trạng thái bước A tại ngày 08/12; không phải việc còn chờ triển khai hiện tại. Code/test đã được đóng gói và push ở `d2bf361`.

- Theo yêu cầu FE Sales và lệnh tạo nhánh riêng, đã tạo `feature/sales-p26-test-drive-manager-support` từ `0cde27429efda387e276856e8d6cc098b1b563a8` (commit đã push trên nhánh AI trước đó). File `Prompt kiem tra tien do.md` vẫn untracked, không commit. Các mô tả nhánh/working tree ngày 07/12 bên dưới là lịch sử.
- P26 đang bước A: Leader khảo sát chỉ đọc và soạn 3 prompt qua người dùng, chưa sửa source/chạy test/runtime. Phạm vi dự kiến: xử lý khả dụng upload GPLX hiện có; khảo sát bổ sung thông tin dòng/phiên bản xe và phân công lại nhân viên cho lịch lái thử phía Manager. Chưa chốt endpoint/policy hoặc duyệt schema mới; không tự mở scope FE/Vehicle/AI/SQL.
- Upload đã có `POST /api/v1/sales/test-drives/license-images` (multipart leadId/file); interceptor yêu cầu cả `test-drives-enabled` và `license-image-storage-enabled`, cờ storage mặc định false. Thông báo ảnh FE phù hợp lỗi feature gate, chưa xác minh cấu hình deployment/MinIO/HTTPS thực tế. Không bật cờ khi thiếu storage config, không bỏ private storage/auth hoặc HTTPS guard để ép chạy.

## Mốc bàn giao lịch sử — 07/12/2026

- Workspace `D:\HKDN\hỗ trợ fix`; nhánh `feature/sales-ai-lead-scoring`, HEAD code `83b9f2906ca2bdfefb6eefa8f6517eb21a3ea81e` (`83b9f29`). Đây là mốc code trước đợt cập nhật 3 tài liệu này, không phải xác nhận đã merge `develop` hoặc triển khai production.
- Chuỗi mới nhất: tích hợp FE Lead/Customer + backend (`415c0c9`, `b6f4914`) → sửa review (`637381e`, `9bc9757`) → nâng cấp Sales legacy/kiểm bootstrap (`430163f`) → cập nhật hai SQL danh mục (`cb85e1c`) → AI scoring (`83b9f29`). Các nhánh nguồn đã tích hợp theo commit lúc bàn giao; không mặc định chứa thay đổi nguồn phát sinh về sau.
- Sales tạo Lead đã gọi `POST /api/ai/lead-score` một lần trước transaction ghi/retry cấp mã. Lưu `aiScoringStatus`, `aiModelVersion`, `aiScoredAt`; AI lỗi vẫn tạo Lead và trả trạng thái rõ. FE chỉ hiển thị điểm/phân loại như kết quả AI khi `SCORED`. Model AI hiện hỗ trợ ID `1–3`; Sales có `1–8`; không tự ánh xạ model chưa hỗ trợ.
- Migration metadata đã được người dùng duyệt riêng: `Data Mekong-Auto/postgresql/migrations/025_sales_ai_scoring_metadata.sql`. Nâng cấp v1→v2 thủ công nằm trong `postgresql/upgrades/`, tách khỏi bootstrap tự động; bản mới cần tiếp tục áp dụng các migration phù hợp đến `025`. Không coi code/migration đã push là DB thật đã nâng cấp.
- Hai SQL `02_vehicle.sql`, `03_sales.sql` đã push ở `cb85e1c`: 8 dòng xe / 32 phiên bản, 300 VIN. Không chạy lại seed mới trên DB cũ để cập nhật catalog; một số ID/ý nghĩa đã đổi và cần kế hoạch mapping riêng.
- Mốc build/package `83b9f29`: JDK 21 Maven **489/489** test; frontend Node 22 **123/123**, type-check và build 3 portal đạt. Runtime AI/PostgreSQL 17 cô lập đạt cả thành công, thiếu dữ liệu, model chưa hỗ trợ, unavailable, malformed và timeout; POST/GET/list giữ metadata. JAR SHA-256 `AEF2EBCD17F5F95EA8AF1D1E52E800606C5CA1CD759A9AB1A1FD80AA64EA4AAB`.
- Theo lệnh chỉ làm BE Sales ngày 07/12, Agent 1–2 đã bổ sung regression catalog, Agent 3 review và chạy Maven JDK 21 offline: **529/529 test, 0 failure/error/skipped**. Đợt này mới nằm working tree: 4 file test và `backend/sales-service/DOCKER.md`, không đổi production/schema/default AI. Kiểm model 4–8 vẫn tạo Lead với UNSUPPORTED_INPUT, lookup variant 13–32 và quotation/promotion variant 32; đây là unit/mock, không nghiệm thu DB thật/AI 8 model. Log `%TEMP%\mekong-sales-catalog-be-20261207\mvn-sales-catalog-test-offline.log`; chưa commit/push, không package JAR mới.
- DB/volume gốc chưa được nghiệm thu nâng cấp; JWT Identity thật, Vehicle HTTP/Finance đầy đủ, Mobile/HTTPS/MinIO end-to-end còn riêng. Xem hai tài liệu bàn giao/tiến độ để biết bằng chứng và giới hạn; không tự mở phase tiếp theo.
- Mốc kiểm thử lịch sử ngày 07/12: **534/534 PASS** trên JDK 21, kết thúc `2026-12-07T04:35:50+07:00`, sau khi bổ sung 3 case binding cấu hình và 2 case VIN–variant. Lỗi conversion ở test context đã sửa trong `LeadScoringConfigTest` bằng `ApplicationConversionService`, không đổi production. Agent 3 chạy targeted 5/5 rồi full suite 534/534, 0 failure/error/skipped; Leader đối chiếu hash file/log và chốt PASS. Log `%TEMP%\mekong-sales-ai-scoring\mvn-sales-am-test-pass.log`, SHA-256 `598BA7C8FE3435E3767A4410899FECA79F7233AE91EDC461EE126B9DC79E644A`. Tại mốc đó 6 file test + DOCKER.md chưa commit/push; đã được commit/push sau đó ở `0cde274`. Không nghiệm thu DB/AI thật bằng lượt test này.

- Chẩn đoán IDE sau đó: Agent 3 chạy JDK 21 `mvn -B -pl sales-service -am clean test-compile`, PASS lúc `2026-12-07T04:45:03+07:00`, biên dịch lại 258 main + 72 test/helper Java; không tái hiện 4 lỗi missing symbol của `LeadServiceTest`. Hash file không đổi. Chưa quan sát IDE hết đỏ; kiểm Java Language Server/cache/classpath/project import thay vì tự sửa source. Log `%TEMP%\mekong-sales-ai-scoring\mvn-clean-test-compile.log`, SHA-256 `0EE6E97605FC7EFD2F6FAA4750853A9B8DE31AE20E7380C728CAF3E8C5B0EA93`. Lệnh này không chạy test; 534 PASS thuộc lượt trước. Sau `clean`, JAR Sales trong `target/` hiện không còn; hash JAR AEF2EBCD... phía trên chỉ là artifact lịch sử, cần package mới nếu được giao chạy app.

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
- Quy tắc Git Sales: chỉ tạo nhánh khi được giao phase/hành động tương ứng; dùng HEAD mới nhất đã xác minh của chuỗi Sales, không quay về P17 làm nền. Phase đánh số dùng `feature/sales-p<số>-<tên>`, nhánh tích hợp/hotfix theo tên đã được giao. Một đầu mối Git khi 3 agent dùng chung working tree; stage chọn lọc, commit/push/merge chỉ trong phạm vi người dùng giao rõ. Không tự merge `develop` hoặc merge vào `feature/backend-sales`, không tự xóa nhánh/force-push. Áp dụng giới hạn Leader ở đầu tài liệu.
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
