# TÀI LIỆU KẾ HOẠCH VÀ KỊCH BẢN KIỂM THỬ (MASTER TEST PLAN & TEST CASES)
**Dự án:** Hệ thống quản lý đại lý ô tô 3S (Sales - Service - Spare parts) - Mekong Auto (Đề tài 16)  
**Người phụ trách:** SV10 - QA Automation & DevOps  
**Thời gian thực hiện:** Lộ trình 8 tuần  

---

## PHẦN 1. TIÊU CHÍ DỮ LIỆU GIẢ LẬP BẮT BUỘC (SEED DATA REQUIREMENTS)
Trước khi chạy nghiệm thu, cơ sở dữ liệu trên môi trường Staging phải được nạp sẵn (seed) tối thiểu các thông số sau theo đúng đề cương:
- **Quy mô đại lý:** 1 đại lý (Mekong Auto), 25 khoang sửa chữa (Service Bays).
- **Danh mục xe:** 3 dòng xe (Models) với 12 phiên bản/màu sắc (Variants).
- **Hồ sơ xe (VIN):** Tối thiểu **300 mã VIN** (bao gồm xe trong bãi, xe trưng bày, xe lái thử, xe đang vận chuyển từ nhà máy và xe đã bán).
- **Kinh doanh & CRM:** **1.000 khách hàng tiềm năng (Leads)** (có gắn nhãn điểm AI: Hot, Warm, Cold) và **200 Hợp đồng mua bán**.
- **Dịch vụ xưởng:** **3.000 Lệnh sửa chữa (Job Cards / Repair Orders)** lịch sử và hiện tại.
- **Kho phụ tùng:** **6.000 mã phụ tùng**, có thiết lập định mức tồn tối thiểu (Min Stock) và mã thay thế.
- **Chiến dịch triệu hồi (Recall):** **1 chiến dịch triệu hồi chứa 50 mã VIN** (trong đó có đúng **37 xe đã bán** cho khách hàng).

---

## PHẦN 2. KỊCH BẢN KIỂM THỬ PHÂN QUYỀN & BẢO MẬT (RBAC & SECURITY TEST CASES)
*Mục tiêu: Đảm bảo 11 vai trò (Roles) trên 3 cổng (Portals) và Mobile/Web hoạt động đúng phạm vi, tuân thủ nguyên tắc phân tách nhiệm vụ (Segregation of Duties).*

| Mã TC | Vai trò (Role) | Cổng / Nền tảng | Tình huống kiểm thử (Test Scenario) | Các bước thực hiện | Kết quả mong đợi (Expected Result) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC_RBAC_01** | `CUSTOMER` | Customer Portal (Web) | Kiểm tra giới hạn truy cập hồ sơ VIN cá nhân (Negative Test) | 1. Đăng nhập tài khoản Khách hàng A (sở hữu `VIN_001`).<br>2. Nhập mã `VIN_002` (của Khách hàng B) vào ô tra cứu lịch sử sửa chữa/sổ bảo hành hoặc sửa URL API. | - Cho phép tra cứu thông tin triệu hồi chung theo VIN.<br>- **Chặn (403 Forbidden)** không cho xem chi tiết hợp đồng, báo giá sửa chữa, hoặc sổ bảo hành của `VIN_002`. |
| **TC_RBAC_02** | `CAR_SALES_STAFF` | Staff Portal (Web & Mobile) | Tư vấn viên tự ý kích hoạt khóa cứng VIN hoặc duyệt chiết khấu vượt khung | 1. Đăng nhập tài khoản Sales.<br>2. Lập báo giá có mức giảm giá vượt hạn mức cho phép.<br>3. Cố gắng gọi API chuyển trạng thái VIN sang "Khóa cứng (Hard Lock)" khi chưa có xác nhận thu cọc. | - Báo giá tự động chuyển sang trạng thái "Chờ `SALES_MANAGER` phê duyệt".<br>- Hệ thống chặn quyền khóa cứng VIN; chỉ cho phép giữ tạm (Soft Hold) chờ `FINANCE_CASHIER` xác nhận tiền cọc. |
| **TC_RBAC_03** | `SERVICE_ADVISOR` | Staff Portal (Mobile & Web) | Cố vấn dịch vụ tự ý xuất kho phụ tùng hoặc tự đóng lệnh khi chưa thu tiền | 1. Đăng nhập tài khoản Cố vấn dịch vụ.<br>2. Lập lệnh sửa chữa (Job Card) có yêu cầu thay dầu và lọc gió.<br>3. Thử bấm "Xuất kho" hoặc "Hoàn tất thanh toán" để giao xe. | - Chỉ tạo được "Yêu cầu cấp phát vật tư" gửi sang `WAREHOUSE_STAFF`.<br>- Không thể in biên bản giao xe nếu `FOREMAN_QC` chưa bấm "QC Passed" và `FINANCE_CASHIER` chưa xác nhận quyết toán hóa đơn. |
| **TC_RBAC_04** | `FOREMAN_QC` | Staff Portal (Web) | Quản đốc phân bổ khoang và chốt chất lượng kỹ thuật | 1. Đăng nhập tài khoản Quản đốc.<br>2. Kéo thả lệnh sửa chữa vào Khoang số 05 (trong 25 khoang) và gán cho `TECHNICIAN` A.<br>3. Chuyển trạng thái sang "QC Passed" sau khi chạy thử. | - Bảng Kanban cập nhật tức thì sang thiết bị di động của `TECHNICIAN` A.<br>- Chỉ `FOREMAN_QC` mới có nút xác nhận "QC Passed". |
| **TC_RBAC_05** | `TECHNICIAN` | Mobile App | Kỹ thuật viên thao tác tại khoang sửa chữa | 1. Đăng nhập Mobile App bằng tài khoản Kỹ thuật viên A.<br>2. Xem danh sách công việc được giao và bấm: *Bắt đầu -> Đang thực hiện -> Hoàn thành*.<br>3. Thử truy cập màn hình Báo giá tiền hoặc Thông tin số điện thoại khách hàng. | - Trạng thái đồng bộ thời gian thực lên màn hình Kanban của `FOREMAN_QC`.<br>- Kỹ thuật viên **không nhìn thấy** giá tiền dịch vụ và thông tin liên hệ cá nhân của khách hàng. |
| **TC_RBAC_06** | `WAREHOUSE_STAFF` | Staff Portal (Web) | Thủ kho phụ tùng giữ hàng, xuất kho và tạo Backorder | 1. Đăng nhập tài khoản Thủ kho phụ tùng.<br>2. Nhận yêu cầu vật tư từ Job Card.<br>3. Xuất kho phụ tùng còn hàng; tạo đơn đặt hàng hãng (Backorder) cho phụ tùng hết hàng. | - Trừ tồn kho chính xác khi xuất.<br>- Khi tồn kho chạm mức tối thiểu hoặc hết hàng, hệ thống phát cảnh báo sang `SERVICE_ADVISOR` và cho phép tạo Backorder giữ chỗ cho đúng Job Card đó. |
| **TC_RBAC_07** | `VEHICLE_WAREHOUSE`| Staff Portal (Web) | Thủ kho xe nhập VIN mới và kiểm tra PDI | 1. Đăng nhập Thủ kho xe.<br>2. Nhập lô xe mới từ nhà máy (kèm số VIN, số máy, vị trí bãi).<br>3. Thực hiện danh mục kiểm tra tiền bàn giao (PDI). | - Nếu PDI chưa đạt 100% ("PDI Passed"), hệ thống chặn không cho `CAR_SALES_STAFF` lập biên bản bàn giao xe cho khách. |
| **TC_RBAC_08** | `FINANCE_CASHIER` | Staff Portal (Web) | Chốt chặn tài chính: Xác nhận cọc, thu 100% hợp đồng và quyết toán xưởng | 1. Đăng nhập Kế toán thu ngân.<br>2. Xác nhận đã nhận tiền cọc cho Hợp đồng A.<br>3. Thu tiền đăng ký biển số/trước bạ và quyết toán lệnh sửa chữa B. | - Ngay khi xác nhận tiền cọc, số VIN tự động chuyển sang "Khóa cứng".<br>- Khoản thu hộ (trước bạ, biển số) được hạch toán tách biệt, **không cộng vào doanh thu bán xe**. |
| **TC_RBAC_09** | `SYSTEM_ADMIN` | Admin Portal (Web) | Kiểm tra nguyên tắc không can thiệp dữ liệu kinh doanh & dòng tiền | 1. Đăng nhập Quản trị viên hệ thống.<br>2. Tạo user, gán role RBAC, sửa tham số lệ phí trước bạ, xem Audit Log và bảng Precision/Recall của AI.<br>3. Thử sửa giá trị hợp đồng, duyệt chiết khấu hoặc xác nhận thu tiền. | - Thực hiện thành công các tác vụ cấu hình kỹ thuật và xem báo cáo AI.<br>- **Bị từ chối hoàn toàn (403 Forbidden)** khi truy cập hoặc chỉnh sửa dữ liệu hợp đồng, hóa đơn, tồn kho. Mọi thao tác đều lưu vào Audit Log. |
| **TC_RBAC_10** | `SALES_MANAGER` & `GENERAL_MANAGER` | Admin & Executive Portal | Phân quyền xem Dashboard điều hành và xử lý ngoại lệ | 1. Đăng nhập `SALES_MANAGER`: duyệt chiết khấu vượt khung, phân bổ lại Lead quá hạn, xem thống kê AI.<br>2. Đăng nhập `GENERAL_MANAGER`: xem Dashboard 3S toàn diện và tra cứu vòng đời VIN. | - `SALES_MANAGER` chỉ thấy dữ liệu khối Kinh doanh.<br>- `GENERAL_MANAGER` xem được cả 3 mảng (Doanh số xe, Doanh thu phụ tùng, Tỷ lệ lấp đầy 25 khoang xưởng, Tỷ lệ khách quay lại) ở chế độ chỉ đọc (Read-only). |

---

## PHẦN 3. KỊCH BẢN KIỂM THỬ TÌNH HUỐNG GIẢ LẬP & ĐỒNG THỜI (CONCURRENCY & SIMULATION TESTS)
*Mục tiêu: Giải quyết trọn vẹn tình huống giả lập bắt buộc tại Mục 6 & Mục 7 của Đề tài 16 trong đề cương.*

### 3.1. Kịch bản Chống giữ/bán trùng số VIN khi giao dịch đồng thời (Concurrency Test)
- **Mã kịch bản:** `TC_CONC_01`
- **Công cụ thực hiện:** JMeter / k6 / Postman Runner (hoặc 2 trình duyệt bấm cùng lúc kèm script delay test).
- **Điều kiện tiên quyết (Pre-condition):** Trong kho xe chỉ còn duy nhất **01 chiếc bán tải màu đỏ** có sẵn (`VIN_RED_LAST` - trạng thái `AVAILABLE`) và có **01 chiếc cùng phiên bản màu đỏ đang trên đường vận chuyển từ nhà máy về** (`VIN_RED_INCOMING` - trạng thái `IN_TRANSIT`).
- **Các bước kiểm thử:**
  1. Tư vấn viên A (`CAR_SALES_STAFF_01`) và Tư vấn viên B (`CAR_SALES_STAFF_02`) cùng mở màn hình chi tiết chiếc xe `VIN_RED_LAST`.
  2. Tại cùng một mili-giây (giả lập bằng 2 luồng request `POST /api/vehicles/VIN_RED_LAST/hold` gửi đồng thời), cả hai cùng bấm nút **"Giữ xe cho khách"**.
- **Kết quả nghiệm thu bắt buộc:**
  - **Không xảy ra lỗi Race Condition:** Cơ sở dữ liệu (sử dụng cơ chế khóa dòng `Pessimistic Locking` hoặc `Optimistic Locking` với cột `version`) chỉ cho phép **đúng 01 người** (ví dụ Tư vấn viên A) giữ xe thành công (`HTTP 200 OK`, trạng thái xe chuyển sang `HELD`).
  - Tư vấn viên B nhận thông báo thất bại ngay lập tức (`HTTP 409 Conflict`: *"Xe vừa được giữ bởi tư vấn viên khác"*).
  - Giao diện của Tư vấn viên B **tự động hiển thị gợi ý** chiếc xe `VIN_RED_INCOMING` đang về từ hãng và cho phép bấm **"Đặt giữ chỗ xe đang vận chuyển (Pre-order / Hold incoming VIN)"**.

### 3.2. Kịch bản Chiến dịch Triệu hồi (Recall), Thiếu phụ tùng (Backorder) & Claim Bảo hành
- **Mã kịch bản:** `TC_SIM_02`
- **Điều kiện tiên quyết:** Mock API cổng hãng phát hành 1 chiến dịch triệu hồi gồm danh sách **50 mã VIN** bị lỗi bơm nhiên liệu, trong đó đại lý Mekong Auto có **37 mã VIN đã bán cho khách** và **13 mã VIN chưa bán/của đại lý khác**. Phụ tùng "Bơm nhiên liệu triệu hồi" (`PART_PUMP_99`) trong kho hiện có số lượng tồn = `0`.
- **Các bước kiểm thử:**
  1. Hệ thống đồng bộ danh sách 50 VIN từ Mock API cổng hãng.
  2. Khách hàng nằm trong danh sách (sở hữu `VIN_RECALL_01`) mở `Customer Portal` nhập số VIN kiểm tra, hoặc `SERVICE_ADVISOR` quét mã `VIN_RECALL_01` khi xe vào xưởng bảo dưỡng định kỳ.
  3. Hệ thống tự động gắn hạng mục "Sửa chữa triệu hồi bơm nhiên liệu" vào Lệnh sửa chữa (Job Card) và gửi yêu cầu xuất kho mã `PART_PUMP_99`.
  4. `WAREHOUSE_STAFF` kiểm tra thấy tồn kho = `0`, thực hiện tạo đơn đặt hàng hãng (**Backorder**) gắn trực tiếp với lệnh sửa chữa của `VIN_RECALL_01`.
  5. Hệ thống gửi cảnh báo sang `SERVICE_ADVISOR` để hẹn lại ngày giao xe/ngày bảo trì cho khách và lưu lịch hẹn mới.
  6. Giả lập hàng về kho -> Xuất kho cho lệnh -> `TECHNICIAN` hoàn thành sửa chữa -> `FOREMAN_QC` xác nhận "QC Passed" -> `SERVICE_ADVISOR` bấm lập hồ sơ **Claim bảo hành/triệu hồi** gửi qua Mock API cổng hãng.
- **Kết quả nghiệm thu bắt buộc:**
  - Hệ thống lọc chính xác **37 xe đã bán** (không gửi nhầm thông báo cho 13 xe chưa bán) và gửi lời mời khách hàng loạt.
  - Tự động đính kèm hạng mục triệu hồi vào lệnh sửa chữa khi quét đúng mã VIN đó (chi phí khách phải trả cho hạng mục triệu hồi = `0 VNĐ`).
  - Khi hàng Backorder về kho, hệ thống **tự động giữ (allocate) phụ tùng đó cho đúng lệnh sửa chữa đang chờ**, không cho phép bán lẻ tại quầy mất phần của xe đang chờ.
  - Hồ sơ Claim gửi hãng ghi nhận đúng mã VIN, mã phụ tùng thu hồi và khớp số tiền hãng phải thanh toán lại cho đại lý.

---

## PHẦN 4. KỊCH BẢN KIỂM THỬ LUỒNG SỐ KHUNG (VIN) ĐẦU CUỐI (END-TO-END FLOW)
*Mục tiêu: Chứng minh tính liên thông dữ liệu trên cùng 01 mã VIN duy nhất đi xuyên suốt từ lúc nhập kho đến hậu mãi.*

| Bước | Giai đoạn | Vai trò thực hiện | Thao tác nghiệp vụ | Dữ liệu kiểm chứng trên Hồ sơ VIN (`VIN_E2E_2026`) |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Nhập kho xe & PDI** | `VEHICLE_WAREHOUSE` | Nhập xe mới từ nhà máy vào hệ thống, cập nhật vị trí bãi và hoàn thành checklist kiểm tra kỹ thuật tiền bàn giao (PDI). | Trạng thái VIN: `IN_STOCK`, PDI: `PASSED`. |
| **2** | **Chăm sóc Lead & Báo giá** | `CAR_SALES_STAFF` | Tiếp nhận khách tiềm năng (có điểm AI chấm `Hot`), tạo lịch lái thử, lập báo giá xe kèm phụ kiện, bảo hiểm và phí đăng ký biển số (tham số). | Hồ sơ khách hàng gắn kết lịch sử lái thử và báo giá nháp. |
| **3** | **Đặt cọc & Khóa cứng VIN** | `CAR_SALES_STAFF` & `FINANCE_CASHIER` | Sales tạo hợp đồng và gửi lệnh giữ xe `VIN_E2E_2026`. Kế toán xác nhận đã nhận tiền đặt cọc 50 triệu đồng. | Trạng thái VIN chuyển từ `SOFT_HOLD` sang `HARD_LOCKED`. Không ai khác có thể chọn VIN này. |
| **4** | **Thanh toán 100% & Bàn giao xe** | `FINANCE_CASHIER` & `CAR_SALES_STAFF` | Kế toán xác nhận thu đủ 100% giá trị xe + khoản thu hộ (trước bạ, biển số). Sales lập biên bản bàn giao xe cho khách. | Trạng thái VIN: `DELIVERED`. Kích hoạt Sổ bảo hành điện tử gắn với chủ xe trên `Customer Portal`. |
| **5** | **Nhắc bảo dưỡng & Đặt hẹn** | Hệ thống & `CUSTOMER` | Hệ thống tự động nhắc lịch bảo dưỡng mốc 1.000 km. Khách hàng lên `Customer Portal` nhập `VIN_E2E_2026` đặt lịch hẹn vào sáng thứ Tư. | Lịch hẹn hiển thị trên màn hình tiếp nhận của `SERVICE_ADVISOR`. |
| **6** | **Tiếp nhận xưởng & Duyệt báo giá** | `SERVICE_ADVISOR` & `CUSTOMER` | Cố vấn quét VIN trên Mobile App ngoài bãi, chụp 4 ảnh hiện trạng xe, lập Job Card và gửi báo giá điện tử. Khách bấm "Phê duyệt" trực tiếp trên `Customer Portal`. | Job Card chuyển trạng thái `APPROVED_BY_CUSTOMER`. Lưu vết thời gian khách duyệt. |
| **7** | **Điều phối, Xuất kho & Sửa chữa** | `FOREMAN_QC`, `WAREHOUSE_STAFF`, `TECHNICIAN` | Quản đốc kéo Job Card vào Khoang 01. Thủ kho xuất dầu máy và lọc nhớt. Kỹ thuật viên bấm hoàn thành trên Mobile App. Quản đốc chạy thử và bấm `QC_PASSED`. | Tồn kho phụ tùng giảm tương ứng. Tiến độ trên `Customer Portal` nhảy sang "Đã hoàn tất sửa chữa - Chờ thanh toán". |
| **8** | **Quyết toán xưởng & Đánh giá CSAT** | `FINANCE_CASHIER` & `CUSTOMER` | Kế toán thu tiền hóa đơn bảo dưỡng. Khách nhận xe và điền form đánh giá chất lượng dịch vụ (CSAT 5 sao) trên `Customer Portal`. | Khi `GENERAL_MANAGER` tra cứu mã `VIN_E2E_2026`, màn hình hiển thị liền mạch: *Ngày nhập kho -> Hợp đồng mua xe -> Biên bản PDI -> Lịch sử bảo dưỡng lần 1 -> Phụ tùng đã thay -> Điểm CSAT*. |

---

## PHẦN 5. KỊCH BẢN ĐỐI SOÁT SỐ LIỆU TÀI CHÍNH & ĐÁNH GIÁ MÔ HÌNH AI

### 5.1. Kiểm thử Đối soát Tài chính (Financial Reconciliation Tests)
1. **Tách biệt khoản Thu chi hộ (Pass-through Fees):**
   - *Kịch bản:* Bán 1 xe giá niêm yết $800.000.000\text{ VNĐ}$, chiết khấu $10.000.000\text{ VNĐ}$, thu hộ phí trước bạ ($80.000.000\text{ VNĐ}$) và phí biển số ($20.000.000\text{ VNĐ}$).
   - *Kiểm chứng:* Tổng tiền khách phải nộp cho `FINANCE_CASHIER` = $890.000.000\text{ VNĐ}$. Tuy nhiên, trên Dashboard của `GENERAL_MANAGER`, **Doanh thu bán xe chỉ được ghi nhận là $790.000.000\text{ VNĐ}$**, còn $100.000.000\text{ VNĐ}$ nằm ở sổ theo dõi Công nợ thu-chi hộ (tuyệt đối không cộng gộp vào doanh thu đại lý).
2. **Đối soát Quyết toán Lệnh sửa chữa (Job Card Settlement):**
   - *Công thức:* $\text{Tổng thanh toán khách trả} = (\text{Tiền công lao động} + \text{Tiền phụ tùng thương mại} - \text{Khuyến mãi}) \times (1 + \text{VAT}) + 0\text{ VNĐ (đối với hạng mục Bảo hành/Triệu hồi)}$.
3. **Đối soát Hồ sơ Claim Hãng (Warranty/Recall Claim):**
   - *Kiểm chứng:* Toàn bộ chi phí phụ tùng và nhân công của các hạng mục Bảo hành/Triệu hồi phải được kết chuyển tự động sang "Công nợ phải thu từ Hãng xe" khi Claim được duyệt.

### 5.2. Kiểm thử Báo cáo Mô hình AI (AI Evaluation Tests)
- **Mã kịch bản:** `TC_AI_01`
- **Vai trò kiểm tra:** `SYSTEM_ADMIN` và `SALES_MANAGER`.
- **Nội dung kiểm chứng:**
  - Truy cập màn hình thống kê hiệu quả AI chấm điểm khách hàng tiềm năng (Lead Scoring: Hot / Warm / Cold).
  - Xác nhận hệ thống hiển thị đầy đủ các chỉ số: **Precision, Recall, F1-Score** và bảng so sánh hiệu quả chốt hợp đồng thực tế của mô hình AI so với phương pháp phân loại thủ công (Baseline) trên tập kiểm thử độc lập.

---

## PHẦN 6. DANH MỤC MINH CHỨNG
1. **File cấu hình hạ tầng:** `Dockerfile`, `docker-compose.yml`, và file cấu hình `.github/workflows/ci-cd.yml` chạy tích xanh (Passed) trên GitHub Actions.
2. **Báo cáo chạy kiểm thử đồng thời (Concurrency Report):** Ảnh chụp màn hình hoặc file kết quả chạy JMeter/Postman chứng minh khi bắn 10–20 request giữ cùng 1 mã VIN tại cùng một thời điểm, chỉ có đúng 1 request thành công (`200 OK`) và các request còn lại bị chặn (`409 Conflict`).
3. **Danh sách lỗi đã phát hiện (Bug / Issue Log trên GitHub):** Tạo tối thiểu 10–15 Issues trên GitHub ghi nhận các lỗi phân quyền hoặc lỗi nghiệp vụ của các bạn trong nhóm và xác nhận sau khi các bạn đã sửa xong.
4. **Bảng Excel đối chiếu tài chính:** File bảng tính đối chiếu khớp 100% số tiền Hợp đồng, Thu chi hộ, Quyết toán xưởng và Claim bảo hành với số liệu trên màn hình hệ thống.