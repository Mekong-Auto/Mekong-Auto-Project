# TỔNG KẾT CÁC ROLE & CỔNG TRUY CẬP HỆ THỐNG

---

## 1. Cổng Khách hàng (Customer Portal)

Cổng giao tiếp trực tuyến bên ngoài được thiết kế độc lập nhằm phục vụ đối tượng duy nhất là người dùng cuối và các chủ xe (**CUSTOMER**).

* **Kinh doanh xe:**
  * Khách hàng tự do tra cứu danh mục dòng xe, các phiên bản màu sắc, giá niêm yết chính thức.
  * Chủ động đăng ký lịch hẹn lái thử.
  * Theo dõi xuyên suốt tiến độ hợp đồng cá nhân từ thời điểm đặt cọc, giải ngân cho tới ngày nhận xe.
* **Dịch vụ xưởng:**
  * Nhập số khung (VIN) để đặt lịch hẹn bảo dưỡng định kỳ theo mốc km.
  * Kiểm tra xem phương tiện có nằm trong danh sách các chiến dịch triệu hồi của hãng hay không.
  * Trực tiếp phê duyệt hoặc từ chối các hạng mục phụ tùng thay thế ngay trên báo giá điện tử.
  * Theo dõi trạng thái sửa chữa xe theo thời gian thực.
  * Điền form đánh giá chất lượng dịch vụ/xe trực tiếp trên Customer Portal.
* **Phụ tùng & Hậu mãi:**
  * Tra cứu linh kiện chính hãng.
  * Đóng vai trò như một **sổ bảo hành điện tử** lưu trữ toàn bộ lịch sử sửa chữa, các mốc bảo dưỡng và hồ sơ thay thế phụ tùng gắn liền với số VIN qua từng thời kỳ.

---

## 2. Cổng Nghiệp vụ Nội bộ Nhân viên (Staff & Operations Portal)

Không gian thao tác tập trung dành cho toàn bộ nhân sự vận hành đại lý; hệ thống tự động nhận diện tài khoản để mở ra các giao diện nghiệp vụ tương ứng cho từng vị trí.

### 2.1. Tư vấn bán xe (`CAR_SALES_STAFF`)
* Tạo và nuôi dưỡng tệp khách hàng tiềm năng; theo dõi điểm xếp hạng AI (*Hot*, *Warm*, *Cold*).
* Sắp xếp lịch lái thử xe.
* Lập báo giá xe kèm chi phí lăn bánh trong hạn mức cho phép.
* Gửi lệnh khóa giữ số VIN và trực tiếp lập biên bản bàn giao xe cho khách khi toàn bộ điều kiện tiên quyết đã hoàn tất.
* Nhận thông báo tự động từ hệ thống để gọi điện/gửi thông báo CSAT và nhắc gia hạn bảo hiểm vật chất xe cho khách.
* Tra cứu danh sách xe đang vận chuyển (*Incoming Vehicles*) và gửi yêu cầu đặt giữ chỗ trước (*Pre-order / Hold incoming VIN*) khi kho thực tế đã hết màu/phiên bản đó.

### 2.2. Cố vấn dịch vụ (`SERVICE_ADVISOR`)
* Quét mã VIN để tiếp nhận xe vào xưởng, ghi nhận hình ảnh hiện trạng xe.
* Lập lệnh sửa chữa (*Job Card*), gửi báo giá chi tiết cho khách hàng phê duyệt.
* Gửi yêu cầu cấp phát vật tư sang kho phụ tùng.
* Thiết lập hồ sơ claim bảo hành gửi hãng và tiến hành giao xe khi xưởng hoàn tất.
* **Liên kết kho phụ tùng:** Liên kết với `WAREHOUSE_STAFF` để khi có phụ tùng hết hàng lập tức được thông báo; từ đó hẹn lại ngày bàn giao cho Customer hoặc hẹn ngày bảo trì khác *(Chức năng hoàn thiện sau: Thông báo trực tiếp cho Customer qua điện thoại hoặc email)*.

### 2.3. Quản đốc xưởng kiêm kiểm tra chất lượng (`FOREMAN_QC`)
* Nắm quyền điều phối kỹ thuật xưởng.
* Thao tác kéo thả phân bổ công việc vào từng khoang xưởng, chỉ định kỹ thuật viên phụ trách.
* Giám sát tiến độ xưởng thông qua bảng Kanban trực quan.
* Chạy thử và xác nhận xe đạt tiêu chuẩn chất lượng (*QC Passed*) trước khi chuyển thanh toán.

### 2.4. Kỹ thuật viên (`TECHNICIAN`)
* Thao tác trực tiếp trên thiết bị di động hoặc máy tính bảng tại khoang xưởng.
* Tiếp nhận danh sách hạng mục công việc được chỉ định.
* Chuyển đổi trạng thái công việc: *Bắt đầu* $\rightarrow$ *Đang thực hiện* $\rightarrow$ *Hoàn thành* để hệ thống đồng bộ dữ liệu tức thì lên màn hình điều phối.

### 2.5. Thủ kho phụ tùng (`WAREHOUSE_STAFF`)
* Bán lẻ phụ kiện/phụ tùng tại quầy.
* Đáp ứng vật tư cho xưởng dịch vụ: giữ hàng và xuất kho theo lệnh sửa chữa (*Job Card*).
* Theo dõi định mức tồn kho tối thiểu để kịp thời tạo đơn đặt hàng backorder gửi lên hãng khi có cảnh báo thiếu hàng.
* *(Ghi chú: Có thể gom thành một với role `SERVICE_ADVISOR` tùy quy mô đại lý)*.

### 2.6. Thủ kho xe (`VEHICLE_WAREHOUSE`)
* Kiểm đếm và nhập số VIN khi xe mới được vận chuyển từ nhà máy về.
* Cập nhật trạng thái phân bổ xe trong bãi hoặc xe trưng bày (showroom).
* Trực tiếp kiểm tra các hạng mục kỹ thuật tiền bàn giao (*PDI - Pre-Delivery Inspection*) và xác nhận xe đạt chuẩn trước khi bàn giao cho bộ phận bán hàng.

### 2.7. Kế toán kiêm thủ quỹ (`FINANCE_CASHIER`)
* Chốt chặn tài chính bắt buộc của toàn bộ chu trình giao dịch.
* Đối soát và xác nhận các khoản tiền cọc xe để kích hoạt khóa cứng số VIN.
* Xác nhận thanh toán hợp đồng mua bán đủ 100%.
* Quản lý các khoản thu chi hộ phí trước bạ và đăng ký biển số.
* Xác nhận quyết toán hóa đơn xưởng dịch vụ để hoàn tất chu trình tiếp nhận - bàn giao xe.

---

## 3. Cổng Quản trị & Điều hành Cấp cao (Admin & Executive Portal)

Khu vực quản lý cấp cao và kỹ thuật hệ thống, quy tụ ba chức danh chịu trách nhiệm về hạ tầng công nghệ, vận hành tổng thể và quản lý kinh doanh.

### 3.1. Quản trị viên hệ thống (`SYSTEM_ADMIN`)
* Tập trung hoàn toàn vào các nghiệp vụ công nghệ:
  * Tạo mới tài khoản, phân bổ vai trò người dùng theo chuẩn RBAC (*Role-Based Access Control*).
  * Thiết lập danh mục kỹ thuật và các tham số tính phí dùng chung.
  * Giám sát nhật ký hoạt động hệ thống (*audit log*).
* **Nguyên tắc phân quyền:** Tuyệt đối không can thiệp hay chỉnh sửa các số liệu kinh doanh và dòng tiền phát sinh.
* Xem báo cáo thống kê độ chính xác của AI (*Precision, Recall, tỷ lệ chốt thực tế của nhóm Hot/Warm/Cold*) để đánh giá hiệu quả kỹ thuật/kinh doanh.

### 3.2. Giám đốc đại lý (`GENERAL_MANAGER`)
* Truy cập bảng điều khiển tổng thể toàn diện 3S:
  * Theo dõi doanh số bán xe, doanh thu mảng phụ tùng.
  * Giám sát tỷ lệ lấp đầy của 25 khoang dịch vụ.
  * Theo dõi tỷ lệ khách hàng mua xe quay lại bảo dưỡng định kỳ.
* Tra cứu vòng đời xuyên suốt của từng mã VIN nhằm kiểm soát tính minh bạch giữa các phòng ban.

### 3.3. Trưởng phòng kinh doanh (`SALES_MANAGER`)
* Không gian giám sát chuyên biệt dành riêng cho khối bán hàng.
* Theo dõi biểu đồ chuyển đổi của đội ngũ tư vấn viên (`CAR_SALES_STAFF`).
* Thực hiện tái phân bổ các khách hàng tiềm năng bị quá hạn chăm sóc.
* Phê duyệt các mức chiết khấu vượt hạn mức của nhân viên.
* Xử lý các ngoại lệ liên quan đến việc gia hạn hoặc hủy giữ xe theo quy trình.
* Xem báo cáo thống kê độ chính xác của AI (*Precision, Recall, tỷ lệ chốt thực tế của nhóm Hot/Warm/Cold*) để đánh giá hiệu quả kinh doanh.

---

## 4. Phân bổ Nền tảng Ứng dụng (Mobile App vs Web Portal)

| Nền tảng | Đối tượng / Vai trò sử dụng | Mục đích & Ngữ cảnh sử dụng |
| :--- | :--- | :--- |
| **Mobile App** | `TECHNICIAN`, `SERVICE_ADVISOR` | Thao tác nhanh trực tiếp ngoài bãi xe, tại khoang bảo dưỡng, cập nhật tiến độ tức thì. |
| **Linh hoạt cả Mobile App & Web Portal** | `CAR_SALES_STAFF` | Sử dụng Mobile App khi đi lái thử/tư vấn ngoài showroom; dùng Web Portal khi lập hợp đồng, bảng báo giá chi tiết tại bàn làm việc. |
| **Web Portal** | `FINANCE_CASHIER`, `SALES_MANAGER`, `GENERAL_MANAGER`, `SYSTEM_ADMIN` | Thao tác tập trung trên màn hình lớn để đối soát tài chính, quản trị hệ thống, duyệt chính sách và theo dõi Dashboard tổng thể. |