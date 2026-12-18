# Mekong Auto 3S — Hướng dẫn chạy Docker và trình diễn từng luồng

Ngày soạn: **15/12/2026**. Mục đích: chuẩn bị buổi báo cáo chi tiết toàn dự án, mở ứng dụng và đi từng luồng nghiệp vụ, có đối chiếu dữ liệu lưu trên máy chủ.

**Đây là hướng dẫn để chạy và diễn tập sau. Lượt soạn tài liệu này chưa build, chạy container, migration, API nghiệp vụ hoặc kiểm thử hệ thống.** Các kết quả mong đợi dưới đây là tiêu chí cần kiểm tra, chưa phải kết quả nghiệm thu.

## 1. Mốc source và kết quả đồng bộ develop

- Nhánh local: `feature/sales-lead-contact-delivery`.
- HEAD: `09c4ebc6a4cce22a12ac594b1c6978d6aefb465e`.
- Đã `git fetch origin develop` ngày 15/12/2026; `origin/develop` ở `b99609f71b8f425e2aa9031869ed8012029b3ee1`.
- Đã `git merge --no-edit origin/develop`, kết quả **Already up to date**. Develop đã là tổ tiên của HEAD; local đi trước 18 commit, không có commit mới từ develop cần nhập.
- Không có merge commit mới và chưa push trong lượt này. Các tài liệu đang sửa và file prompt local được giữ nguyên. Việc merge develop về local không đưa code local lên develop, và không lấy các nhánh tính năng khác chưa được merge vào develop.

## 2. Phạm vi trình diễn theo source hiện có

Phân biệt ba mức khi báo cáo: **API có trong source**, **giao diện đang dùng API**, **đã diễn tập thành công trên Docker**. Chỉ đánh dấu mức cuối sau khi chạy thật. Một trang mở được hoặc đổi trạng thái trên màn hình chưa chứng minh có ghi DB.

| Thành phần | Đường chạy trong repo | Giới hạn cần nói rõ trong buổi báo cáo |
|---|---|---|
| PostgreSQL, Redis, MinIO, Mockoon, Adminer | Có trong Compose local | PostgreSQL có 6 DB; Mockoon là cổng hãng mô phỏng |
| Identity và API Gateway | Có Dockerfile, Compose và API đăng nhập/JWKS | Cần kiểm tài khoản, JWT, quyền và gọi qua Gateway thật |
| Sales và AI Lead Scoring | Có Dockerfile và Compose; Staff có API Lead, Customer, báo giá, lái thử, báo cáo | Sales dev đọc Vehicle qua JDBC chỉ đọc; không phải tích hợp Vehicle HTTP đã hoàn tất |
| Sales giữ VIN, phê duyệt, xác nhận tiền | Backend có API | `VinHoldsPage`, `ApprovalsPage`, `FinancePage` hiện dùng `data/mock`; trình diễn nghiệp vụ thật bằng API khi UI chưa nối |
| Workshop | Backend có Compose và các API lịch hẹn, tiếp nhận, Job Card, vật tư, QC | Các trang Staff Reception, Kanban, Job Cards, Tasks và QC đang nhập `data/mock`; cần dùng API/Mobile đã nối để chứng minh ghi thật |
| Parts | Có Dockerfile, Compose, API và các trang Staff gọi API | Kiểm riêng nhập/xuất, giữ hàng, đơn mua, backorder và đơn khách; không suy tất cả đã đạt từ health |
| Vehicle | Compose gắn profile `pending`; chưa có Dockerfile tại nhánh này | Trang `/staff/vehicle/vins` dùng dữ liệu mẫu; nút PDI trên trang không cập nhật DB Vehicle |
| Finance độc lập | Compose gắn profile `pending`; chưa có Dockerfile tại nhánh này | Sales chỉ có snapshot tiền/reference; chưa đại diện sổ thu chi Finance |
| Customer Portal | Có profile `frontend` | Catalog xe và tạo lịch lái thử đang mô phỏng; một số màn Workshop có fallback demo; cần nhìn Network và nguồn dữ liệu |
| Admin Portal | Có workspace, `App.tsx` còn scaffold | Compose local chưa khai báo service Admin; không trình bày thành cổng quản trị hoàn chỉnh |
| Mobile | Ứng dụng chính ở `mobile-app/`; có hướng dẫn Expo và Dockerfile xuất web trong devops | Compose local không có Mobile; bản web không thay kiểm camera/thiết bị Android/iOS; mock API/socket phải công khai |
| AI dự báo phụ tùng | Là yêu cầu ở mức tổng quan dự án | `ai-service/app/main.py` hiện khai báo API Lead Scoring; chưa thấy API forecast trong file này, chưa đưa vào danh sách đã chạy |

**Không bật profile `pending` để cố chạy toàn bộ.** Với source này, lệnh Compose mặc định chạy các service đã được cấu hình; “chạy toàn dự án” vẫn còn các phần pending, scaffold và giao diện mẫu như bảng trên.

Nguồn đối chiếu: [Compose local](devops/docker/docker-compose.yml), [routes Sales](frontend/apps/staff-portal/src/routes/sales-routes.tsx), [routes Service](frontend/apps/staff-portal/src/routes/service-routes.tsx), [routes Parts](frontend/apps/staff-portal/src/routes/parts-routes.tsx), [Admin scaffold](frontend/apps/admin-portal/src/App.tsx), [Mobile README](mobile-app/README.md).

## 3. Chuẩn bị máy và môi trường

### 3.1. Công cụ và cổng

Chạy các lệnh trong tài liệu bằng **PowerShell tại root repo**. Cần Docker Desktop hoạt động ở chế độ Linux containers và Docker Compose v2. Build cần truy cập registry image, Maven và npm; Dockerfile đã chứa công cụ Java/Node/Python cho các service tương ứng, không cần chạy Maven/npm host để khởi động Compose.

```powershell
Set-Location -LiteralPath 'D:\HKDN\hỗ trợ fix'
docker version
docker compose version
docker info --format '{{.OSType}}'
```

Lệnh cuối cần trả `linux`. Nếu clone ở đường dẫn khác thì thay `Set-Location` cho đúng.

| Cổng host | Thành phần | URL cần mở hoặc kiểm tra |
|---|---|---|
| 5173 | Customer Portal | `http://localhost:5173` |
| 5174 | Staff Portal | `http://localhost:5174/login` |
| 8080 | API Gateway | `http://localhost:8080/health` |
| 8081 | Identity | `http://localhost:8081/api/v1/auth/health` |
| 8082 | Sales | `http://localhost:8082/health` |
| 8084 | Workshop | `http://localhost:8084/` — có thể trả 401 khi yêu cầu auth |
| 8085 | Parts | `http://localhost:8085/api/v1/parts/health` |
| 8087 | Adminer | `http://localhost:8087` |
| 8000 | AI | `http://localhost:8000/`, tài liệu API ở `/docs` |
| 3001 | Mockoon OEM | `http://localhost:3001/api/v1/oem/recalls` |
| 9000 / 9001 | MinIO API / Console | `http://localhost:9000/minio/health/live` / `http://localhost:9001` |
| 5432 / 6379 | PostgreSQL / Redis | Dùng CLI hoặc công cụ DB; không phải trang web |

8083/8086 là cổng dự kiến của Vehicle/Finance pending, không phải service đang chạy mặc định. 5175 không có service Admin trong Compose local.

Kiểm cổng trước khi chạy, đặc biệt máy đang có PostgreSQL Windows trên 5432:

```powershell
$demoPorts = 5173,5174,8080,8081,8082,8084,8085,8087,8000,3001,9000,9001,5432,6379
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $_.LocalPort -in $demoPorts } |
  Select-Object LocalAddress,LocalPort,OwningProcess
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
```

Nếu có xung đột, xác định ứng dụng/container sở hữu trước. Không tự dừng DB khác. Nếu cần đổi cổng host, phải thống nhất override Compose và URL phía browser; hostname nội bộ giữa các container vẫn là `postgres:5432`, `sales-service:8082`, v.v.

### 3.2. File môi trường

```powershell
if (-not (Test-Path -LiteralPath 'devops/docker/.env')) {
  Copy-Item -LiteralPath 'devops/docker/.env.example' -Destination 'devops/docker/.env'
}
```

Chỉnh `.env` local theo môi trường nhóm; không ghi đè file đã có và không commit credential. Các nhóm biến cần đối chiếu:

| Nhóm biến | Cách cấu hình |
|---|---|
| `APP_ENV` | `development` cho dữ liệu trình diễn; production bỏ một số seed Workshop/Parts, không dùng để kỳ vọng có dữ liệu demo |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Khớp DB/volume thực tế; đổi password trong `.env` không tự đổi password role của volume cũ |
| `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET` | Cấu hình local; Workshop và Sales dùng bucket khác nhau |
| `MINIO_PUBLIC_URL` | URL browser/điện thoại truy cập được; localhost chỉ phù hợp thiết bị đang chạy Docker |
| `IDENTITY_JWT_ISSUER`, `SALES_JWT_*`, `WORKSHOP_JWT_*` | Khớp issuer, JWKS, audience và roles claim; giữ xác thực JWT thật cho diễn tập tích hợp |
| `SALES_LICENSE_IMAGE_STORAGE_ENABLED` | Giữ `false` tới khi đủ bucket private, credential riêng và HTTPS origin hợp lệ |
| `SALES_LICENSE_STORAGE_*` | Endpoint nội bộ có thể là `http://minio:9000`; public origin phải là HTTPS truy cập được và được thiết bị tin cậy |

Không thêm biến tùy ý vào `.env` rồi giả định container đã nhận: Compose chỉ chuyển các biến được khai báo hoặc tham chiếu. Với profile Sales `dev`, các feature nghiệp vụ được bật trong `application-dev.yml`; storage ảnh vẫn có cờ riêng.

### 3.3. Chốt môi trường mới hay volume có dữ liệu

**Môi trường mới:** chỉ dùng đường fresh ở mục 4 khi đã xác định đúng project/container/volume chưa có dữ liệu nghiệp vụ cần giữ.

**Volume existing:** làm mục 5 trước. `database-init` có thể chạy migration và ghi dữ liệu; đây không phải một lệnh kiểm tra chỉ đọc. Không chạy lệnh fresh để thử xem DB cũ có lên hay không.

Compose có `container_name` cố định như `mekong-postgres-17`; chỉ đổi `-p` không tạo được bộ môi trường cô lập hoàn chỉnh. Không đổi project name khi dùng volume cũ vì có thể nối sang volume khác và tạo cảm giác mất dữ liệu.

## 4. Khởi chạy Docker trên môi trường fresh đã xác nhận

Tất cả lệnh Compose dưới đây chỉ dùng file local, không thêm `docker-compose.server.yml`, không gọi script deploy Azure và không bật monitoring/server profile.

### 4.1. Kiểm cấu hình, sau đó khởi chạy

```powershell
docker compose --env-file devops/docker/.env -f devops/docker/docker-compose.yml --profile frontend config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Cấu hình Compose lỗi; dừng trước khi khởi chạy.' }

docker compose --env-file devops/docker/.env -f devops/docker/docker-compose.yml --profile frontend config --services

docker compose --env-file devops/docker/.env -f devops/docker/docker-compose.yml --profile frontend up --build -d
if ($LASTEXITCODE -ne 0) { throw 'Build/start chưa thành công; xem lỗi và logs, chưa đánh dấu sẵn sàng.' }
```

`config --quiet` tránh in cấu hình đã nội suy credential. `config --services` cho biết các service được chọn; hai service pending không thuộc lệnh trên. Không dùng `--profile '*'`.

Trình tự phụ thuộc do Compose quản lý:

1. PostgreSQL, Redis, MinIO và Mockoon khởi động theo healthcheck.
2. `database-init` kiểm schema cả 6 DB trước ghi; DB fresh nhận base/seed và migration theo service. Sales đi đến migration 026 ở mốc source này.
3. `minio-init` tạo bucket/policy: Sales private; Workshop chỉ public-read prefix ảnh Job Card được cấu hình. Credential Sales còn placeholder thì bước cấp IAM riêng bị bỏ qua, không có nghĩa upload đã sẵn sàng.
4. Identity, AI, các backend và Gateway khởi động theo dependencies. Gateway healthy không đồng nghĩa mọi route phía sau đã sẵn sàng.
5. Customer và Staff được build thành static web, phục vụ bằng Nginx.

Compose có image build dùng `-DskipTests`; build thành công không thay kết quả test. Lần đầu có thể cần tải nhiều dependency; nếu registry/dependency không truy cập được, ghi rõ bước build bị chặn.

### 4.2. Kiểm sau khởi chạy

```powershell
docker compose --env-file devops/docker/.env -f devops/docker/docker-compose.yml --profile frontend ps -a
docker compose --env-file devops/docker/.env -f devops/docker/docker-compose.yml logs --tail 120 database-init minio-init
docker compose --env-file devops/docker/.env -f devops/docker/docker-compose.yml logs --tail 120 identity-service sales-service workshop-service parts-service ai-service api-gateway
```

Hai service init phải **Exited (0)**; chúng là tác vụ chạy xong rồi thoát. Các service lâu dài cần chạy ổn định, có healthcheck thì phải healthy. `Restarting`, `unhealthy` hoặc init exit khác 0 là chưa đạt.

```powershell
curl.exe -fsS http://localhost:8080/health
curl.exe -fsS http://localhost:8081/api/v1/auth/health
curl.exe -fsS http://localhost:8081/.well-known/jwks.json
curl.exe -fsS http://localhost:8082/health
curl.exe -fsS http://localhost:8085/api/v1/parts/health
curl.exe -fsS http://localhost:8000/
curl.exe -fsS http://localhost:9000/minio/health/live
curl.exe -fsS http://localhost:3001/api/v1/oem/recalls
```

Kiểm từng exit code/response, riêng Sales phải xác nhận DB `UP`. Workshop `/` trả 401 chỉ chứng minh có HTTP/auth, cần gọi endpoint nghiệp vụ bằng phiên có quyền để xác nhận thêm.

Có sẵn script kiểm tra hạ tầng/health/frontend, chạy khi thực sự diễn tập:

```powershell
powershell -NoProfile -File devops/scripts/smoke-test.ps1 -IncludeFrontend -SkipAuthProbe
```

Script có một số giả định mặc định về user/container/bucket. Nếu đã đổi cấu hình thì đối chiếu trước. Bỏ `-SkipAuthProbe` sẽ thực hiện đăng nhập/đăng xuất và thay đổi phiên auth; chỉ dùng với tài khoản kiểm thử. Kết quả health không nghiệm thu các luồng kinh doanh bên dưới.

### 4.3. Giới hạn URL của frontend Docker local

`frontend/Dockerfile` local không khai báo build args `VITE_*`; cấu hình mặc định trong `frontend/packages/config/src/env.ts` trỏ API đến `localhost` và các cổng host tương ứng. `.env` của Compose không tự cập nhật URL đã được build vào JS. `frontend/.env.example` cũng không tự được Dockerfile local đưa vào build.

Vì vậy dùng browser trên **cùng máy chạy Docker** cho đường local này. Nếu diễn trình từ máy khác/điện thoại, cần chuẩn bị build URL LAN/HTTPS, proxy, CORS và WS tương ứng trước. Repo có `frontend.server.Dockerfile` hỗ trợ build args và xử lý đọc env lúc build, nhưng các override server hiện gắn domain/deployment riêng; không chạy nguyên gói server trên máy local để đổi URL.

Customer Nginx có proxy `/api/workshop` và `/api/public`; Staff Nginx hiện chủ yếu phục vụ SPA. Cần xác nhận auth thực tế của proxy Customer trước khi dùng các luồng có quyền; Nginx local không tự gắn Basic credential như dev proxy. Không xem nội dung fallback demo là dữ liệu API.

## 5. Đường riêng cho volume Docker existing

Mục này là trình tự cần chuẩn bị, **không phải yêu cầu chạy migration ngay**.

1. Xác định container, project, volume và version schema của cả 6 DB. Windows `localhost:5432` và PostgreSQL trong container là hai môi trường khác nhau.
2. Chốt thời điểm dừng các ứng dụng ghi theo kế hoạch vận hành. Backup các DB sẽ bị tác động, giữ dump/checksum ngoài repo và kiểm restore trên bản sao PostgreSQL 17.
3. Nếu chạy bootstrap toàn hệ thống, cần xem migration của từng service vì bootstrap có thể ghi trên cả 6 DB. Global preflight chỉ kiểm một số bảng/cột, không thay full schema validation và không tự tạo backup.
4. Sales legacy v1 đi theo quy trình upgrade v1→v2; v2 chạy migration phù hợp theo thứ tự. Không chạy lại `03_sales.sql`, không bỏ guard của migration 002 hoặc dùng `ddl-auto=update`.
5. Contact Lead existing chỉ backfill theo manifest UUID/fingerprint đã xác minh và duyệt; diễn tập rollback trước commit. Không chạy tự động để đạt số lượng seed.
6. Sau nâng cấp, đối chiếu count/checksum, đúng source ứng dụng và `ddl-auto=validate`; mới bắt đầu smoke và diễn tập.

Helper Docker-native chỉ dành cho **Sales**, không phải công cụ backup/nâng cấp toàn dự án:

```powershell
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' check
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' backup
# Chỉ chạy sau backup/restore, xác định schema và duyệt kế hoạch migration:
python 'Data Mekong-Auto/postgresql/upgrades/sales_docker_db.py' migrate
```

Helper dùng socket trong container mặc định `mekong-postgres-17`; hỗ trợ chọn `--container` và `--user`, không tự start/stop hoặc xóa volume. Mỗi file migration có transaction riêng; lỗi file sau không tự rollback các file trước đã commit. Migration 019 có chính sách pause promotion legacy nên phải đọc tác động dữ liệu khi duyệt.

Hướng dẫn đầy đủ về Docker-only, backup, manifest và rollback/commit: [bàn giao Lead contact](<Data Mekong-Auto/postgresql/upgrades/LEAD_CONTACT_DELIVERY.md>), [upgrade legacy](<Data Mekong-Auto/postgresql/upgrades/README.md>).

## 6. Chuẩn bị dữ liệu và tài khoản cho buổi báo cáo

Chuẩn bị một bộ fixture riêng cho buổi diễn tập, ghi các ID vào manifest ngoài repo. Dùng ký hiệu `DEMO-20261215` trong trường ghi chú/tên phù hợp để nhận diện, không coi ký hiệu này là quyền cleanup mọi dòng cùng tên.

| Vai trò/dữ liệu | Cần có trước khi diễn tập |
|---|---|
| Sales Staff A/B | Hai tài khoản active khác nhau, JWT thật, Lead thuộc đúng owner; seed Identity có username `sales.staff01` và `sales.staff02` |
| Sales Manager / GM | Tài khoản đúng role để phân công, duyệt và xem analytics; seed có `sales.manager` |
| Finance Cashier | Tài khoản `FINANCE_CASHIER`, seed có `finance.cashier`; không dùng Manager để xác nhận tiền |
| Customer | Tài khoản liên kết đúng Customer ID/xe/hợp đồng dùng demo; không mặc định mọi Customer seed đã liên kết JWT đúng |
| Workshop | Cố vấn, quản đốc, KTV, QC có quyền và UUID phù hợp dữ liệu của môi trường; Basic dev và Identity JWT là hai cơ chế cần đối chiếu |
| Parts | Mã phụ tùng còn hàng, gần hết, thiếu hàng, phụ tùng thay thế; Job Card, đơn mua và đơn khách dùng demo |
| Xe Sales | VIN `TEST_DRIVE`, VIN có thể giữ, VIN `INCOMING`; báo giá đúng Lead/variant, đã duyệt và còn hạn |
| Hồ sơ bàn giao | Hợp đồng/phiếu giữ/cọc/tiền và PDI được xác nhận theo nghiệp vụ, không sửa SQL để vượt điều kiện |

Mật khẩu lấy từ cấu hình/tài khoản kiểm thử của môi trường; không chép credential hoặc JWT vào tài liệu/screenshot. Fresh seed có dữ liệu không có nghĩa tất cả dòng thuộc các tài khoản trên. Mốc fresh Sales trong gói này kỳ vọng 1.000 Lead, 400 Customer và 400 Lead đủ tên/SĐT; 600 Lead không có nguồn contact vẫn NULL. Existing đối chiếu baseline thực tế, không ép về các số đó.

Lead Scoring mặc định hỗ trợ model ID 1–3; catalog Sales có 1–8 và 32 variant. Chuẩn bị một Lead đủ budget thuộc model hỗ trợ, một Lead thiếu dữ liệu, một Lead model 4–8 để giải thích trạng thái. Không thay model ID nhằm ép AI chấm.

Trước request ghi Sales đầu tiên cần baseline 13 bảng Sales và hai bảng Vehicle `vehicle_inventory`, `pdi_inspections`; manifest UUID ngay khi API tạo thành công. Giữ bằng chứng ngoài repo theo quy tắc dự án. Dữ liệu demo ở các phân hệ khác cũng phải ghi ID tương ứng; cleanup chỉ theo manifest và kế hoạch đã duyệt.

## 7. Cách tổ chức buổi báo cáo

Ba người trình bày có thể chia theo luồng; đây là phân vai buổi họp, không phải giao việc tự động cho agent:

| Phần | Người trình bày | Nội dung |
|---|---|---|
| Mở đầu, khoảng 10 phút | Đại diện nhóm | Mốc Git, kiến trúc, Compose, health, phần thật/mẫu/pending |
| Sales và AI, khoảng 30 phút | Người phụ trách Sales | Lead → chăm sóc → Customer → lái thử → báo giá → giữ VIN → cọc → hợp đồng → thanh toán → bàn giao |
| Workshop và Mobile, khoảng 25 phút | Người phụ trách Service/Mobile | Lịch hẹn → tiếp nhận/ảnh/VIN → Job Card → vật tư → phân công → KTV → QC → checkout/bàn giao |
| Parts và tích hợp, khoảng 20 phút | Người phụ trách Parts | Catalog → nhập/tồn → giữ/xuất → backorder → đơn mua → bán quầy/đơn khách |
| Chốt, khoảng 10 phút | Cả nhóm | Trường hợp từ chối, dữ liệu sau reload, lỗi còn mở, phân công và điều kiện nghiệm thu |

Thời lượng là dự kiến; chưa xác lập ngày giờ họp. Mỗi luồng cần trình bày: **vai trò → điều kiện đầu vào → thao tác → request/response → ID và trạng thái lưu → reload đọc lại → một tình huống bị chặn**. Chỉ quay/screenshot dữ liệu thử nghiệm đã che token và thông tin nhạy cảm.

## 8. Kịch bản Sales và AI chi tiết

Các API tương đối trong mục này nằm dưới `/api/v1/sales`. Dùng Staff Portal nơi có tích hợp thật; phần chưa nối UI thì dùng Postman/API với JWT phù hợp và ghi rõ đang chứng minh backend.

### S01 — Đăng nhập, phân quyền và ownership

1. Mở `http://localhost:5174/login`, đăng nhập Staff A bằng Identity thật. Kiểm request `POST /api/v1/auth/internal/login` qua Gateway và response có access token; không dùng phiên `demo.*` để nghiệm thu Sales API.
2. Mở `/staff/sales/leads`, tìm Lead thuộc A; reload phải đọc lại API. Đăng nhập B bằng cửa sổ riêng để tránh ghi đè phiên.
3. Thử đọc/sửa Lead của A bằng B; backend phải chặn theo policy. Không chỉ ẩn nút ở frontend.
4. Manager/GM kiểm đúng phạm vi đọc; Customer không được gọi API nội bộ dành cho Staff. Phiên thiếu/hết hạn cần phản hồi xác thực tương ứng.

### S02 — Tạo Lead, AI và lưu metadata

1. Mở Lead, tạo khách có contact riêng, source, model và budget hợp lệ. Staff tạo trong phạm vi của mình; Manager phải chọn nhân viên active.
2. Kiểm `POST /leads` trả ID/mã Lead, `aiScoringStatus`, `aiModelVersion`, `aiScoredAt`; mở lại bằng `GET /leads/{leadId}` và list.
3. Lead đủ điều kiện cần nhận `SCORED` để hiển thị như kết quả AI. Thiếu budget phải thể hiện `INSUFFICIENT_DATA`; model chưa hỗ trợ là `UNSUPPORTED_INPUT`. Không trình bày điểm vật lý 0/COLD của fallback thành kết quả AI.
4. Giải thích code gọi AI một lần trước transaction ghi/retry cấp mã. Các kịch bản AI unavailable/timeout cần diễn tập riêng trên môi trường cô lập; chưa ngắt AI của nhóm trong buổi họp nếu chưa chuẩn bị.
5. Dữ liệu/đánh giá mô hình dựa trên dataset hiện có; không dùng điểm demo làm bằng chứng độ chính xác cho toàn catalog.

### S03 — Chăm sóc, chuyển trạng thái và phân công Lead

1. Mở Lead chi tiết, thêm hoạt động chăm sóc qua `POST /leads/{leadId}/activities`; tải lại lịch sử bằng GET cùng đường dẫn.
2. Cập nhật contact/ngân sách/trạng thái hợp lệ; không tự PATCH `WON` thay quy trình ký hợp đồng.
3. Manager chọn nhân viên active và gọi `PATCH /leads/{leadId}/assignment`; đối chiếu owner mới và `GET /leads/{leadId}/assignments`.
4. Kiểm quyền owner cũ/mới theo policy sau phân công; Staff không được tự dùng quyền Manager. Không suy phân công Lead tự phân công mọi hồ sơ liên quan.

### S04 — Customer và chuyển đổi tường minh

1. Mở `/staff/sales/customers`, tìm kiếm, phân trang và đọc hồ sơ; dữ liệu phải khớp GET list/detail.
2. Từ Lead, kiểm `GET /leads/{leadId}/customer-matches`, chọn Customer đúng hoặc tạo theo lựa chọn được UI/API hỗ trợ.
3. Gọi `POST /leads/{leadId}/convert-to-customer`; mở lại Lead và Customer, đối chiếu liên kết/ownership và lịch sử chuyển đổi.
4. Lead có tên/SĐT riêng không có nghĩa đã chuyển Customer. Seed/backfill contact không được tạo giả `customer_converted_at/by`.

### S05 — Lịch lái thử và ảnh GPLX

1. Chuẩn bị storage private, credential riêng, HTTPS public origin và phiên có quyền; bật storage chỉ sau khi đủ cấu hình. Lệnh Compose local mặc định vẫn tắt tính năng storage ảnh.
2. Mở `/staff/sales/test-drives`, chọn Lead theo tên/SĐT/mã Lead, xe `TEST_DRIVE`, giờ hẹn hợp lệ; upload JPEG/PNG tối đa 5 MiB qua `POST /test-drives/license-images` với multipart `leadId` và `file`.
3. Dùng tham chiếu ảnh trả về để tạo `POST /test-drives`; đọc lại detail/list, kiểm thời gian, VIN, nhân viên và trạng thái.
4. Xem ảnh bằng `GET /test-drives/{id}/license-image` có Bearer token. Staff owner lịch, Manager/GM đọc đúng ảnh hiện gắn với lịch; người không có quyền bị chặn. Anonymous MinIO không được đọc ảnh Sales.
5. Manager đổi nhân viên bằng `PATCH /test-drives/{id}/assignment`, body `salesStaffId`; chỉ lịch `SCHEDULED` chưa bắt đầu và nhân viên Sales active. Thử trùng lịch/no-op và quyền Staff; xác nhận owner Lead không đổi.
6. Kiểm response `modelId`, `modelName`, `variantId`, `variantName`; có thể NULL khi dữ liệu Vehicle không khả dụng, không dựng tên xe giả.
7. Thực hiện đổi trạng thái/phản hồi qua `PATCH /test-drives/{id}/status` và `/feedback` theo policy, rồi đọc lại.

Nếu chưa có HTTPS/MinIO đúng cấu hình, ghi luồng upload **BLOCKED**, trình bày contract/điều kiện và không tuyên bố đã sửa xong lỗi upload trên deployment. FE hiện có thể chưa có control cho toàn bộ API P26; khi đó chứng minh bằng API và phân biệt rõ.

### S06 — Báo giá, khuyến mãi và duyệt

1. Mở `/staff/sales/quotes/new`, chọn Lead và variant lấy từ `/vehicle-catalog/models` và `/vehicle-catalog/models/{modelId}/variants`.
2. Tạo draft `POST /quotations`, kiểm giá/phí/discount/tổng do backend trả; không lấy phép tính minh họa Mobile làm chuẩn nghiệp vụ.
3. Nếu dùng promotion: đọc/tạo/cập nhật/activate/pause theo quyền; áp dụng qua `POST /quotations/{id}/apply-promotion`, gỡ qua `/remove-promotion`. Kiểm hiệu lực, điều kiện và snapshot; không stack ngoài policy.
4. Gửi `POST /quotations/{id}/submit`. Theo mức chiết khấu và policy, đối chiếu trạng thái backend; khi cần Manager duyệt, dùng `/approve` hoặc `/reject` với phiên Manager.
5. Trang `/staff/sales/approvals` hiện dùng mock; không dùng thao tác trên trang đó để chứng minh API approve/reject đã ghi DB. Sau thao tác API, GET báo giá và reload trang danh sách `/staff/sales/quotes` để đối chiếu phần đã nối.
6. Thử Staff tự duyệt, báo giá hết hạn hoặc dữ liệu không hợp lệ; ghi response thực tế.

### S07 — Giữ VIN, xung đột và xác nhận cọc

1. Chuẩn bị Lead/báo giá `APPROVED` còn hạn, đúng variant của VIN. Gọi `POST /vin-reservations` với `leadId`, `quotationId`, `vin`, `holdType` (`STOCK_HOLD` hoặc `PRE_ORDER_INCOMING` phù hợp xe).
2. Đọc phiếu: `PENDING_DEPOSIT`, hạn giữ và đúng nhân viên; lưu `reservationId`. Trang `/staff/sales/vin-holds` hiện dùng mock nên phần ghi thật dùng API.
3. Dùng hai fixture/phiên Staff và báo giá phù hợp để thử cùng VIN; kiểm chỉ một giữ thành công, yêu cầu còn lại bị conflict. Không tuyên bố đã test race nếu chỉ click tuần tự.
4. Manager gia hạn `/vin-reservations/{id}/extend`, Staff/Manager hủy `/cancel` theo quyền và điều kiện; dùng phiếu riêng cho nhánh hủy/hết hạn.
5. Cashier gọi `POST /vin-reservations/{id}/confirm-deposit`, body `depositId` là UUID reference kiểm thử riêng. Phiếu hợp lệ chuyển `LOCKED`.
6. Gửi lại cùng reference kiểm no-op; reference khác/đã dùng hoặc trạng thái không hợp lệ phải bị chặn. Manager/Staff không được xác nhận cọc.

`depositId` ở Sales là reference logic; thao tác này chưa chứng minh có giao dịch thu tiền trong Finance. Không dùng trang Finance mock để kết luận cọc đã được thu thật.

### S08 — Hợp đồng, ký và Lead WON

1. Lead phải có Customer liên kết; phiếu giữ/cọc đáp ứng điều kiện. Tạo `POST /contracts` với `reservationId` và `paymentMethodExpected`.
2. GET hợp đồng, kiểm VIN, Customer, tổng tiền và snapshot items theo báo giá; không tự nhập tổng tiền khác để ghi đè snapshot.
3. Ký bằng `POST /contracts/{id}/sign` với body rỗng hoặc `{}`; backend ghi thời điểm ký theo policy và chuyển Lead sang `WON`.
4. Đọc lại Lead/hợp đồng; thử replay ký, hồ sơ thiếu cọc hoặc không có quyền theo case đã chuẩn bị. Không sửa trực tiếp DB để đặt `signed_at` hay WON.

### S09 — Thanh toán, đăng ký và hồ sơ vay

1. Cashier gọi `POST /contracts/{id}/confirm-payment`, body `confirmedPaidAmount` là **tổng tiền đã thu tuyệt đối, gồm cọc**. Số tiền dương, tối đa 2 chữ số thập phân có nghĩa, không vượt tổng và không giảm.
2. Chưa đủ tiền kiểm `DEPOSITED`; đủ tiền kiểm `FULLY_PAID`. Gửi lại cùng số tiền hợp lệ phải no-op; thử giảm tiền/vượt tổng và quyền Manager/Staff bị chặn.
3. Với hồ sơ thu chi hộ: dùng GET/POST/PATCH `/contracts/{id}/registration-expense` và PATCH `/contracts/{id}/registration-expense/status`; đối chiếu dự tính, thu, thực chi, chênh lệch theo policy.
4. Với trả góp: dùng GET/POST/PATCH `/contracts/{id}/bank-loan-dossier` và PATCH `/contracts/{id}/bank-loan-dossier/status`; kiểm tiến trình hợp lệ, không tự suy đã giải ngân.

Sales không thay Finance ledger/idempotency giao dịch và không tự tạo `DISBURSED` từ xác nhận snapshot. Chỉ demo nghiệp vụ tiền với fixture và tài khoản Cashier được chuẩn bị.

### S10 — Bàn giao, Customer Progress và báo cáo

1. Chuẩn bị hợp đồng `FULLY_PAID`, đủ tiền và Vehicle PDI `PASSED` thực tế. Nút PDI trên trang kho xe mock không đáp ứng điều kiện này.
2. Tạo `POST /contracts/{id}/vehicle-handover`, cập nhật `PATCH /vehicle-handovers/{id}` theo checklist và hoàn tất `POST /vehicle-handovers/{id}/complete`.
3. GET lại: handover `COMPLETED`, reservation `CONVERTED_CONTRACT`; thử hồ sơ thiếu tiền/PDI bị chặn và replay theo policy.
4. Customer đúng liên kết đọc `/me/contracts` và `/me/contracts/{contractId}/progress`; Customer khác không đọc được hồ sơ. Nếu chưa có UI tương ứng thì trình bày API.
5. Manager/GM mở `/staff/sales/reports` và đối chiếu `/analytics/staff-conversion`, `/analytics/lead-classification` theo cùng khoảng lọc. Không dùng số liệu demo hoặc dữ liệu AI chưa `SCORED` để kết luận chất lượng inference.

## 9. Kịch bản Workshop, Customer và Mobile

Các API Workshop chủ yếu dưới `/api/v1/services`; các body/trạng thái phải theo DTO/controller hiện hành. Staff Service đang có trang mẫu, nên chọn API hoặc Mobile đã nối thực tế cho từng bước. Mở giao diện và gọi API cạnh nhau, dùng cùng VIN/Job Card ID.

| Mã | Điều kiện và thao tác trình diễn | Kết quả cần đối chiếu |
|---|---|---|
| W01 Lịch hẹn | Customer đúng xe đặt tại `/customer/service-bookings`; API `/appointments`; đọc `/appointments/mine`, thử đổi/hủy theo policy | Lịch tồn tại khi reload, đúng VIN/khách; confirm/arrived/no-show theo vai trò, không dùng lịch lái thử Customer mô phỏng làm bằng chứng |
| W02 Tiếp nhận | Cố vấn tra VIN/triệu hồi, dùng `/receptions/check-in` hoặc `/receptions/walk-ins`; thêm triệu chứng, ODO, ảnh | ID tiếp nhận, dữ liệu ảnh mở lại được; ODO không hợp lệ bị chặn; dữ liệu Customer/xe đúng môi trường |
| W03 Chẩn đoán và báo giá | Cập nhật items/diagnosis/approval tiếp nhận; tạo Job Card từ tiếp nhận hoặc lịch hẹn; tạo/gửi báo giá qua `/job-cards/{id}/quotations` và `/quotations/{id}/send` | Đọc lại phiếu/báo giá, tổng tiền và lịch sử; Customer đúng hồ sơ approve/reject qua API tương ứng |
| W04 Vật tư | Dùng cùng Job Card ID liên kết Parts; kiểm preview, giữ, thiếu hàng, cấp vật tư | Trạng thái vật tư/giá/số lượng khớp API Parts; không coi một chip UI là giao dịch kho |
| W05 Phân công | Chọn bay/KTV qua `/service-bays`, `/technicians`; giao task qua `/job-cards/{id}/tasks/{taskId}/assignment` | Đúng task/KTV/bay, tải lại vẫn giữ; tình huống tài nguyên không khả dụng bị chặn theo policy |
| W06 KTV | Mobile đúng UUID đọc `/job-cards/technician-tasks`; cập nhật task qua `/job-cards/{id}/tasks/{taskId}/status` | Thay đổi đọc lại qua REST; chỉ kết luận realtime khi có sự kiện thật trên `/topic/service-progress` |
| W07 QC | Tạo/đọc `/job-cards/{id}/qc-inspections`; chuẩn bị case đạt và không đạt theo policy | Kết quả QC được lưu, lỗi còn tồn tại không được bỏ qua chỉ bằng thao tác trên trang QC mock |
| W08 Checkout/bàn giao | Dùng `/job-cards/{id}/checkout`, `/handover` theo điều kiện service | GET lại trạng thái/hóa đơn hoặc reference được trả; không suy ledger Finance đã ghi nếu chưa có bằng chứng |
| W09 Tra cứu/bảo hành | Customer `/customer/vin-lookup`, `/customer/garage`, `/customer/repair-tracking`, `/customer/warranty`; triệu hồi công khai `/public/recalls/check/{vin}` | Tách public recall khỏi hồ sơ riêng; đối chiếu `source: api/demo`, request và quyền, không lấy fallback làm PASS |
| W10 Luồng phụ | Lịch sử trạng thái, đổi lịch, hủy reception/Job Card, chiến dịch triệu hồi/mời khách theo API có sẵn | Lý do/trạng thái/ID đọc lại được; ghi riêng phần chưa diễn tập hoặc chưa có màn hình |

Customer catalog xe và `createTestDrive()` hiện trả dữ liệu mô phỏng. Trang đánh giá cũng còn dữ liệu mẫu trong service account. Phải ghi rõ khi đi qua các màn này; không kỳ vọng lịch tạo tại Customer test-drive tự xuất hiện trong DB Sales.

### Mobile trên thiết bị

Backend vẫn chạy Docker; native app dùng Expo theo [Mobile README](mobile-app/README.md). Đây là bước riêng, không nằm trong lệnh Compose local:

```powershell
Set-Location -LiteralPath 'mobile-app'
npm ci
npx expo start
```

Chuẩn bị Node/dependency theo package của Mobile và dùng phiên PowerShell riêng. Cấu hình `.env.local` theo `.env.example`; Android emulator thường truy cập host qua `10.0.2.2`, điện thoại thật dùng IP LAN/HTTPS của máy chủ. `localhost` trên điện thoại là chính điện thoại.

- Cố vấn: bật kết nối intake thật theo README, đăng nhập đúng Workshop, tra VIN, ODO, chụp/gửi ảnh, mở lại phiếu và ảnh. VIN seed Workshop `RL4BZ3CDX00000001` chỉ dùng nếu đã xác nhận tồn tại ở môi trường đó.
- KTV: bật API công việc thật, đặt UUID tương ứng, chuyển trạng thái và reload. Tắt mock socket khi thử sự kiện thật; kéo refresh qua REST không phải bằng chứng WebSocket.
- Sales: dùng JWT Sales, URL Sales HTTPS, đúng Lead/variant/VIN và storage GPLX. Các phép tính phí/chiết khấu trong demo Mobile không thay policy backend.
- Màn nào còn `EXPO_PUBLIC_USE_MOCK_API`/socket demo thì báo rõ mức mô phỏng, không đánh dấu E2E.

Repo có [Dockerfile Mobile web](devops/docker/mobile-web.server.Dockerfile) và cấu hình server, nhưng Compose local chưa khai báo service này; cần chuẩn bị cấu hình local riêng nếu muốn trình diễn web export. Bản web export không thay nghiệm thu camera/quét VIN trên thiết bị. `frontend/apps/mobile-app` là workspace khác, không mặc định dùng thay ứng dụng gốc `mobile-app/`.

## 10. Kịch bản Parts chi tiết

API dưới `/api/v1/parts`. Staff routes `/staff/parts/...` có các trang tương ứng. Dùng mã phụ tùng/Job Card/đơn hàng fixture nhất quán; đối chiếu tồn trước và sau mỗi bước.

| Mã | Màn hình và thao tác | API chính/kết quả cần kiểm |
|---|---|---|
| P01 Catalog | `/staff/parts/catalog`: tìm mã/tên/model, phân trang, đọc chi tiết, tạo/sửa/đổi active theo quyền | GET/POST `/`, GET/PUT `/{id}`, PATCH `/{id}/status`; reload dữ liệu, không tạo trùng mã |
| P02 Tồn và gợi ý đặt hàng | `/inventory`, `/reorder-suggestions`: kiểm thực tồn, giữ, khả dụng, mức thấp | GET `/inventory`, `/inventory/low-stock`, `/inventory/reorder-suggestions`; phân biệt gợi ý tính theo rule với dự báo ML |
| P03 Nhập kho | `/inbound`: xem preview, nhập số lượng hợp lệ với chứng từ fixture | POST `/{id}/stock-in/preview`, `/{id}/stock-in`; tồn tăng đúng; kiểm trường hợp chứng từ lặp theo contract |
| P04 Giữ/xuất theo Job Card | `/outbound`, `/requisitions`: preview → reserve → issue; nhánh release dùng fixture riêng | `/job-cards/{id}/preview`, `/reserve`, `/issue`, `/release`; kiểm thay đổi reserved/on-hand/available và không xuất quá tồn |
| P05 Backorder | `/backorders`: tạo thiếu hàng, xem, nhận/hủy theo trạng thái | `/job-cards/{id}/backorders`, `/backorders/{poId}`, `/receive`, `/cancel`; kiểm liên kết Job Card và số lượng tồn/giữ sau xử lý |
| P06 Đơn mua | `/purchase-orders`: lập PO, xem chi tiết, nhận hàng theo policy | POST/GET `/purchase-orders`, GET `/{poId}`, POST `/{poId}/receive`; kiểm số đã nhận/còn thiếu và chứng từ |
| P07 Thay thế | `/substitutes`: tra tương thích, tạo/cập nhật/xóa liên kết fixture | `/{partId}/substitutes`, `/code/{partNumber}/substitutes`; kiểm liên kết và điều kiện trước khi chọn thay |
| P08 Bán quầy | `/counter-sales`: preview, tạo, mở lại phiếu | POST `/counter-sales/preview`, POST/GET `/counter-sales`; tổng tiền và tồn đúng; chưa suy Finance đã thu tiền |
| P09 Đơn khách | Customer `/customer/parts`, `/customer/part-appointments`; Staff `/staff/parts/appointments` nhận/xác nhận/hoàn tất | `/customer-orders`, `/mine`, `/{orderId}/confirm`, `/complete`, `/cancel`, `/staff-cancel`; thử quyền owner và trạng thái theo policy |

Với thao tác reserve/issue/receive, cần so sánh các cột tồn thực tế, không cộng lại từ text UI. Mỗi API có body/validation riêng trong controller/DTO; không suy từ ví dụ Sales rằng Parts cũng dùng phân trang 1-based. Chuẩn bị request collection theo source trước buổi diễn tập.

Nguồn: [Parts README](backend/parts-service/README.md), [Parts frontend handover](SPARE_PARTS_FRONTEND_HANDOVER.md), [Parts API client](frontend/apps/staff-portal/src/features/parts/services/parts-api.ts).

## 11. Sự cố thường gặp và cách xác định

| Hiện tượng | Kiểm tra và hướng xử lý |
|---|---|
| Bind 5432/808x/517x thất bại | Kiểm PID và container đang chiếm cổng; thống nhất port mapping, không dừng/xóa DB khác để ép chạy |
| `database-init` exit khác 0 | Xem log preflight/migration; legacy/unknown phải đi đường nâng cấp, không xóa volume hoặc bỏ guard |
| Sales lỗi validate/startup Vehicle JDBC | Kiểm schema Sales và catalog Vehicle trong đúng container, migration phù hợp; không chuyển `ddl-auto=update` |
| MinIO unhealthy/init lỗi | Kiểm image/health log, bucket khác nhau, credential/policy; không chuyển Sales sang public-read |
| 401/403 khi gọi Sales | Kiểm token thật, issuer/JWKS/audience/roles, owner và user active; không bật dev-auth để thay nghiệm thu JWT |
| 503 ảnh GPLX | Kiểm cả test-drive gate và storage gate, HTTPS public origin, IAM; không chỉ tăng timeout/upload size |
| Staff approve/VIN/PDI/Finance thay đổi nhưng API không đổi | Các trang này đang dùng mock; dùng API thật và ghi giới hạn UI |
| Customer/Service hiện dữ liệu dù API lỗi | Kiểm Network và nguồn demo; không kết luận DB hoặc JWT đã hoạt động |
| Browser máy khác gọi localhost | Build frontend còn URL localhost; chuẩn bị build/proxy/CORS phù hợp máy trình chiếu |
| Mobile không tải ảnh/không có realtime | Kiểm URL LAN/HTTPS, chứng chỉ, auth, public URL ảnh Workshop và mock socket; thử REST riêng rồi mới kết luận WS |
| Build dependency/image lỗi | Ghi lại service/bước lỗi và kiểm truy cập registry/repository; không dùng artifact cũ để xác nhận source hiện tại đã build |

Logs có thể chứa dữ liệu môi trường. Lưu bản đã lọc token/credential ngoài repo. Không dán nguyên `.env`, JWT hoặc dump vào báo cáo nhóm.

## 12. Ghi bằng chứng, kết thúc và báo cáo còn thiếu

Mẫu cho mỗi luồng, điền sau khi thực sự chạy:

| Luồng | Vai trò | Môi trường/HEAD | Fixture ID | Request + HTTP | Trạng thái đọc lại | Bằng chứng | Kết quả/lỗi còn mở |
|---|---|---|---|---|---|---|---|
| S01…S10 / W01…W10 / P01…P09 | Chưa điền | Chưa điền | Chưa điền | Chưa chạy | Chưa kiểm | Chưa có | NOT RUN |

Dùng `PASS`, `FAIL`, `BLOCKED`, `NOT RUN`; ghi rõ nếu chỉ là demo UI hoặc unit/mock. Chỉ đánh dấu PASS nghiệp vụ khi thao tác đúng quyền, dữ liệu tồn tại sau đọc lại và các điều kiện kiểm của luồng đã đạt.

Checklist trước buổi họp:

- [ ] Chốt nhánh/HEAD, Compose, project/container/volume và máy trình chiếu.
- [ ] Chọn fresh hoặc existing; hoàn tất backup/restore/migration cần thiết trước buổi diễn tập.
- [ ] Init exit 0, service healthy; đăng nhập JWT và ownership được kiểm thực tế.
- [ ] Chuẩn bị tài khoản/fixture, request collection cho phần chưa nối UI và manifest ID ngoài repo.
- [ ] Kiểm ảnh GPLX qua HTTPS/private storage, ảnh Workshop và Mobile thật nếu nằm trong nội dung báo cáo.
- [ ] Mỗi người diễn tập phần mình ít nhất một lượt; đánh dấu đúng phần mock, scaffold, pending hoặc bị chặn.
- [ ] Lưu evidence đã che dữ liệu nhạy cảm; không dùng số test lịch sử để thay kết quả Docker lượt mới.

Khi cần dừng bộ demo đã xác định đúng project:

```powershell
docker compose --env-file devops/docker/.env -f devops/docker/docker-compose.yml --profile frontend stop
```

Lệnh `stop` giữ container/volume. Không dùng `down -v`, `volume prune`, `system prune` hoặc seed lại DB để chuẩn bị lượt kế tiếp. Cleanup fixture là công việc riêng theo manifest, SQL/transaction/guard và phê duyệt phù hợp; không tự xóa toàn bộ dữ liệu thử theo tiền tố.

Các điểm cần chốt trước khi có thể tuyên bố demo tích hợp toàn bộ: Vehicle/Finance runnable, UI Staff Service và các màn Sales còn mock, Admin, đường Mobile local/thiết bị, proxy/auth Customer, JWT/ownership, HTTPS/MinIO và dữ liệu đúng schema. Tài liệu này cung cấp đường chạy hiện có và kịch bản kiểm chứng; chưa xác nhận các điểm đó đã được giải quyết.
