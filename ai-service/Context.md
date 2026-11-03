# PROJECT CONTEXT – MEKONG AUTO 3S
# DT16 – AI LEAD SCORING (SV09 DATA/AI)

Tài liệu này cung cấp bối cảnh dự án, công nghệ chính thức, database Sales, nghiệp vụ AI Lead Scoring và các quy tắc GitHub Copilot phải tuân thủ khi hỗ trợ phát triển repository.

---

# 1. TỔNG QUAN DỰ ÁN

- Tên dự án: Hệ thống quản lý đại lý ô tô 3S.
- Mã đề tài: DT16.
- Đơn vị: ZENTECH COMPANY.
- Khách hàng giả định: Mekong Auto, đại lý ô tô 3S tại Đồng Nai.
- Mô hình kinh doanh: Sales – Service – Spare Parts.

Quy mô nghiệp vụ:
- Khoảng 80 nhân viên.
- Bán khoảng 80 xe/tháng.
- Xưởng dịch vụ có 25 khoang sửa chữa, khoảng 1.200 lượt xe/tháng.
- Kho phụ tùng có khoảng 6.000 mã phụ tùng.

Hiện trạng:
- Quản lý khách hàng tiềm năng bằng Excel.
- Dữ liệu Sales, Service và Spare Parts chưa được liên kết xuyên suốt.
- Quy trình bảo hành còn thủ công.
- Chưa có lịch sử xe xuyên suốt theo VIN.
- Khách hàng có thể chuyển sang gara bên ngoài sau khi mua xe.

---

# 2. VAI TRÒ VÀ PHẠM VI CÔNG VIỆC

Vai trò: SV09 – Data/AI.

Chức năng phụ trách: AI Lead Scoring.

## Mục tiêu

Xây dựng mô hình Machine Learning để:
- Phân tích dữ liệu khách hàng tiềm năng (Lead).
- Dự đoán xác suất một Lead tiến tới ký hợp đồng mua xe.
- Hỗ trợ nhân viên Sales ưu tiên chăm sóc các Lead có tiềm năng cao.
- Trả về điểm số dự đoán và mức độ tiềm năng của Lead.

AI Lead Scoring là công cụ hỗ trợ ra quyết định. Điểm số không đảm bảo khách hàng chắc chắn sẽ ký hợp đồng.

## Phạm vi công việc

1. Phân tích database Sales và xác định nguồn dữ liệu.
2. Xây dựng dữ liệu giả lập khi chưa có dữ liệu thực tế.
3. Tiền xử lý và phân tích dữ liệu.
4. Xây dựng mô hình Machine Learning.
5. Đánh giá và lựa chọn mô hình.
6. Lưu mô hình.
7. Xây dựng cơ chế cung cấp dự đoán cho Backend.
8. Phối hợp Backend Java Spring Boot để tích hợp AI vào hệ thống Sales.

---

# 3. CÔNG NGHỆ CHÍNH THỨC CỦA DỰ ÁN

Các công nghệ đã được nhóm lựa chọn:

| Phân hệ | Công nghệ |
|---|---|
| Backend & Realtime | Java 21 LTS + Spring Boot 3.5.16 + Spring WebSocket |
| Database | PostgreSQL |
| Frontend Web | React 19.3.0 + TypeScript 5.9.3 |
| Mobile App | React Native 0.87.1 + React 19.2.3 |
| AI / Data | Python 3.12.10 + scikit-learn 1.7.2 |
| Integration & DevOps | Mockoon 9.0.0 / Spring Mock + Docker + GitHub Actions |

## 3.1. Công nghệ AI/Data

Sử dụng:
- Python 3.12.10.
- scikit-learn 1.7.2.
- pandas.
- NumPy.
- Joblib.
- FastAPI 

## 3.2. Công nghệ Backend

Backend chính thức:
- Java 21 LTS.
- Spring Boot 3.5.16.
- Spring WebSocket.

## 3.3. Database

Database chính thức hiện tại:
- PostgreSQL.

Lưu ý quan trọng:
- Schema SQL Sales được cung cấp ban đầu sử dụng cú pháp SQL Server/T-SQL.
- Cần chuyển đổi schema đó sang PostgreSQL trước khi triển khai trên database mới.
- Việc chuyển đổi phải giữ nguyên tên trường, quan hệ và ý nghĩa nghiệp vụ đã thống nhất.
- Không tự ý thay đổi nghiệp vụ chỉ vì thay đổi hệ quản trị cơ sở dữ liệu.

## 3.4. Công nghệ tích hợp AI

Phương án dự kiến:
- Java Spring Boot là Backend chính.
- Python là môi trường chạy mô hình AI.
- Backend Spring Boot gửi dữ liệu Lead đến AI Service.
- AI Service trả về xác suất và phân loại Lead.
- Backend chịu trách nhiệm xử lý nghiệp vụ và cập nhật database PostgreSQL.
---

# 4. DATABASE SALES

Database Sales được cung cấp với các bảng:

1. customers
2. leads
3. test_drive_appointments
4. sales_quotations
5. sales_contracts
6. vehicle_handovers
7. vin_reservations

Các bảng trên là cơ sở nghiệp vụ để thiết kế AI Lead Scoring.

## 4.1. customers

Các trường:
- customer_id
- user_id
- identity_number
- full_name
- phone
- email
- address
- created_at

Ý nghĩa:
- Lưu thông tin khách hàng.
- Có thể liên kết với Lead thông qua customer_id.

Không sử dụng thông tin định danh cá nhân như số điện thoại, email, số định danh làm feature huấn luyện.

## 4.2. leads

Đây là bảng quan trọng nhất của AI Lead Scoring.

Các trường:
- lead_id
- customer_id
- assigned_sales_staff_id
- source
- interested_model_id
- lead_status
- ai_score
- ai_classification
- last_contact_date
- next_follow_up_date
- created_at
- updated_at

Các giá trị lead_status:
- NEW
- CONTACTED
- TEST_DRIVEN
- NEGOTIATING
- WON
- LOST

Các trường AI:
- ai_score: DECIMAL(5,2), điểm AI trong khoảng 0–100.
- ai_classification: phân loại HOT, WARM hoặc COLD.

Quy tắc:
- lead_id là định danh của Lead.
- ai_score lưu điểm dự đoán.
- ai_classification lưu phân loại dự đoán.
- Không sử dụng lead_status làm feature trong MVP vì WON/LOST có thể chứa thông tin kết quả cuối cùng và gây Data Leakage.

## 4.3. test_drive_appointments

Các trường:
- appointment_id
- lead_id
- customer_id
- vehicle_inventory_id
- sales_staff_id
- appointment_date
- license_image_url
- status
- feedback_notes

Các trạng thái:
- SCHEDULED
- COMPLETED
- CANCELLED

Có thể sử dụng bảng này để tạo feature:
- test_drive_count.

Quy tắc dự kiến:
- Đếm các lượt lái thử COMPLETED.
- Chỉ tính lượt lái thử đã xảy ra tại hoặc trước scoring timestamp.
- Không tính sự kiện tương lai.

Cần xác nhận cách tính chính thức với Backend Sales.

## 4.4. sales_quotations

Các trường:
- quotation_id
- lead_id
- variant_id
- sales_staff_id
- base_price
- discount_amount
- registration_fee_estimated
- insurance_estimated
- total_amount
- requires_manager_approval
- approval_status

Các trạng thái:
- DRAFT
- PENDING
- APPROVED
- REJECTED

Có thể sử dụng để tạo:
- quotation_count.
- Các feature liên quan đến báo giá.
- Một số thông tin giá xe dự kiến.

Không mặc định rằng DRAFT là báo giá đã gửi cho khách hàng.

Cần thống nhất với Backend về các trạng thái được tính vào quotation_count.

## 4.5. sales_contracts

Bảng này được cập nhật để hỗ trợ liên kết Lead và xác định nhãn converted.

Các trường:
- contract_id
- contract_number
- lead_id
- customer_id
- vin
- sales_staff_id
- total_price
- paid_amount
- contract_status
- signed_at
- created_at

Hai trường quan trọng đã bổ sung:

**lead_id**
- Liên kết hợp đồng với Lead phát sinh hợp đồng.
- Tham chiếu leads.lead_id.
- Tránh việc chỉ liên kết gián tiếp bằng customer_id khi khách hàng có nhiều Lead.

**signed_at**
- Lưu thời điểm hợp đồng thực sự được ký.
- Là căn cứ xác định converted.

Các trạng thái contract_status hiện có:
- DRAFT
- DEPOSITED
- DISBURSED
- FULLY_PAID
- CANCELLED

Lưu ý:
- created_at không được mặc định là thời điểm ký.
- signed_at chỉ được sử dụng để xây dựng target label.
- Không sử dụng signed_at làm feature.
- Không dùng contract_status để ghi đè sự kiện ký hợp đồng đã được xác nhận bằng signed_at.

## 4.6. vehicle_handovers

Các trường:
- handover_id
- contract_id
- vin
- sales_staff_id
- handover_date
- odometer_reading
- checklist_result
- customer_signature_url
- status

Các trạng thái:
- DRAFT
- COMPLETED

Bảng này lưu thông tin bàn giao xe.

Không sử dụng thông tin bàn giao phát sinh sau scoring timestamp làm feature dự đoán khả năng ký hợp đồng.

## 4.7. vin_reservations

Các trường:
- reservation_id
- vin
- lead_id
- sales_staff_id
- approved_by_manager_id
- deposit_id
- hold_type
- status
- expires_at
- created_at

Các giá trị hold_type:
- PRE_ORDER_INCOMING
- STOCK_HOLD

Các giá trị status:
- PENDING_DEPOSIT
- LOCKED
- EXPIRED
- CANCELLED
- CONVERTED_CONTRACT

Bảng này có thể được sử dụng để phát triển feature mở rộng trong tương lai.

Chưa bắt buộc sử dụng trong MVP.

---

# 5. QUY TẮC NGHIỆP VỤ: converted

Đây là quy tắc quan trọng nhất của AI Lead Scoring.

Định nghĩa đã thống nhất:

converted = 1 nếu Lead có ít nhất một hợp đồng liên quan với signed_at hợp lệ, không NULL, chứng minh sự kiện ký hợp đồng thực sự đã xảy ra.

converted = 0 nếu không có hợp đồng liên quan nào xác nhận được sự kiện ký hợp đồng hợp lệ.

Các trường hợp:
1. Lead có ít nhất một hợp đồng với signed_at hợp lệ: converted = 1.
2. Lead không có hợp đồng đã ký: converted = 0.
3. Hợp đồng đã ký nhưng sau đó bị CANCELLED: vẫn converted = 1.
4. Lead có nhiều hợp đồng, chỉ cần một hợp đồng có signed_at hợp lệ thì converted = 1.
5. Không sử dụng contract_status để ghi đè sự kiện ký hợp đồng đã xác nhận bằng signed_at.

Ví dụ truy vấn PostgreSQL:

```sql
SELECT
    l.lead_id,
    CASE
        WHEN EXISTS (
            SELECT 1
            FROM sales_contracts sc
            WHERE sc.lead_id = l.lead_id
              AND sc.signed_at IS NOT NULL
        )
        THEN 1
        ELSE 0
    END AS converted
FROM leads l;
```

Lưu ý:
- Đây là nhãn "đã từng ký hợp đồng".
- Không phải "đã giao xe thành công".
- Không phải "hợp đồng không bị hủy".
- signed_at chỉ dùng để tạo target.
- Tuyệt đối không dùng signed_at làm feature.
- converted là y, không phải X.

Không được tự ý thay đổi định nghĩa này.

---

# 6. FEATURE CHO AI LEAD SCORING

## 6.1. Các feature có nguồn dữ liệu

| Feature | Nguồn | Trạng thái |
|---|---|---|
| source | leads.source | Có |
| interested_model_id | leads.interested_model_id | Có |
| test_drive_count | test_drive_appointments | Có thể tổng hợp |
| quotation_count | sales_quotations | Có thể tổng hợp |
| days_since_created | leads.created_at | Có |
| days_since_last_contact | leads.last_contact_date | Có |
| converted | sales_contracts.signed_at | Target |

## 6.2. Feature chưa có nguồn dữ liệu rõ ràng

| Feature | Vấn đề |
|---|---|
| budget | Chưa có trường ngân sách khách hàng |
| vehicle_price | Cần xác định bảng danh mục xe/phiên bản và nguồn giá |
| contact_count | Chưa có bảng lịch sử liên hệ riêng |
| customer_age | Chưa có trường tuổi/ngày sinh |
| installment_interest | Chưa có nguồn dữ liệu được xác nhận |

Không tự tạo truy vấn sử dụng những trường chưa tồn tại.

Không tự ý yêu cầu Backend thay đổi database khi chưa trao đổi.

## 6.3. Feature MVP đề xuất

- source.
- interested_model_id.
- test_drive_count.
- quotation_count.
- days_since_created.
- days_since_last_contact.

Target:
- converted.

Identifier:
- lead_id.

Lưu ý:
- lead_id không được đưa vào feature.
- customer_id không được đưa vào feature.
- Feature cuối cùng phải được xác nhận với Backend Sales.
- Có thể mở rộng sau khi có dữ liệu thực tế.

---

# 7. NGĂN CHẶN DATA LEAKAGE

Phải xác định scoring timestamp cho mỗi lần dự đoán.

Tất cả feature phải được tạo từ dữ liệu đã tồn tại tại hoặc trước scoring timestamp.

Ví dụ:

- days_since_created = scoring_timestamp - created_at.
- days_since_last_contact = scoring_timestamp - last_contact_date.
- test_drive_count chỉ đếm lượt lái thử COMPLETED trước hoặc tại scoring timestamp.
- quotation_count chỉ đếm báo giá hợp lệ trước hoặc tại scoring timestamp.

Không được sử dụng:
- converted.
- signed_at.
- contract_status phản ánh kết quả sau thời điểm chấm điểm.
- handover_date.
- Dữ liệu bàn giao phát sinh trong tương lai.
- lead_status cuối cùng như WON hoặc LOST.
- Hoạt động phát sinh sau scoring timestamp.
- ai_score cũ làm feature.
- lead_id và customer_id làm feature.

Không fit preprocessing trên toàn bộ dataset trước khi chia train/test.

Đối với missing values:
- Sử dụng SimpleImputer hoặc phương pháp phù hợp.
- Không tự động thay giá trị thiếu bằng 0 nếu chưa xem xét ý nghĩa nghiệp vụ.
- Ghi rõ quy tắc xử lý.

---

# 8. DATASET VÀ MOCK DATA

Hiện chưa có dữ liệu Sales thực tế được xác nhận để huấn luyện.

Giai đoạn đầu sẽ sử dụng mock data.

Yêu cầu:
- Tổng số: 1.000 Lead.
- converted = 1: 200.
- converted = 0: 800.

Tỷ lệ 20% chỉ là yêu cầu của mock dataset, không đại diện tỷ lệ chuyển đổi thực tế của Mekong Auto.

Tên file dự kiến:

mock_leads.csv

Các trường:
- lead_id.
- created_at.
- source.
- interested_model_id.
- test_drive_count.
- quotation_count.
- days_since_created.
- days_since_last_contact.
- converted.

Có thể bổ sung feature khác khi đã xác định được nguồn dữ liệu.

Nguyên tắc tạo mock data:
- Có logic nghiệp vụ hợp lý.
- Không tạo target hoàn toàn ngẫu nhiên.
- Không tạo target theo quy tắc quá hoàn hảo.
- Có missing values và biến thiên phù hợp.
- Không sử dụng signed_at hoặc converted làm feature.
- Ghi rõ giả định tạo dữ liệu.

Không trình bày mock data như dữ liệu thực tế.

---

# 9. MACHINE LEARNING

## 9.1. DummyClassifier

```python
DummyClassifier(strategy="most_frequent")
```

Mục đích:
- Baseline đơn giản.
- Làm mốc so sánh.

Với dataset 80% chưa chuyển đổi, DummyClassifier có thể đạt khoảng 80% Accuracy bằng cách luôn dự đoán lớp đa số.

Không đánh giá mô hình chỉ dựa trên Accuracy.

## 9.2. Logistic Regression

Mô hình Machine Learning baseline chính:
- Dễ giải thích.
- Phù hợp với bài toán phân loại nhị phân.
- Là mốc so sánh với mô hình phức tạp hơn.

## 9.3. Random Forest

Mô hình bổ sung:
- Có thể học các quan hệ phi tuyến.
- Hỗ trợ so sánh với Logistic Regression.

## 9.4. Tiền xử lý

Sử dụng:
- Pipeline.
- ColumnTransformer.
- SimpleImputer.
- StandardScaler khi cần.
- OneHotEncoder(handle_unknown="ignore").

Numeric:
- Imputation.
- Scaling khi phù hợp.

Categorical:
- Imputation.
- OneHotEncoder.

Chỉ fit preprocessing trên train.

## 9.5. Chia dữ liệu

Bắt đầu:
- Train: 80%.
- Test: 20%.
- stratify=y.
- random_state cố định.

Có thể bổ sung Cross-validation sau khi quy trình cơ bản hoạt động ổn định.

## 9.6. Metrics

Bắt buộc:
- Accuracy.
- Precision.
- Recall.
- F1-score.
- ROC-AUC.
- Confusion Matrix.

Cần:
- So sánh mô hình trên cùng tập dữ liệu.
- Phân tích False Positive.
- Phân tích False Negative.
- Xem xét threshold phù hợp nghiệp vụ.
- Không chọn mô hình chỉ vì Accuracy cao.
- Không khẳng định hiệu quả thực tế chỉ dựa trên mock data.

## 9.7. Lưu mô hình

Sử dụng Joblib.

Lưu toàn bộ pipeline gồm:
- Preprocessing.
- Model.

Không chỉ lưu estimator riêng lẻ.

---

# 10. TÍCH HỢP AI VỚI BACKEND SPRING BOOT

Backend chính thức:
- Java 21 LTS.
- Spring Boot 3.5.16.

AI Service:
- Python 3.12.10.
- scikit-learn 1.7.2.

Phương án kiến trúc dự kiến:

1. Frontend gửi yêu cầu đến Backend Spring Boot.
2. Spring Boot xử lý nghiệp vụ và lấy dữ liệu Lead cần thiết.
3. Spring Boot gửi dữ liệu đến AI Service.
4. AI Service thực hiện preprocessing và prediction.
5. AI Service trả về xác suất dự đoán.
6. Spring Boot nhận kết quả.
7. Spring Boot cập nhật ai_score và ai_classification trong PostgreSQL.
8. Frontend hiển thị kết quả.

Đây là hướng tích hợp đề xuất, cần kiểm tra kiến trúc thực tế của repository trước khi triển khai.

## 10.1. API dự kiến

Endpoint đề xuất:

POST /api/ai/lead-score

Ví dụ response:

```json
{
  "score": 0.87,
  "level": "HOT",
  "model_version": "lead-v1"
}
```

Quy ước:
- score là xác suất dự đoán converted=1, nằm trong khoảng 0–1.
- Ví dụ 0.87 tương đương xác suất dự đoán 87%.
- Khi ghi database, chuyển sang thang 0–100.
- ai_score = 87.00.
- ai_classification lưu HOT/WARM/COLD.

HOT/WARM/COLD:
- Ngưỡng chưa được chốt.
- Không tự ý đặt ngưỡng chính thức.
- Có thể dùng ngưỡng tạm trong quá trình phát triển nhưng phải ghi rõ là giả định.
- Cần thống nhất với Sales.

## 10.2. Yêu cầu API

- Validate request.
- Kiểm tra kiểu dữ liệu.
- Xử lý missing/invalid values.
- Load model an toàn.
- Xử lý trường hợp model chưa sẵn sàng.
- Trả response rõ ràng.
- Xử lý lỗi và timeout.
- Đảm bảo Backend và AI Service thống nhất request/response.

Không tự ý để AI Service truy cập database production.

---

# 11. NGUYÊN TẮC GITHUB COPILOT PHẢI TUÂN THỦ

Khi hỗ trợ repository Mekong-Auto-Project:

1. Kiểm tra cấu trúc thư mục và file hiện có trước khi sửa code.
2. Không tạo file, class hoặc function trùng lặp.
3. Chỉ triển khai nhiệm vụ hiện tại, không tự động làm toàn bộ roadmap.
4. Giải thích code bằng tiếng Việt, từng bước.
5. Sử dụng Python 3.12.10.
6. Sử dụng scikit-learn 1.7.2.
7. Sử dụng PostgreSQL làm database chính thức.
8. Backend chính thức là Java Spring Boot.
9. Không tự ý chuyển sang ASP.NET Core.
10. Không tự ý sử dụng SQL Server làm database chính.
12. Không tự ý thay đổi định nghĩa converted.
13. Không tự ý thay đổi feature schema nếu chưa có lý do và xác nhận.
14. Không tự ý thay đổi API contract.
15. Không tự ý thay đổi thang điểm 0–100 khi lưu database.
16. Không tự ý thay đổi ngưỡng HOT/WARM/COLD.
17. Không đưa target hoặc dữ liệu tương lai vào feature.
18. Không coi mock data là dữ liệu thực tế.
19. Không sử dụng trường database chưa tồn tại.
20. Không tự bịa quan hệ database.
22. Không tự ý chạy migration phá hủy dữ liệu.
23. Ưu tiên code dễ đọc và dễ bảo trì.
24. Giữ nguyên convention và dependencies hiện tại nếu có thể.
25. Khi thêm thư viện, giải thích lý do và cập nhật requirements.txt nếu phù hợp.
26. Hướng dẫn chạy và kiểm thử trên Windows/VS Code vào file README_AI.md .
27. Sau mỗi lần sửa code, phải cập nhật vào file README_AI.md với các thông tin:
    - File đã tạo/sửa.
    - Nội dung thay đổi.
    - Lý do thay đổi.
    - Cách chạy.
    - Cách kiểm thử.
28. Nếu thiếu thông tin nghiệp vụ, phải hỏi lại hoặc nêu giả định.
29. Ưu tiên triển khai từng phần nhỏ và kiểm tra sau mỗi bước.

---

# 14. TRẠNG THÁI DỰ ÁN

## Đã thống nhất

- Vai trò: SV09 Data/AI.
- Chức năng: AI Lead Scoring.
- Backend: Java 21 LTS + Spring Boot 3.5.16 + Spring WebSocket.
- Database: PostgreSQL.
- Frontend Web: React 19.3.0 + TypeScript 5.9.3.
- Mobile: React Native 0.87.1 + React 19.2.3.
- AI/Data: Python 3.12.10 + scikit-learn 1.7.2 + fastapi.
- Integration/DevOps: Mockoon 9.0.0 / Spring Mock + Docker + GitHub Actions.
- Bảng Sales: customers, leads, test_drive_appointments, sales_quotations, sales_contracts, vehicle_handovers, vin_reservations.
- converted được xác định dựa trên signed_at.
- ai_score lưu theo thang 0–100.
- ai_classification lưu HOT/WARM/COLD.
- Dataset ban đầu là mock data 1.000 Lead, gồm 200 converted=1 và 800 converted=0.

# NGUYÊN TẮC CỐT LÕI

Sử dụng PostgreSQL và Java Spring Boot theo công nghệ chính thức của dự án. Giữ nguyên nghiệp vụ Lead Scoring và định nghĩa converted dựa trên signed_at. Không dùng dữ liệu tương lai làm feature. Không tự giả định những trường chưa có. Kiểm tra repository trước khi sửa code. Phát triển từng bước, đánh giá mô hình trung thực và phối hợp với Backend Sales trước khi tích hợp thực tế.