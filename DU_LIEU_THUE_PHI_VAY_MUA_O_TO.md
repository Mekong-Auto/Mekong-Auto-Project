# Dữ liệu thuế, phí và vay mua ô tô

Ngày soạn: 16/12/2026.

Tài liệu này dùng để thống nhất dữ liệu cho Sales, Finance và kế toán khi lập báo giá, hợp đồng và hóa đơn. Mức thuế, phí có thể thay đổi theo thời điểm, loại xe, địa phương, người mua và mục đích sử dụng. Nội dung cần được kế toán đối chiếu với văn bản đang có hiệu lực trước khi đưa vào code hoặc hóa đơn.

## 1. Kết luận cho luồng vay mua xe

- Vay ngân hàng không tự tạo ra một loại thuế mới.
- Phương thức thanh toán CASH, BANK_TRANSFER hoặc FINANCING không tự thay đổi giá tính VAT.
- Hóa đơn bán xe phải thể hiện đúng giá bán, thuế suất và tiền thuế theo loại xe và thời điểm lập hóa đơn.
- Lãi vay ngân hàng là chi phí tài chính của bên vay; không cộng lãi vay vào giá bán xe để tính VAT của cửa hàng.
- Sales lưu phương thức thanh toán dự kiến và snapshot giá/hợp đồng. Finance/kế toán quản lý hóa đơn và chứng từ thu tiền.

Không ghi VAT luôn bằng 10% như một hằng số hệ thống. Thuế suất có thể phụ thuộc chính sách giảm thuế và phân loại xe. Ảnh tham khảo nêu 8% cho một số xe sản xuất trong nước và 10% cho xe nhập khẩu; kế toán phải xác nhận mức thực tế tại thời điểm lập hóa đơn.

## 2. Dữ liệu cần lưu

| Trường | Ý nghĩa | Quy tắc |
|---|---|---|
| paymentMethodExpected | CASH, BANK_TRANSFER, FINANCING, OTHER | Không dùng để tự thay thuế suất |
| vehiclePriceBeforeTax | Giá trước VAT | Chỉ dùng khi bảng giá xác nhận là giá chưa thuế |
| vehiclePriceIncludingTax | Giá đã gồm VAT | Không cộng VAT lần hai |
| vatRate | Thuế suất áp dụng | Lấy từ chính sách hiện hành, không hardcode 8/10 |
| vatAmount | Tiền VAT | Phải khớp giá tính thuế và thuế suất |
| registrationFeeEstimated | Phí đăng ký dự tính | Tách khỏi VAT và contract total theo policy Sales |
| insuranceEstimated | Bảo hiểm ước tính | Không tự coi là thuế |
| accessoriesAmount | Tổng phụ kiện | Sales hiện chỉ lưu tổng, chưa quản lý mã hàng tồn kho |
| loanPrincipal | Số tiền vay | Không phải tiền đã thu tại Sales |
| loanInterestRate | Lãi suất vay | Thuộc hợp đồng tín dụng ngân hàng |
| loanTermMonths | Kỳ hạn vay | Thuộc hồ sơ vay |
| confirmedPaidAmount | Tổng tiền đã thu | Finance xác nhận, gồm cọc nếu policy quy định |

Tiền dùng BigDecimal, scale 2 và quy tắc làm tròn đã duyệt.

## 3. VAT trên xe

### Người mua cá nhân

VAT tính theo hóa đơn và thuế suất áp dụng tại thời điểm lập hóa đơn. Trả thẳng hay trả góp không tự phát sinh VAT lần hai.

Nếu bảng giá chưa VAT:

    VAT = giá tính thuế × vatRate
    Giá thanh toán = giá tính thuế + VAT

Nếu bảng giá đã gồm VAT:

    Giá tính thuế = giá đã gồm VAT / (1 + vatRate)
    VAT = giá đã gồm VAT - giá tính thuế

Không áp dụng công thức thứ hai nếu kế toán chưa xác nhận giá công bố đã gồm VAT.

### Người mua là doanh nghiệp

Khấu trừ VAT đầu vào phụ thuộc hóa đơn hợp lệ, điều kiện thanh toán và việc xe phục vụ hoạt động kinh doanh chịu thuế. Với ô tô chở người từ 9 chỗ trở xuống, có thể có giới hạn khấu trừ/chi phí theo điều kiện và giá trị xe; kế toán phải kiểm trường hợp cụ thể.

Hóa đơn phải đúng tên, mã số thuế và thông tin pháp nhân mua xe. Không suy doanh nghiệp chắc chắn được khấu trừ chỉ vì dùng phương thức FINANCING.

## 4. Lãi vay ngân hàng

- Lãi vay ngân hàng không phải VAT trên giá bán xe.
- Người mua trả lãi cho ngân hàng theo hợp đồng tín dụng; cửa hàng không ghi lãi vào vehiclePrice, vatAmount hoặc contract.totalPrice.
- Chi phí lãi vay của doanh nghiệp phụ thuộc nguồn cho vay, hồ sơ tín dụng, mục đích kinh doanh, tình trạng góp đủ vốn và giới hạn thuế TNDN hiện hành.
- Quy tắc 150% lãi suất cơ bản chỉ dùng khi kế toán xác nhận đúng loại giao dịch và văn bản áp dụng; không hardcode cho mọi khoản vay.
- Sales lưu hồ sơ vay; không tự kết luận lãi vay được khấu trừ thuế.

## 5. Các phí đăng ký thường gặp

Các khoản sau là phí/lệ phí hoặc chi phí dịch vụ, không phải VAT bán xe:

| Khoản | Dữ liệu nên lưu |
|---|---|
| Lệ phí trước bạ | Địa phương, loại xe, giá tính lệ phí, tỷ lệ |
| Công chứng/chứng thực | Giá trị hợp đồng, mức phí, phí lưu hồ sơ |
| Cấp/đổi đăng ký và biển số | Loại xe, địa bàn, loại thủ tục, số tiền |
| Đăng kiểm | Loại xe, số lần, số tiền |
| Bảo trì đường bộ | Kỳ thu và số tiền |
| Bảo hiểm TNDS bắt buộc | Loại xe, kỳ hạn, nhà bảo hiểm, số tiền |

Các số trong ảnh như 2% trước bạ, 0,1% cộng 300.000 đồng công chứng, 35.000/105.000/14.000.000 đồng biển số, 340.000 đồng đăng kiểm, 130.000 đồng/tháng bảo trì và 437.000 đồng/năm bảo hiểm chỉ là số tham khảo cần xác nhận theo thời điểm/địa phương. Không đưa các số này thành hằng số code khi chưa có căn cứ pháp lý cụ thể.

## 6. Công thức contract Sales hiện tại

Sales hiện tách phí đăng ký dự tính khỏi giá hợp đồng:

    contract.totalPrice
      = quotation.totalAmount - quotation.registrationFeeEstimated
      = basePrice - discountAmount + accessoriesAmount + insuranceEstimated

Do đó:

- registrationFeeEstimated không nằm trong contract.totalPrice theo policy hiện tại.
- Finance xác nhận tiền theo contract.totalPrice, không lấy tổng báo giá gồm phí đăng ký để thu nhầm.
- registration_expenses theo dõi dự tính, thực thu và thực chi riêng.
- Sales không tự ghi totalCollected, totalActualSpent, biển số hoặc giải ngân.

Nếu cửa hàng muốn thu phí đăng ký cùng contract, cần thay đổi policy/schema/Finance riêng.

## 7. Hồ sơ vay FINANCING

| Trường | Ý nghĩa |
|---|---|
| bankName | Ngân hàng cho vay |
| applicationReference | Mã hồ sơ ngân hàng |
| loanAmountRequested | Số tiền đề nghị |
| loanAmountApproved | Số tiền được duyệt |
| interestRateAnnual | Lãi suất năm |
| loanTermMonths | Kỳ hạn tháng |
| status | PREPARING, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, CANCELLED, DISBURSED theo enum |
| disbursedAt | Thời điểm giải ngân do nguồn Finance/ngân hàng quản lý |

Contract FINANCING yêu cầu loanAmountRequested dương và không vượt contract.totalPrice. APPROVED không đồng nghĩa đã giải ngân và không tự chuyển paidAmount của contract.

## 8. Thứ tự nghiệp vụ

    1. Sales xác định giá xe đã gồm VAT hay chưa.
    2. Kế toán xác định vatRate và vatAmount.
    3. Sales lập quotation, tách xe, VAT, phụ kiện, bảo hiểm, phí đăng ký.
    4. Nếu vay, lập hồ sơ FINANCING và chờ ngân hàng duyệt.
    5. Finance/kế toán lập hóa đơn từ snapshot được duyệt.
    6. Ngân hàng giải ngân; người mua trả nợ ngân hàng.
    7. Finance xác nhận tiền theo chứng từ.
    8. Sales chỉ bàn giao khi đủ cổng thanh toán và PDI.

Thời điểm lập hóa đơn khi ngân hàng giải ngân cần kế toán xác nhận; không hardcode thành rule của Sales.

## 9. Quy tắc cho Finance/BE

- Không nhận vatRate, taxAmount hoặc finalAmount từ browser làm nguồn chân lý.
- Finance đọc snapshot nguồn đã xác nhận hoặc nhận request service-to-service được xác thực.
- Không dùng SERVICE_PAYMENT cho Parts; payment purpose Parts phải theo contract Finance riêng.
- Hóa đơn 0 đồng chỉ tất toán khi tổng 0 đồng có chứng cứ từ nguồn server; không tạo transaction thu 0 đồng giả.
- FINANCING không làm thay đổi VAT và không cộng lãi vay vào giá xe.
- Không áp dụng VAT 8%/10% cho mọi mặt hàng/phí khi chưa phân loại.

## 10. Quyết định kế toán cần chốt

1. VAT hiện hành cho từng nhóm xe và thời gian áp dụng.
2. Giá niêm yết đã gồm VAT hay chưa.
3. Điều kiện VAT đầu vào của doanh nghiệp mua xe.
4. Thời điểm lập hóa đơn và chứng từ khi ngân hàng giải ngân.
5. Phí đăng ký nằm ngoài contract hay thu cùng contract.
6. Thuế suất và cách tách VAT của Parts/Workshop.
7. Điều kiện chi phí lãi vay được trừ của doanh nghiệp.
8. Hóa đơn 0 đồng, thu một phần, thu vượt, void/reversal và hoàn tiền.

## 11. Trạng thái xác minh

Nội dung ban đầu dựa trên thông tin và ảnh người dùng cung cấp. Công cụ tra cứu web chính thức không trả kết quả trong phiên soạn này. Vì vậy các mức phần trăm/số tiền cụ thể phải được kế toán đối chiếu với văn bản hiện hành trước khi đưa vào code, báo giá hoặc hóa đơn. Khi chốt, bổ sung số hiệu văn bản, điều/khoản, ngày hiệu lực và địa phương áp dụng cạnh từng mức.

## 12. Bản áp dụng tạm thời để gửi test

Theo lệnh người dùng, nhánh `feature/finance-temporary-tax-rules` có API mô phỏng `POST /api/v1/finance/tax-preview` áp tập giả định trong tài liệu này. Hướng dẫn và request mẫu tại [TEMPORARY_TAX_TEST.md](backend/finance-service/TEMPORARY_TAX_TEST.md).

Mặc định tắt, profile `tax-test` bật VAT xe giả định 10%, tách giá đã/chưa gồm VAT, không cộng lãi vay vào VAT xe; các phí tham khảo chỉ tính khi chủ động chọn. Response gắn nhãn tạm thời và phiên bản policy. Đây là phép tính để QA kiểm, không phải nguồn pháp lý, hóa đơn, xác nhận tiền hoặc quyền sửa dữ liệu Sales/Workshop/Parts.
