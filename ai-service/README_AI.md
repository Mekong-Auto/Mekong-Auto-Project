# AI Service - Mekong Auto 3S

## 1. Tổng quan
AI Service thuộc vai trò SV09 – Data/AI của dự án Mekong Auto 3S. Mục tiêu chính là xây dựng hệ thống lead scoring để dự đoán xác suất một lead chuyển đổi thành khách hàng mua xe, hỗ trợ nhân viên Sales ưu tiên chăm sóc các lead tiềm năng cao.

Nền tảng chính thức của dự án:
- Backend: Java 21 + Spring Boot 3.5.16
- Database: PostgreSQL
- AI/Data: Python 3.12 + scikit-learn 1.7.2 + FastAPI

## 2. Business rule quan trọng
- `converted` là nhãn mục tiêu, xác định theo `sales_contracts.signed_at`.
- `converted = 1` nếu lead có ít nhất một hợp đồng có `signed_at` hợp lệ.
- `converted = 0` nếu không có hợp đồng nào được ký.
- Không dùng `lead_status` như `WON`/`LOST` để tạo nhãn.
- Không dùng `signed_at` làm feature.
- Không dùng `lead_id` hoặc `customer_id` làm feature huấn luyện.
- Không dùng dữ liệu tương lai khi tạo feature.

## 3. Datasets hiện có
Thư mục dữ liệu đã được chuẩn hóa theo mô hình mock dataset phục vụ training:

- [ai-service/data/processed/lead_scoring_dataset.csv](ai-service/data/processed/lead_scoring_dataset.csv)
- [ai-service/data/processed/data_dictionary.csv](ai-service/data/processed/data_dictionary.csv)
- [ai-service/data/processed/contracts_evidence.csv](ai-service/data/processed/contracts_evidence.csv)

### Dataset chuẩn hóa hiện tại
Các cột chính trong file lead scoring dataset:
- `lead_id`
- `source`
- `interested_model_id`
- `created_at`
- `activity_count`
- `contact_count`
- `follow_up_count`
- `test_drive_count`
- `quotation_count`
- `days_since_last_contact`
- `converted`

Lưu ý:
- `budget_min` và `budget_max` đã bị loại bỏ vì không tồn tại trong schema Sales thực tế.
- `interested_model` đã đổi thành `interested_model_id` để phù hợp với bảng `leads` trong Sales schema.
- `lead_created_at` đã đổi thành `created_at` theo đúng tên trường trong schema.
- `test_drive_done` và `quote_sent` đã đổi thành `test_drive_count` và `quotation_count` để đồng nhất với định nghĩa feature.

## 4. Mục tiêu model
Mục tiêu của AI service là:
- dự đoán xác suất một lead sẽ chuyển đổi (`converted`)
- phân loại lead thành `Hot`, `Warm`, hoặc `Cold`
- hỗ trợ Sales ưu tiên xử lý lead có chất lượng cao

## 5. Quy trình phát triển đề xuất
1. Tiền xử lý dữ liệu mock theo business rule.
2. Chia train/test theo tỉ lệ 80/20, `stratify=y`.
3. So sánh baseline gồm:
   - DummyClassifier
   - Logistic Regression
   - Random Forest
4. Đánh giá bằng Accuracy, Precision, Recall, F1, ROC-AUC, Confusion Matrix.
5. Lưu pipeline đầy đủ bằng Joblib.
6. Tạo API để backend Spring Boot gọi inference.

## 6. Cấu trúc AI service
- [ai-service/app/main.py](ai-service/app/main.py): API FastAPI hiện tại
- [ai-service/tests/test_lead_scoring.py](ai-service/tests/test_lead_scoring.py): test cho endpoint scoring
- [ai-service/data](ai-service/data): dữ liệu raw/processed và notebook phân tích
- [ai-service/models](ai-service/models): mô hình được lưu
- [ai-service/requirements.txt](ai-service/requirements.txt): dependency Python

## 7. Chạy và kiểm thử
### Cài đặt môi trường
```bash
cd ai-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

### Chạy API
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Test nhanh
```bash
pytest -q
```

### Endpoint mẫu
- GET `/` : health check
- POST `/api/v1/ai/lead-scoring` : dự đoán lead score

## 8. Ghi chú hiện trạng
- Dữ liệu hiện tại là mock data, chưa phải dữ liệu production thực tế.
- Mô hình hiện tại vẫn đang ở dạng prototype heuristic và cần được thay bằng pipeline ML thực tế theo đúng business rule trong Context.
- File hợp đồng [ai-service/data/processed/contracts_evidence.csv](ai-service/data/processed/contracts_evidence.csv) được giữ riêng để đối chiếu nhãn và xác minh quy tắc `converted`.

## 9. Cập nhật mới nhất
- Chuẩn hóa tên cột dataset theo schema Sales và business rule.
- Loại bỏ các cột không tồn tại trong Sales schema.
- Giữ nguyên `converted` theo `signed_at` để đảm bảo tính nhất quán với định nghĩa nghiệp vụ của dự án.
