# Kết nối Finance → Sales P14

Nhánh bàn giao: `feature/finance-temporary-tax-rules`. Phạm vi: phiếu thu cọc, các lần thu tiếp theo và đồng bộ tổng đã thu sang Sales bằng API P14 hiện có. Code Workshop/Parts/Identity/Sales không đổi.

## Cấu hình và schema

- Apply các schema/migration Finance hiện hành đến `028`, sau đó `029_finance_sales_receipts.sql` vào **đúng DB mekong_finance**. Migration mới chỉ mở reference type SALES_RESERVATION và tạo bảng liên kết/ack phiếu thu trong Finance; không backfill tiền hoặc ghi DB Sales.
- `FINANCE_SALES_ENABLED=true` bật các API mới (mặc định false).
- `SALES_SERVICE_URL=http://localhost:8082` khi chạy Finance trên host; trong mạng Docker trỏ `http://sales-service:8082` theo tên service thực tế.
- JWT Finance và Sales phải cùng tin Identity, với audience tương ứng; token cần role FINANCE_CASHIER. Forward chính Bearer đã xác thực, không lưu token trong DB, không dùng Admin/dev-auth thay thế.
- Sales phải bật finance-confirmations theo cấu hình của bên Sales. Finance không tự bật hoặc bỏ qua gate đó.
- HTTP có timeout hữu hạn, base URL cấu hình cố định và tắt redirect. Mọi HTTP Sales chạy ngoài transaction Finance.

Không chạy migration lên volume existing mà chưa backup/restore và chốt kế hoạch. Không dùng lại base seed trên DB có dữ liệu. Giữ nguyên các CHECK/quyền P14 phía Sales.

## API phiếu thu

Tất cả đường dưới `/api/v1/finance/sales` chỉ FINANCE_CASHIER được gọi; role Staff/Manager/GM/Admin/Customer không có quyền ghi tiền.

### 1. Thu cọc

```http
POST /api/v1/finance/sales/vin-reservations/{reservationId}/deposits
Authorization: Bearer <cashier-jwt>
Idempotency-Key: <stable-receipt-key>
Content-Type: application/json

{"amount":200000000,"currency":"VND","paymentMethod":"BANK_TRANSFER"}
```

Finance GET reservation để kiểm nguồn, trạng thái PENDING_DEPOSIT và hạn. Lưu transaction CONFIRMED, purpose CAR_DEPOSIT, reference SALES_RESERVATION, cùng liên kết PENDING trong một transaction Finance. Sau commit, gọi Sales:

`POST /api/v1/sales/vin-reservations/{id}/confirm-deposit` với `depositId` là UUID transaction Finance thật. Kiểm Sales trả LOCKED và đúng reference. Một reservation chỉ có một phiếu cọc trong bản này; gửi một key khác để thu cọc thứ hai bị chặn. Không tự suy mức cọc tối thiểu hoặc gắn số tiền không có chứng từ.

### 2. Thu tiếp cho hợp đồng

```http
POST /api/v1/finance/sales/contracts/{contractId}/payments
Authorization: Bearer <cashier-jwt>
Idempotency-Key: <stable-installment-key>
Content-Type: application/json

{"amount":300000000,"currency":"VND","paymentMethod":"BANK_TRANSFER"}
```

`amount` Finance nhận là **khoản thu mới**, không phải tổng. Backend tự tính:

`tổng gửi Sales = cọc CONFIRMED của reservation + mọi phiếu thu CONFIRMED cho contract`

Ví dụ cọc 200 triệu, thu thêm 300 triệu → gửi `confirmedPaidAmount=500000000` sang `POST /api/v1/sales/contracts/{id}/confirm-payment`. Không cộng cọc hai lần, không lấy số tổng từ client. Tổng không vượt `contract.totalPrice`; giá này đã tách registrationFeeEstimated theo policy Sales hiện tại.

Khóa advisory chung theo reservation bảo vệ các lần thu đồng thời; khóa key dùng chung namespace với payment invoice hiện có, nên một key không thể dùng cho cả hai luồng. Cashier lấy từ JWT, không nhận actor/cashier/source/paid từ body. Body có field lạ bị từ chối. Phương thức CASH/BANK_TRANSFER/POS/CREDIT theo enum Finance; hỗ trợ vay không tự đánh dấu đã thu hoặc đã giải ngân.

Finance yêu cầu depositId phía Sales trỏ đúng transaction cọc Finance của reservation. Nếu Sales đã có tiền hoặc reference từ hệ thống cũ mà Finance chưa có chứng từ tương ứng, trả lỗi đối soát; không tự nhập tiền legacy hoặc tính phần chênh lệch thành một giao dịch mới.

### 3. Chỉ đồng bộ số dư sau khi tạo hợp đồng

`POST /api/v1/finance/sales/contracts/{contractId}/sync-balance`

Không ghi khoản thu mới. Dùng khi đã có cọc trước khi tạo contract, kể cả cọc đủ toàn bộ giá xe. Finance tính tổng từ ledger rồi gửi tuyệt đối sang Sales. Response có `financeConfirmedPaidAmount`, `salesConfirmedPaidAmount`, `syncStatus`. Nếu có khoản thu khác đồng thời chưa đồng bộ, trạng thái có thể PENDING; gọi lại cùng endpoint sau khi đối soát.

### 4. Tra/retry phiếu thu

- `GET /api/v1/finance/sales/receipts/{transactionId}`: đọc transaction và trạng thái xác nhận Sales.
- `POST /api/v1/finance/sales/receipts/{transactionId}/sync`: gửi lại trạng thái từ **ledger hiện tại**, không tạo receipt/payment mới.

Phiếu thu trả về gồm transactionId, kind, reservationId, contractId nếu có, số tiền, cashierId, syncStatus, lastErrorCode, syncedPaidAmount và timestamp. Đây là chứng từ thu trong Finance, không phải hóa đơn VAT.

## Kết quả và lỗi

| Kết quả | HTTP / trạng thái |
|---|---|
| Tạo phiếu và Sales đã xác nhận | 201, syncStatus APPLIED |
| Replay key cũ, cùng nội dung, đã áp dụng | 200, cùng transactionId, không thu lại |
| Finance đã commit nhưng Sales lỗi/timeout/gate tắt/sai trạng thái | 202, syncStatus PENDING và lastErrorCode; tiền vẫn được ghi nhận, chưa xác nhận thành công ở Sales |
| Lỗi khi đọc nguồn trước khi ghi receipt | 4xx/5xx tương ứng; chưa có giao dịch mới |
| Key cũ khác nguồn/số tiền/phương thức hoặc dùng ở invoice payment | 409 IDEMPOTENCY_CONFLICT |
| Tổng thu vượt giá hợp đồng | 409 OVERPAYMENT_NOT_ALLOWED |
| Sales có tiền không khớp ledger Finance | 409 SALES_RECONCILIATION_REQUIRED |
| Reference cọc không khớp | SALES_DEPOSIT_REFERENCE_MISMATCH |
| Chưa bật kết nối | 503 SALES_INTEGRATION_DISABLED |

Không gửi lại với key mới chỉ vì nhận 202 hoặc mất response. GET theo ID/replay **key cũ** rồi dùng sync. Bản này không có worker lưu JWT để tự gọi nền; retry cần phiên Cashier hợp lệ. Record PENDING bền vững để vận hành đối soát, không bị xóa khi Sales tạm ngừng.

Sales chặn giảm tổng tiền. Nếu xác nhận tổng mới tới trước tổng cũ, Finance đọc lại Sales/ledger để kiểm trước khi coi giao dịch cũ đã áp dụng. APPLIED replay không gọi ghi tiền lại; nếu hợp đồng đã bàn giao, balance chỉ được coi đã đồng bộ khi số đã thu và quan hệ nguồn khớp. Không mở quyền hoặc sửa status Sales để ép retry.

## Giới hạn

- Đây là kết nối phiếu thu cọc/thanh toán với P14, chưa thêm nguồn hóa đơn VEHICLE_SALES hoặc lập hóa đơn VAT bán xe.
- API tính thử thuế ở `TEMPORARY_TAX_TEST.md` vẫn riêng; không dùng preview làm bằng chứng tiền đã thu.
- Cọc được nhận trước khi contract tồn tại; khi cọc lớn hơn giá contract sau này, dừng đối soát, không tự hoàn tiền hoặc ghi số âm.
- Chưa có void/refund/correction của ledger. Giao dịch CONFIRMED nhưng Sales từ chối do hủy/hết hạn phải được đối soát, không xóa chứng từ để giả chưa thu.
- Không có transaction phân tán giữa hai DB: thay đổi Sales sau bước đọc có thể làm ack thất bại; nhận diện bằng PENDING/error, không báo thành công giả.
- Không thay stub FinanceClient phía Sales: kết nối dùng trực tiếp hai API P14 có auth, không tạo callback public.

## Bằng chứng bản gửi test

Ngày 16/12/2026, JDK 21.0.10 và PostgreSQL 17 fixture riêng: `mvn -B -o -pl finance-service -am package` đạt **52/52 test**, 0 failure/error/skip, kết thúc `2026-12-16T03:34:19+07:00`. Gồm 39 test baseline và 13 test mới: adapter HTTP, quyền Cashier, receipt/replay, timeout sau commit, cọc trong tổng tiền, cọc đủ giá xe, đối soát tiền legacy và race chống thu vượt. Không cộng các lượt targeted vào số này.

Migration 029 chạy lần đầu/replay trên DB fixture trước suite và replay sau suite đều thành công. HTTP Sales được kiểm qua MockRestServiceServer/mock gateway đúng contract P14; chưa nghiệm thu live với JAR Sales/JWT Identity thật. Không áp schema/ghi tiền lên DB/volume demo/gốc; fixture đã được dọn theo ID/label.

JAR local SHA-256 `5DB7008D63973BC752CD131D891A4CF2819E6D520A7AD31F5E1FBB085DF98EF2`. Log ngoài repo: `%TEMP%/mekong-finance-sales-20261216/mvn-full-pg17.log`. JAR, log, credential và token không nằm trong commit.

## Kiểm CI bootstrap đầy đủ sau khi nhập develop

Bootstrap chạy lại **toàn bộ** migration Finance theo thứ tự `006 → 028 → 029`. Migration 006 được bổ sung guard replay để giữ CHECK mở rộng do 029 cài đặt, thay vì hạ về ba reference type cũ. Trạng thái schema/CHECK không đúng vẫn dừng; không bỏ guard 029, không đổi hoặc dựng giao dịch tiền.

Test tái lập: [test_finance_bootstrap_replay.py](../../Data%20Mekong-Auto/postgresql/upgrades/test_finance_bootstrap_replay.py). Từ root repo, có Docker Linux và Python 3.12 trở lên:

```powershell
python 'Data Mekong-Auto/postgresql/upgrades/test_finance_bootstrap_replay.py' --base-ref origin/develop
```

Ngày 16/12/2026 đã kiểm PASS trên PostgreSQL 17 fixture riêng, `--network none`, không publish port hoặc mount volume hiện có:

- Fresh cả 6 DB rồi chạy lại bootstrap, tất cả DB được nhận diện EXISTING.
- Khởi tạo bằng develop `4e83ddb`, nâng cấp với source Finance rồi replay toàn bộ bootstrap.
- Replay toàn bộ bootstrap khi đã có transaction CAR_DEPOSIT/SALES_RESERVATION và CONTRACT_INSTALLMENT/SALES_CONTRACT cùng liên kết receipt.
- So sánh toàn dòng và xmin của mọi bảng public Finance cùng các định nghĩa cột/constraint/index/trigger trước/sau replay: bất biến.
- CHECK reference_type lạ có `OR TRUE` bị từ chối, không sửa schema hoặc dữ liệu để ép qua.
- Bộ test migration 028 hiện có vẫn PASS 7/7. Không sửa Java nên không chạy lại Maven chỉ cho bản sửa SQL này; kết quả Java trước đó vẫn là bằng chứng của lượt được ghi riêng.

Evidence ngoài repo: `%TEMP%/mekong-finance-ci-fix-20261216/`. Kết quả local không thay kết quả job GitHub Actions sau push.
