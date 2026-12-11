# Bàn giao tên/SĐT Lead và schema Sales

Gói này đi theo source khi clone. Nó không sao chép DB hoặc credential của máy người phát triển. Mỗi môi trường phải chạy migration phù hợp trước khi dùng JAR mới.

## Dành cho nhóm chạy Docker Compose

**DB cần cập nhật là DB trong container `mekong-postgres-17`, không phải PostgreSQL Windows của máy host.** Việc cập nhật Windows DB qua pgAdmin trước đây không nâng cấp volume Docker. Helper `sales_docker_db.py` dùng Unix socket trong đúng container, không dùng cổng 5432/credential của host và không cần cài `psql` trên host. Cần Python 3 và Docker CLI.

### Volume Docker mới, chưa có dữ liệu

Từ root repo, cấu hình `.env` của nhóm rồi chạy:

```powershell
docker compose -f devops/docker/docker-compose.yml up -d postgres
docker compose -f devops/docker/docker-compose.yml run --rm database-init
```

`database-init` mount SQL từ source hiện tại ở `/scripts`, chạy base/seed cho DB FRESH và các migration Sales đến 026. Seed mới cho kết quả 1.000 Lead/400 contact; bootstrap không tự backfill DB existing. Nếu bất kỳ DB nào legacy/unknown, preflight toàn cục dừng trước ghi: không bỏ guard, chạy quy trình nâng cấp đúng service. Không dùng `down -v` để xử lý lỗi DB.

### Volume Docker existing

Các lệnh sau chỉ thao tác DB `mekong_sales` trong container đã chọn. Helper không tự start/stop service, không xóa volume; dừng ứng dụng ghi và kiểm backup/restore trên bản sao trước bước migration.

Nếu host chỉ có Docker, có thể chạy migration bằng service `database-init` một lần, **sau khi đã backup/restore và xác nhận schema v2**. Cách này vẫn dùng mount `/scripts` và credential của Compose, không cài Python/psql trên host, không gọi bootstrap toàn bộ service:

```powershell
docker compose -f devops/docker/docker-compose.yml run --rm --no-deps --entrypoint /bin/sh database-init -c 'set -eu; for sql in /scripts/migrations/[0-9][0-9][0-9]_sales*.sql; do psql -X -w -h "$PGHOST" -U "$POSTGRES_USER" -d mekong_sales -v ON_ERROR_STOP=1 -f "$sql"; done'
```

Hoặc dùng helper Python để có backup ngoài repo tự động và lệnh kiểm tra/backfill thuận tiện:

```powershell
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' check
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' backup
# Chỉ sau khi đã xác định v2, kiểm restore và duyệt migration:
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' migrate
```

Có thể thêm `--container <tên-container>` và `--user <role-DB>` nếu khác mặc định. User mặc định lấy từ `POSTGRES_USER` trong container; password chỉ tồn tại trong child environment, không in ra. `backup` tạo Custom dump + SHA-256 ngoài repo. `migrate` và `run` luôn tạo backup mới trước khi thực thi SQL, dừng ở lỗi đầu tiên; các file migration có transaction riêng. Legacy v1 bị guard002 từ chối, không tự nâng cấp hoặc seed lại.

Để bổ sung contact cho DB existing, làm đúng bước xác minh/duyệt manifest ở mục dưới, sau đó chạy bằng container:

```powershell
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' run --file 'Data Mekong-Auto/postgresql/upgrades/sales_lead_contact_backfill_input.sql'
# Nạp file manifest SQL riêng của môi trường, đã xác minh và duyệt UUID:
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' run --file '<approved-manifest.sql>'
# Diễn tập: mặc định ROLLBACK
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' run --file 'Data Mekong-Auto/postgresql/upgrades/sales_lead_contact_backfill.sql'
# Chỉ khi kết quả diễn tập và phạm vi đã được duyệt:
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' run --file 'Data Mekong-Auto/postgresql/upgrades/sales_lead_contact_backfill.sql' --commit-backfill
```

`--commit-backfill` chỉ đổi câu ROLLBACK cuối của đúng script được đóng gói; không sửa guard và không cho chạy base03 trên existing. Không commit manifest, dump hoặc credential môi trường lên Git. Bước nạp manifest là thao tác ghi riêng, không được coi là đã chạy thử chỉ vì bước backfill mặc định rollback.

Khi DB sẵn sàng, rebuild ứng dụng theo cấu hình Compose của nhóm. Sales trong Compose dùng hostname `postgres:5432` của mạng Docker. Nếu host có Windows PostgreSQL chiếm 5432 thì container mapping `5432:5432` không khởi động được: giải quyết port theo cấu hình môi trường trước, không nhầm Windows DB là Docker DB và không tự dừng/xóa DB khác.

## Thành phần

- `../03_sales.sql`: schema/seed cho DB **mới, trống**. 400 Lead liên kết Customer lấy contact từ đúng Customer; 600 Lead chưa có nguồn vẫn để NULL. `ON CONFLICT` không sửa Lead đã tồn tại. Không chạy lại file nền để nâng cấp DB existing.
- `../migrations/020..025`: contact, chuyển đổi Customer, owner và metadata AI đã có trong chuỗi migration Sales.
- `../migrations/026_sales_vin_mhf.sql`: đồng bộ bốn CHECK VIN nhận thêm `MHF`, kiểm đúng biểu thức trước/sau, validate dữ liệu, không đổi dòng nghiệp vụ; replay là no-op. Không cập nhật danh mục Vehicle hoặc remap variant ID.
- `sales_lead_contact_backfill_input.sql` và `sales_lead_contact_backfill.sql`: đường bổ sung contact **thủ công, theo manifest đã duyệt**, không tự chạy trong bootstrap.
- `test_sales_contact_delivery.py`: kiểm chứng PostgreSQL 17 cô lập, không nối DB thật.

## DB existing: nâng schema trước

1. Dừng các ứng dụng ghi; backup Custom và kiểm restore trên bản sao PostgreSQL 17. Giữ checksum, UUID, số dòng và dữ liệu nghiệp vụ trước/sau ngoài repo.
2. Xác định schema. Legacy v1 phải theo `README.md` trong thư mục này; không bỏ guard của `002_sales.sql` để chạy ép. Schema v2 chạy các migration Sales còn thiếu theo thứ tự. Không chạy nhầm migration của service khác.
3. Với nhóm Docker, dùng helper ở mục trên. Ví dụ dưới chỉ dành cho PostgreSQL host có `psql`/libpq đã cấu hình, không dùng để xác nhận volume Docker đã nâng cấp:

```powershell
$salesMigrations = Get-ChildItem -LiteralPath 'Data Mekong-Auto/postgresql/migrations' -File |
  Where-Object Name -Match '^\d{3}_sales(?:_.*)?\.sql$' | Sort-Object Name
foreach ($salesMigration in $salesMigrations) {
  & psql -X -w -v ON_ERROR_STOP=1 -d mekong_sales -f $salesMigration.FullName
  if ($LASTEXITCODE -ne 0) { throw "Dừng tại $($salesMigration.Name); kiểm nguyên nhân, không nới guard." }
}
```

Migration `019` có chính sách pause promotion seed legacy. Đối chiếu nội dung và dữ liệu thật khi duyệt migration; không coi đây là bước chỉ thêm cột. Các script có transaction riêng, không được khẳng định cả chuỗi tự rollback nếu một file sau bị lỗi.

4. Kiểm JAR đúng source với `ddl-auto=validate`; không dùng `ddl-auto=update`. Không tự suy timestamp, tiền thu, người cập nhật, chữ ký hoặc PDI cho legacy.

## DB existing: bổ sung contact có nguồn

Không gán `customer_converted_at/by` để làm xuất hiện tên/SĐT. Chính sách chỉ trả Customer summary sau chuyển đổi tường minh được giữ nguyên; contact riêng của Lead có thể hiển thị mà không giả lịch sử chuyển đổi.

1. Chạy `sales_lead_contact_backfill_input.sql` bằng Query Tool hoặc `psql -X -w -v ON_ERROR_STOP=1`. File này chỉ tạo bảng input rỗng trong `migration_input`.
2. Xem các UUID ứng viên bằng SELECT; xác minh `leads.customer_id` là liên kết đáng tin cậy và chốt danh sách UUID/phạm vi trường được phép bổ sung. Không tự coi mọi UUID dương hoặc mọi Customer liên kết là đã được phê duyệt.
3. Nạp **chỉ các UUID đã duyệt**. Ví dụ sau chứa placeholder, phải thay bằng danh sách đã xác minh; không dùng fixture hoặc UUID của máy người khác:

```sql
BEGIN;
SET LOCAL TIME ZONE 'UTC';
INSERT INTO migration_input.lead_contact_manifest
    (lead_id, customer_id, fill_name, fill_phone, lead_fingerprint, customer_fingerprint)
SELECT l.lead_id, l.customer_id,
       NULLIF(btrim(l.contact_full_name), '') IS NULL AND NULLIF(btrim(c.full_name), '') IS NOT NULL,
       NULLIF(btrim(l.contact_phone), '') IS NULL AND NULLIF(btrim(c.phone), '') IS NOT NULL,
       md5((to_jsonb(l) - ARRAY['contact_full_name','contact_phone','updated_at'])::text),
       md5(to_jsonb(c)::text)
FROM public.leads l JOIN public.customers c USING (customer_id)
WHERE l.lead_id IN ('<approved-lead-uuid>'::uuid)
  AND ((NULLIF(btrim(l.contact_full_name), '') IS NULL AND NULLIF(btrim(c.full_name), '') IS NOT NULL)
    OR (NULLIF(btrim(l.contact_phone), '') IS NULL AND NULLIF(btrim(c.phone), '') IS NOT NULL));
COMMIT;
```

Manifest là input riêng của môi trường, không commit lên Git. Khóa chính chặn nạp trùng; không tự ghi đè manifest cũ để vượt lỗi fingerprint. Fingerprint Lead giữ các trường nghiệp vụ, bỏ hai contact đang bổ sung và timestamp; fingerprint Customer giữ toàn dòng. Cùng timezone UTC được dùng lúc chụp và lúc kiểm.

4. Chạy `sales_lead_contact_backfill.sql` nguyên bản: kết thúc **ROLLBACK**, dùng để diễn tập. Guard lỗi thì dừng. Chỉ khi đối chiếu manifest/kết quả và được duyệt chạy thật mới đổi **câu ROLLBACK cuối file** thành `COMMIT` trên bản thực thi. Không sửa các guard hoặc UPDATE để ép chạy.
5. Chỉ trường được chọn và đang NULL/rỗng/whitespace được điền. Tên có sẵn không bị thay khi thiếu SĐT, và ngược lại. Customer mất/đổi, Lead đổi owner/quan hệ/trường nghiệp vụ, hoặc contact mục tiêu có chỉnh sửa xung đột sẽ abort cả transaction. Không có nguồn thì không dựng tên/SĐT giả.
6. `updated_at` thay đổi theo trigger trên dòng được bổ sung; replay cùng manifest không UPDATE và giữ `xmin/updated_at`. Script chỉ xuất số lượng, không log tên/SĐT khách.

## Kiểm chứng sau khi chạy

```sql
SELECT count(*) AS total_leads,
       count(*) FILTER (WHERE NULLIF(btrim(contact_full_name), '') IS NOT NULL
                         AND NULLIF(btrim(contact_phone), '') IS NOT NULL) AS complete_contacts
FROM public.leads;
```

DB mới theo seed này phải có `1000 | 400`. Với DB nghiệp vụ khác, đối chiếu theo manifest thực tế; không ép số lượng 400/1000. GET/list Lead phải giữ contact và không tự chuyển đổi Customer. Staff Portal hiển thị tên, SĐT và mã Lead ở danh sách chọn lịch.

## Chạy bộ kiểm thử tái lập

Từ root repo, cần Python 3 và Docker Linux containers:

```powershell
python 'Data Mekong-Auto/postgresql/upgrades/test_sales_contact_delivery.py'
```

Script tạo container PostgreSQL 17 riêng với `--network none`, không gắn volume DB gốc, tự dọn đúng container test. Kiểm fresh seed, MHF hợp lệ/sai, bảo toàn contact có sẵn, manifest stale, rollback/replay và `xmin/updated_at`. Evidence nằm trong thư mục TEMP được in cuối lượt chạy. Đây không thay nghiệm thu JWT, MinIO hoặc API trên DB production.
