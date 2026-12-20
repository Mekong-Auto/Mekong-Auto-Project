# Kiểm thử luật thuế tạm thời trong Finance

Nguồn giả định: [DU_LIEU_THUE_PHI_VAY_MUA_O_TO.md](../../DU_LIEU_THUE_PHI_VAY_MUA_O_TO.md), theo lệnh người dùng dùng tạm để test. Các mức dưới đây **chưa xác minh pháp lý**, không phải quy tắc thuế cho mọi xe/địa phương. Phiên bản `TEMP-VEHICLE-20261216`.

## Bật tính thử

Mặc định `finance.temporary-tax.enabled=false`. Chạy Finance với profile `tax-test` để bật hoặc cấu hình ba property `finance.temporary-tax.enabled`, `policy-version`, `vehicle-vat-rate` trên môi trường test. Rate là tỷ lệ `0.10` cho 10%, không phải số `10`. Nếu thay rate/giả định, đổi cả policy-version để ghi nhận bản dùng test.

Ví dụ thêm `SPRING_PROFILES_ACTIVE=tax-test` vào cấu hình Finance test riêng đã có datasource và JWT. Profile này không bỏ auth và không tự chạy migration. Repo chưa có Dockerfile/Compose Finance hoạt động; dùng cấu hình triển khai riêng hoặc JAR đã package với Java 21. Không cần thay đổi dữ liệu nghiệp vụ chỉ để thử phép tính.

## API

`POST /api/v1/finance/tax-preview`, JSON + Bearer JWT. Cho phép `CAR_SALES_STAFF`, `SALES_MANAGER`, `FINANCE_CASHIER`, `GENERAL_MANAGER`. Không token →401, role khác →403; chế độ tắt →503 `TEMPORARY_TAX_DISABLED`.

```json
{
  "vehiclePrice": 1100000000,
  "priceBasis": "INCLUDING_VAT",
  "paymentMethod": "FINANCING",
  "loanInterestAmount": 80000000,
  "secondRegistrationAssessment": 500000000,
  "notaryContractAssessment": 600000000,
  "plateReference": "REFERENCE_105000",
  "includeInspection": true,
  "roadMaintenanceMonths": 12,
  "includeCompulsoryInsurance": true
}
```

Kỳ vọng ở cấu hình 10%: giá trước VAT 1 tỷ, VAT 100 triệu, giá gồm VAT giữ 1,1 tỷ. Lãi 80 triệu trả riêng, không cộng vào VAT hoặc `vehicleAndFeesTotal`. Tổng phí chọn trong ví dụ 13.342.000; xe + phí 1.113.342.000.

`priceBasis` bắt buộc chọn `BEFORE_VAT` hoặc `INCLUDING_VAT`; phương thức là `CASH`, `BANK_TRANSFER`, `FINANCING`, `OTHER`. Lãi vay chỉ dương khi FINANCING. Giá đã gồm VAT tách ngược, không cộng lại; net + VAT luôn khớp gross sau HALF_UP scale 2.

## Phí tham khảo cần chủ động chọn

| Field/option | Giả định tính thử |
|---|---|
| secondRegistrationAssessment | 2% × giá tính lệ phí nhập riêng cho đăng ký lần sau; không mặc định lấy giá mua/giá xe mới |
| notaryContractAssessment | 0,1% × giá trị hợp đồng tham chiếu +300.000 |
| plateReference | NONE (mặc định), REFERENCE_35000, REFERENCE_105000, REFERENCE_14000000; nhãn số tiền, không tự phân loại địa phương/xe |
| includeInspection | 340.000 nếu chọn |
| roadMaintenanceMonths | 130.000 × số tháng 0–36 |
| includeCompulsoryInsurance | 437.000 nếu chọn; không tự cộng VAT vào số phí tham chiếu |

Bỏ assessment/option thì phí tương ứng bằng 0. API không gán nghĩa vụ nộp lệ phí cho người bán, không kết luận VAT chuyển nhượng giữa cá nhân hoặc khấu trừ VAT/chi phí lãi vay doanh nghiệp. Không tự chọn thuế 8% chỉ vì xe sản xuất trong nước.

## Phạm vi khi gửi test

API mô phỏng **không ghi DB, không tạo invoice/payment**. Input client chỉ phục vụ tính thử. Các endpoint hóa đơn vẫn dùng snapshot server có thuế tường minh; không lấy preview để tự xác nhận tiền. Workshop/Parts thiếu thuế vẫn trả lỗi như baseline. Không đổi schema, callback, tồn kho hay Sales contract/P14.

Response có `temporary=true`, `policyVersion`, `sourceDocument`, `notice`, currency VND và từng khoản tiền. QA lưu những trường này cùng request/config. Các khoản phí là giả định tham khảo từ tài liệu người dùng, chưa phải bảng phí pháp lý đã được duyệt.

## Kết quả kiểm tra trước bàn giao ngày 16/12/2026

- JDK 21.0.10, `mvn -B -o -pl finance-service -am package`: **39/39 test PASS**, 0 failure/error/skip; kết thúc `2026-12-16T03:11:51+07:00`.
- Có 14 test mới cho phép tính thuế/phí và phân quyền preview; 25 test baseline vẫn đạt, gồm PostgreSQL IT dùng DB fixture riêng `mekong_finance`, cổng host ngẫu nhiên. Không dùng DB demo/gốc; đã dọn đúng fixture theo container ID/label.
- Adapter HTTP vẫn kiểm bằng mock; chưa nghiệm thu JWT/Workshop/Parts thật hoặc triển khai chung.
- JAR local `target/finance-service-1.0.0-SNAPSHOT.jar`, SHA-256 `1A5AD1D849DB9D2ECBCA3B9F060E7C3172E30049191729AA5B8834AAEC67A24F`. File JAR/log không đưa vào Git.
- Log ngoài repo: `%TEMP%/mekong-finance-temporary-tax-20261216/mvn-finance-full-pg17.log`.

Người nhận có datasource đã nâng đúng schema Finance và JWT config hợp lệ có thể chạy bản JAR bằng Java 21 trong phiên riêng:

```powershell
java -jar backend/finance-service/target/finance-service-1.0.0-SNAPSHOT.jar --spring.profiles.active=tax-test
```

Lệnh này không cung cấp credential mẫu hay tự nâng DB. Dùng Postman/API client có token thuộc role được phép để gửi body ở trên; không cần mở giao diện hoặc thay đổi Workshop/Parts.
