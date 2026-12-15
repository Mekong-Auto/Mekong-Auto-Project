# Finance Service — Tích hợp Workshop & Parts

Kết nối cọc/thanh toán Finance → Sales P14 và cách bật/test nằm tại [SALES_CONNECTION.md](SALES_CONNECTION.md). Đây là luồng phiếu thu riêng, không bổ sung nguồn hóa đơn VAT bán xe.

Nhánh thuế tạm thời bổ sung API mô phỏng xe/vay/phí tại [TEMPORARY_TAX_TEST.md](TEMPORARY_TAX_TEST.md), mặc định tắt. API này không thay chính sách hóa đơn nguồn dưới đây.

Tài liệu mô tả contract API hiện có của `finance-service` và adapter đọc nguồn (`FinanceSourceReader`) trong `com.mekong.finance.client`.

> **Giới hạn hiện tại (đọc kỹ trước khi tích hợp):**
> - Đợt này **chỉ** triển khai phía `finance-service`; **chưa** sửa guard bàn giao (`handover`/`complete`) bên `workshop-service` và **chưa** sửa luồng giữ/xuất kho POS bên `parts-service`.
> - **Workshop và Parts hiện đang thiếu dữ liệu thuế xác nhận:** `ServiceQuotation` chưa trả `taxRate`, `PartCounterSale` chưa trả `subtotal`/`taxRate`/`taxAmount`. Finance **không** tự suy luận hay mặc định VAT, nên `POST /api/v1/finance/invoices` đối với payload nguồn hiện tại sẽ fail-closed (`422 SOURCE_TAX_UNSPECIFIED`).
> - **Quyền đọc upstream:** `FINANCE_CASHIER` hiện chưa có quyền `GET /api/v1/services/job-cards/**` và `GET /api/v1/services/job-cards/*/quotations` bên `workshop-service`. Finance-only không tự nâng quyền bên nguồn; khi caller thiếu quyền, adapter trả `403 UPSTREAM_FORBIDDEN`.
> - **Chưa thông luồng thu tiền từ source thật:** Toàn bộ test adapter sử dụng `MockRestServiceServer` / `HttpServer` local; **không** thay thế kiểm thử E2E liên service thật.

---

## 1. API Finance hiện có

### 1.1. Tạo / Replay hóa đơn theo chứng từ nguồn
- `POST /api/v1/finance/invoices`
- Header tùy chọn: `Idempotency-Key` (tối đa 128 ký tự)
- Quyền: `FINANCE_CASHIER`, `SERVICE_ADVISOR`, `FOREMAN_QC` (cho `SERVICE_REPAIR`), `WAREHOUSE_STAFF` (cho `PARTS_RETAIL`).

**Request mẫu (`SERVICE_REPAIR`):**
```json
{
  "sourceType": "SERVICE_REPAIR",
  "sourceId": "11111111-1111-4111-8111-111111111111",
  "sourceRevisionId": "22222222-2222-4222-8222-222222222222"
}
```

### 1.2. Tra cứu hóa đơn & trạng thái thanh toán
- `GET /api/v1/finance/invoices/by-source?sourceType=SERVICE_REPAIR&sourceId={uuid}`
- `GET /api/v1/finance/invoices/by-source/payment-status?sourceType=SERVICE_REPAIR&sourceId={uuid}`
- `GET /api/v1/finance/invoices/{invoiceId}`
- Quyền: `FINANCE_CASHIER`, `GENERAL_MANAGER`, và role nguồn tương ứng (`SERVICE_ADVISOR`, `FOREMAN_QC` cho `SERVICE_REPAIR`; `WAREHOUSE_STAFF` cho `PARTS_RETAIL`).

### 1.3. Ghi nhận thanh toán
- `POST /api/v1/finance/invoices/{invoiceId}/payments`
- Header tùy chọn: `Idempotency-Key`
- Quyền: chỉ `FINANCE_CASHIER`.
- `paymentPurpose`: `SERVICE_PAYMENT` (Workshop) hoặc `PARTS_PAYMENT` (Parts POS).

---

## 2. Những gì chạy được / chưa chạy được ở hiện tại

| Thành phần | Trạng thái hiện tại | Ghi chú |
|---|---|---|
| Core Finance (`InvoiceController`, `PaymentController`, DB `028`) | Đã có code & unit/integration test | Hoạt động độc lập khi có `FinanceSourceSnapshot` hợp lệ |
| `WorkshopFinanceSourceReader` | Chặn nguồn hiện tại với `422 SOURCE_TAX_UNSPECIFIED` | `ServiceQuotation` hiện chưa có `taxRate`; `FINANCE_CASHIER` chưa có quyền `GET` JobCard/Quotation |
| `PartsFinanceSourceReader` | Chặn nguồn hiện tại với `422 SOURCE_TAX_UNSPECIFIED` | `CounterSaleResponseDTO` hiện chưa có `subtotal`, `taxRate`, `taxAmount` |
| Workshop `handover` / Parts `POS` | **Chưa tích hợp** | Vẫn giữ hành vi cũ tại module nguồn |

---

## 3. Ràng buộc an toàn của Adapter (`com.mekong.finance.client`)
- **Không suy luận thuế:** Không tính `taxAmount / subtotal` và không mặc định `0%` hay `10%`, kể cả hóa đơn `0đ`.
- **Invariant các dòng (`FinanceSourceItemSnapshot`):** Tổng `net`, `taxAmount`, `lineTotal` của các dòng phải khớp chính xác `subtotal`, `taxAmount`, `finalAmount` của hóa đơn; không cộng VAT hai lần và không tự phân bổ chênh lệch làm tròn.
- **Bảo mật URL & Token:** Base URL cố định từ cấu hình (`http`/`https`, host hợp lệ, cấm userinfo/query/fragment), tắt auto-redirect (`setInstanceFollowRedirects(false)`), chỉ forward Bearer token từ `SecurityContextHolder` tới URL cấu hình, không log token hoặc response nhạy cảm.
- **Giới hạn snapshot & race:** Nguồn chưa có API đóng băng snapshot chung và không có giao dịch phân tán hai DB; adapter đọc read-only ngoài transaction của Finance và tạo `sourceFingerprint` từ toàn bộ nội dung dòng + tổng tiền.

---

## 4. Điểm Workshop & Parts cần xử lý ở bước tiếp theo
1. **Workshop:** Trả `taxRate` tường minh trên `ServiceQuotation`, cấp quyền `GET` cho `FINANCE_CASHIER` (hoặc thống nhất gọi `POST /finance/invoices` từ role `SERVICE_ADVISOR`/`FOREMAN_QC`), gọi Finance khi `checkout` và bắt buộc `cleared == true` khi `handover`.
2. **Parts:** Bổ sung chính sách/dữ liệu thuế xác nhận (`subtotal`, `taxRate`, `taxAmount`) trên `CounterSaleResponseDTO` và tích hợp luồng `Reserve → Payment → Finalize`.
