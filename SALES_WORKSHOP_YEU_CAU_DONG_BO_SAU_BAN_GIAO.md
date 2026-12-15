# Sales → BE Workshop: Chốt đồng bộ hồ sơ xe sau bàn giao

Ngày lập: **15/12/2026**.

**Bên nhận chính:** BE Workshop. **Bên gửi yêu cầu:** BE Sales.

**Mục đích:** thống nhất contract tích hợp để xe đã bàn giao từ Sales xuất hiện đúng hồ sơ khách tại Workshop, phục vụ hậu mãi/bảo hành và giảm nhập lại thủ công.

Đây là yêu cầu phối hợp và đề xuất từ phía Sales để Workshop phản hồi. Chưa phải thiết kế đã được cả hai bên duyệt, chưa phải xác nhận API/event đã triển khai. Tài liệu không tự cấp quyền đổi schema, ghi DB hoặc triển khai.

## 1. Phạm vi cần phối hợp hiện tại

Luồng cần chốt:

```text
Sales hoàn tất bàn giao và transaction commit thành công
  → Chuyển hồ sơ bàn giao sang Workshop theo contract hai bên thống nhất
  → Workshop tạo/cập nhật hồ sơ xe đúng VIN và chủ xe
  → Trả kết quả đồng bộ để Sales theo dõi
  → Customer đúng tài khoản truy cập được xe và thông tin hậu mãi phù hợp
```

Mốc đề xuất phát sinh đồng bộ là **bàn giao COMPLETED đã commit**, không lấy việc tạo/ký hợp đồng làm bằng chứng xe đã giao. Hai bên cần phân biệt ngày bàn giao nghiệp vụ trong hồ sơ với thời điểm xử lý đồng bộ; ngày bắt đầu bảo hành phải theo chính sách được chốt.

**Sales hiện không có đầu việc phải chờ BE Spare Parts bàn giao cho luồng này.** Đồng bộ VIN, chủ xe, ngày giao và thông tin bảo hành do Sales phối hợp trực tiếp Workshop; Identity/Vehicle tham gia khi cần xác định ID hoặc nguồn dữ liệu.

Luồng khách chọn phụ kiện, Parts giữ/xuất hàng, Workshop lắp trước bàn giao là **đề xuất mở rộng riêng**, chưa thuộc yêu cầu tích hợp hiện tại và chưa đặt thành điều kiện chặn bàn giao Sales. Không chuyển các yêu cầu về kho/phụ kiện thành đầu việc bắt buộc của Parts trong đợt này.

## 2. Hiện trạng đã đối chiếu source

Mốc kiểm tra local: nhánh `feature/sales-lead-contact-delivery`, HEAD `09c4ebc6a4cce22a12ac594b1c6978d6aefb465e`. Nếu BE Workshop đang dùng nhánh/commit khác, đề nghị phản hồi mốc đó để đối chiếu; kết luận dưới đây không thay xác minh code chưa có trong local.

| Phần | Đã thấy trong source | Phần cần bổ sung/chốt |
|---|---|---|
| Sales bàn giao | Kiểm tiền/PDI, cập nhật handover COMPLETED, reservation CONVERTED_CONTRACT và PDI snapshot | Chưa có gửi đồng bộ/event/outbox sang Workshop |
| Sales hợp đồng | Có VIN, Customer ID, hợp đồng và thông tin bàn giao liên quan | Chưa có một contract xuất hồ sơ đầy đủ cho Workshop |
| Sales phụ kiện | Có tổng `accessoriesAmount` và snapshot tổng phụ kiện | Chưa quản lý yêu cầu lắp theo từng mã hàng; không phải phụ thuộc Parts hiện tại |
| Workshop hồ sơ xe | Có `customer_vehicles`, ngày giao, dữ liệu xe, chủ xe và trường bảo hành | Cần cơ chế nhận đồng bộ có xác thực, xử lý VIN đã tồn tại và gửi lại |
| Workshop POST tạo xe | `POST /api/v1/services/customer-vehicles`, tạo thủ công, VIN trùng trả 409, bắt buộc biển số | Chưa đủ làm contract đồng bộ; không dùng mặc định Customer fixture khi thiếu chủ xe |
| Customer identity | Sales phân biệt `customer_id` và `user_id`; Workshop JWT hiện lấy `sub` làm Customer ID trong authority | Cần thống nhất mapping trước khi ghi để khách không bị mất quyền xem xe |

Đây là kiểm tra source, chưa nghiệm thu luồng đồng bộ xuyên suốt. Không suy xe seed khớp hai bên là đã có đồng bộ tự động.

## 3. Thông tin Sales dự kiến cung cấp

Tên dưới đây là **trường logic để chốt contract**, không phải DTO/API đã tồn tại. Không gửi toàn bộ response nội bộ, chữ ký, GPLX hoặc thông tin thanh toán nếu Workshop không cần.

| Nhóm thông tin | Nội dung | Nguồn/điểm cần xác nhận |
|---|---|---|
| Nhận diện lần đồng bộ | Mã thông điệp/yêu cầu duy nhất, phiên bản contract, thời điểm phát sinh, nguồn Sales | Cần thiết kế; ID phải ổn định khi gửi lại cùng một thông điệp |
| Hồ sơ nguồn | `handoverId`, `contractId`, trạng thái COMPLETED | Sales có dữ liệu; chỉ gửi theo giao dịch đã commit |
| Xe | VIN | Sales có trên hợp đồng/bàn giao |
| Chủ xe | Customer ID nghiệp vụ, Identity user ID nếu đã liên kết | Không coi hai ID là một; thiếu mapping phải được xử lý tường minh |
| Contact cần thiết | Tên/SĐT chủ xe nếu Workshop xác nhận nghiệp vụ cần | Snapshot Customer theo quyền/phạm vi đã thống nhất; không log PII |
| Bàn giao | Ngày giờ bàn giao có offset và ODO lúc giao | Sales có trong handover; Workshop dùng DATE cần chốt quy tắc timezone |
| Model/variant | ID, mã/tên dòng xe và phiên bản theo nhu cầu Workshop | Cần bổ sung dữ liệu từ Vehicle; các DTO Sales hiện không chứa đủ mọi trường |
| Thông tin xe bổ sung | Hãng, màu, năm sản xuất | Chốt nguồn Vehicle; không suy năm sản xuất từ năm giao |
| Biển số | Giá trị đã có hoặc tình trạng chưa có | Không giả biển số để vượt validation; Sales không bảo đảm đã có biển lúc giao |
| Bảo hành | Ngày bắt đầu/kết thúc, giới hạn km hoặc reference chính sách | Chưa có chính sách chuẩn trong Sales; cần bên có thẩm quyền nghiệp vụ chốt nguồn/tính toán |

Sales không thể cam kết cung cấp ngay các trường chưa có nguồn. Workshop cần phân loại **bắt buộc khi nhận lần đầu**, **được để trống**, **có thể bổ sung sau** để hai bên chốt thiết kế khả thi.

## 4. Thông tin cần BE Workshop phản hồi

### 4.1. Contract tiếp nhận và quyền gọi

- Chọn cơ chế API hay event; cung cấp method/path hoặc kênh/thông điệp cụ thể, phiên bản contract và môi trường thử nghiệm.
- Cung cấp mẫu request/response, kiểu dữ liệu, validation, trường bắt buộc/tùy chọn và giới hạn độ dài.
- Cơ chế xác thực giữa service, audience/quyền cần cấp và bên quản lý credential. Không dùng token Customer hoặc cấp quyền Admin để thay quyền tích hợp riêng.
- Cách trả kết quả hoàn tất hoặc đã nhận chờ xử lý; nếu xử lý bất đồng bộ cần cách Sales tra/nhận kết quả cuối.

### 4.2. Quy tắc dữ liệu

- `customer_vehicles.customer_id` sẽ chứa ID nào? Mapping từ Sales Customer và Identity user thực hiện ở đâu, thiếu mapping xử lý thế nào?
- VIN mới tạo ra sao; VIN đã có cùng chủ có cập nhật không; khác chủ có từ chối/chờ xử lý hay đi luồng chuyển chủ riêng?
- Xe chưa có biển số có nhận được không? Nếu cần điều chỉnh schema/API, nêu rõ đề xuất để duyệt riêng.
- Trường nào Sales được cập nhật, trường nào Workshop sở hữu? Không dùng ODO lúc bàn giao ghi đè ODO bảo dưỡng mới hơn; không ghi đè lịch sử dịch vụ, ghi chú kỹ thuật hoặc bảo hành đã xác nhận bằng thông điệp cũ.
- Workshop lưu ngày giao dạng DATE: chốt timezone chuyển từ timestamp có offset, tránh lệch ngày.
- Bảo hành do bên nào xác định? Thiếu chính sách phải thể hiện chưa đủ dữ liệu, không tự cộng số năm hoặc đặt hạn giả.

### 4.3. Chống trùng, phiên bản và xử lý lỗi

- Gửi lại cùng mã thông điệp không tạo xe/lịch sử trùng; cùng ID nhưng payload khác phải có quy tắc rõ.
- Thông điệp đến sai thứ tự không ghi đè chủ xe hoặc dữ liệu mới hơn; chốt cơ chế phiên bản/thứ tự phù hợp.
- Mã lỗi phân biệt dữ liệu sai, chưa có mapping, xung đột VIN/chủ xe, không đủ quyền và lỗi tạm thời.
- Timeout, giới hạn retry và cách đối soát khi Sales không nhận response nhưng Workshop có thể đã ghi thành công.
- Cách xác định hồ sơ nguồn/phiên bản đã áp dụng để điều tra mà không log contact/credential.

### 4.4. Bằng chứng và fixture

- Branch/HEAD của code Workshop sẽ dùng tích hợp và tài liệu contract đi kèm.
- Tài khoản/cơ chế xác thực test, URL và fixture VIN/Customer chung; credential chuyển qua kênh cấu hình riêng.
- Ví dụ tạo mới, gửi lại, VIN đã tồn tại, thiếu biển số, thiếu mapping và lỗi tạm thời.
- API đọc lại để đối chiếu hồ sơ xe và kiểm Customer chỉ thấy xe đúng quyền.

## 5. Trách nhiệm dự kiến của phía Sales

Sau khi contract và phạm vi được duyệt, phía Sales triển khai:

1. Lấy hồ sơ bàn giao COMPLETED và các trường từ nguồn đã thống nhất; không dựng dữ liệu còn thiếu.
2. Thiết kế đồng bộ bền vững gắn với transaction bàn giao. Đề xuất transactional outbox hoặc cơ chế tương đương cần được duyệt nếu làm phát sinh schema.
3. Tách việc bàn giao đã commit khỏi trạng thái gửi/nhận đồng bộ; lỗi mạng không được báo thành dữ liệu chưa từng bàn giao hoặc tự sửa trạng thái để gửi lại.
4. Gửi lại có kiểm soát, giữ mã thông điệp ổn định và có khả năng đối soát khi mất response.
5. Bổ sung kiểm thử quyền, rollback, retry, replay và đọc lại theo contract đã chốt.

Không gọi HTTP trong transaction rồi coi đó là bảo đảm hai DB cùng commit. Việc dùng outbox, migration hoặc service account phải là phần thiết kế/triển khai được duyệt, không phải công việc đã hoàn tất trong tài liệu này.

## 6. Chuyển chủ: cần chốt riêng

Yêu cầu Workshop có nhắc xe chuyển chủ. Đây không được coi là thao tác upsert mặc định khi nhận một Customer ID khác.

Hai bên cần chốt nguồn xác nhận chuyển chủ, người có quyền, thời điểm hiệu lực, chủ cũ/mới và lịch sử. Đồng thời chốt quyền xem lịch sử dịch vụ/contact giữa hai chủ, xử lý thông điệp cũ và chính sách bảo hành còn lại. Không tự xóa lịch sử hoặc khởi động lại bảo hành.

Sales hiện chưa có API nghiệp vụ chuyển chủ riêng tại mốc source đã kiểm. Phần này phải nêu rõ phạm vi/phase và nguồn dữ liệu trước khi cam kết triển khai.

## 7. Điều kiện nghiệm thu chung

| Case | Kết quả cần kiểm |
|---|---|
| Bàn giao commit thành công | Có đúng hồ sơ nguồn để đồng bộ; VIN/chủ xe/ngày giao/ODO khớp |
| Transaction bàn giao rollback | Không gửi hồ sơ như một bàn giao đã hoàn tất |
| Gửi lại sau timeout | Không tạo trùng và Sales đối soát được kết quả |
| Workshop tạm ngừng | Thông tin cần gửi không bị mất; retry sau phục hồi theo chính sách |
| VIN đã có dữ liệu Workshop | Không tự ghi đè chủ, ODO mới hơn, lịch sử dịch vụ hoặc bảo hành |
| Thiếu biển số/Identity mapping/chính sách | Xử lý theo contract, không gán dữ liệu fixture mặc định |
| Thông điệp cũ đến sau | Không đảo ngược dữ liệu mới hơn |
| Đọc bằng Customer A/B | A thấy đúng xe thuộc quyền, B không đọc hồ sơ A |
| Quyền tích hợp sai/thiếu | Bị từ chối; không mở public endpoint để ép thông luồng |

Không coi health UP, seed có dữ liệu hoặc unit/mock PASS là nghiệm thu các case này.

## 8. Mẫu phản hồi đề nghị Workshop điền

```text
Branch/HEAD Workshop:
Đầu mối BE phụ trách:
Phạm vi hiện có / cần bổ sung:
Cơ chế nhận (API/event), method/path hoặc channel:
URL môi trường test:
Contract/version và request/response mẫu:
Trường bắt buộc / cho phép thiếu / bổ sung sau:
Quy tắc Sales Customer ID ↔ Identity user ID ↔ Workshop owner:
Quy tắc VIN tồn tại / chưa có biển số:
Nguồn và quy tắc ngày giao / bảo hành:
Xác thực và quyền service:
Idempotency / phiên bản / thông điệp cũ:
Mã lỗi / timeout / retry / đối soát:
Fixture và API đọc lại:
Đề xuất đổi schema nếu có:
Phần chuyển chủ thuộc đợt này hay phase riêng:
Điểm còn cần quyết định nghiệp vụ:
```

## 9. Nội dung thông báo riêng cho BE Spare Parts

> Đã kiểm lại phạm vi hiện tại: Sales chưa có đầu việc cần chờ Parts bàn giao. Luồng đồng bộ VIN, chủ xe, ngày giao và thông tin bảo hành sẽ do Sales phối hợp trực tiếp với Workshop. Luồng lắp phụ kiện trước bàn giao hiện là đề xuất mở rộng riêng; nếu nhóm duyệt triển khai, Sales–Workshop–Parts sẽ chốt contract và trách nhiệm sau. Các yêu cầu catalog/tồn/giữ/xuất hàng đã trao đổi trước đó chưa được coi là phạm vi tích hợp bắt buộc của Sales trong đợt này.

Parts chỉ cần nhận thông báo này để thống nhất phạm vi; không yêu cầu Parts cung cấp một API mới hoặc chờ Parts mới bắt đầu phối hợp Sales–Workshop.

## 10. Source tham chiếu

- [Sales complete bàn giao](backend/sales-service/src/main/java/com/mekong/sales/service/VehicleHandoverService.java).
- [Snapshot phụ kiện hiện tại](backend/sales-service/src/main/java/com/mekong/sales/service/ContractItemSnapshotPolicy.java).
- [Sales Customer và Identity user](backend/sales-service/src/main/java/com/mekong/sales/entity/Customer.java).
- [Workshop API tạo xe hiện có](backend/workshop-service/src/main/java/com/mekong/workshop/controller/CustomerVehicleController.java).
- [Workshop validation tạo xe](backend/workshop-service/src/main/java/com/mekong/workshop/service/VehicleService.java).
- [Workshop cấu trúc hồ sơ xe](backend/workshop-service/src/main/java/com/mekong/workshop/entity/CustomerVehicle.java).
- [Workshop JWT mapping](backend/workshop-service/src/main/java/com/mekong/workshop/config/SecurityConfig.java), [đọc Customer identity](backend/workshop-service/src/main/java/com/mekong/workshop/config/WorkshopCustomerIdentity.java).

File được chuẩn bị để người dùng chuyển cho bên phụ trách. Không chứa credential, thông tin khách thật hoặc khẳng định đã gửi qua kênh liên lạc ngoài hội thoại.
