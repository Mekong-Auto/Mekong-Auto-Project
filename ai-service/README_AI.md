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

- [ai-service/data/processed/lead_scoring_dataset.csv](ai-service/data/processed/mock_leads.csv)
- [ai-service/data/processed/data_dictionary.csv](ai-service/data/processed/mock_sales_contracts.csv)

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
- Hoàn tất Week 3: xây dựng baseline và mô hình Logistic Regression đầu tiên trên dataset mock đã được chuẩn hóa.
- Lưu bảng so sánh kết quả thực thi vào [ai-service/data/processed/model_comparison_week3.csv](ai-service/data/processed/model_comparison_week3.csv).
- Kết quả thực tế cho thấy dữ liệu hiện tại đang rất mất cân bằng, nên precision/recall/F1 đều bằng 0 dù accuracy cao.

## 10. Tiến độ theo ngày

### 2026-11-02
- Đọc và rà soát cấu trúc dự án AI service, chức năng chính và ràng buộc nghiệp vụ liên quan đến lead scoring.
- Kiểm tra sơ bộ dữ liệu mock và so sánh với schema Sales để phát hiện các cột không hợp lệ.
- Xác định nguyên nhân sai lệch là do dataset mock cũ còn sử dụng field không có trong `03_sales.sql`.

### 2026-11-03
- Cập nhật lại mock data cho `mock_leads.csv` theo đúng field của bảng `leads` trong schema Sales.
- Thêm mock data cho `mock_sales_contracts.csv` để hỗ trợ suy ra `converted` từ `signed_at`.
- Điều chỉnh logic xác định nhãn: `converted = lead_id.isin(contracts['lead_id'])` thay vì dựa trên cột giả lập.
- Rà soát lại các quy tắc business và chuẩn hóa mô tả trong README AI service.

### 2026-11-04
- Kiểm tra notebook EDA [ai-service/data/notebooks/01_eda.ipynb](ai-service/data/notebooks/01_eda.ipynb) sau khi cập nhật mock data.
- Xóa các tham chiếu stale như `customer_age`, `vehicle_price`, `test_drive_count`, `quotation_count`, ... không tồn tại trong schema hiện hành.
- Xác nhận dataset mock và notebook đều khớp với Sales schema chuẩn.
- Hoàn tất kiểm tra bảo đảm `converted` được suy ra từ `sales_contracts.signed_at`, không bị lệch bởi dữ liệu giả lập.

- Kết quả thực thi - 3:
  - DummyClassifier(strategy="most_frequent"): accuracy = 0.8, precision = 0.0, recall = 0.0, f1 = 0.0, roc_auc = 0.5
  - LogisticRegression: accuracy = 0.8, precision = 0.0, recall = 0.0, f1 = 0.0, roc_auc = 0.5161
- Bảng so sánh mô hình được lưu trong [ai-service/data/processed/model_comparison3.csv](ai-service/data/processed/model_comparison3.csv).
- Kết luận: dataset hiện tại rất mất cân bằng, vì vậy model dự đoán chủ yếu là class 0; đây là mốc đánh giá ban đầu để cải thiện ở các tuần tiếp theo.

### 2026-11-04 - Random Forest benchmark
- Xây dựng mô hình Random Forest theo cùng target, feature list và train/test split như - 3.
- Dùng `GridSearchCV` trên tập train với các cấu hình hợp lý của `n_estimators`, `max_depth`, `min_samples_split`.
- Không dùng test set để chọn hyperparameter; chỉ đánh giá mô hình tốt nhất trên test set sau khi tuning xong.
- Notebook - 4 được lưu tại [ai-service/notebooks/04_random_forest.ipynb](ai-service/notebooks/04_random_forest.ipynb).
- Kết quả thực tế từ code đã chạy:
  - RandomForestClassifier: accuracy = 0.7933, precision = 0.25, recall = 0.0167, f1 = 0.0313, roc_auc = 0.3910
- So sánh ba mô hình:
  - Majority Baseline: accuracy 0.8, precision 0.0, recall 0.0, f1 0.0, roc_auc 0.5
  - Logistic Regression: accuracy 0.8, precision 0.0, recall 0.0, f1 0.0, roc_auc 0.5161
  - Random Forest: accuracy 0.7933, precision 0.25, recall 0.0167, f1 0.0313, roc_auc 0.3910
- Kết luận: Random Forest không cho thấy lợi thế vượt trội trên dataset hiện tại; precision/recall/F1 vẫn thấp do dữ liệu bị mất cân bằng. Đây là dấu hiệu cho thấy cần cải thiện tỷ lệ positive và feature engineering ở tuần tiếp theo.
- Bảng so sánh đã được lưu ở [ai-service/data/processed/model_comparison4.csv](ai-service/data/processed/model_comparison4.csv).

## 11. Trạng thái hiện tại
- AI service đang ở trạng thái prototype schema-aligned và đã được điều chỉnh theo business rule chuẩn của dự án.
- Dữ liệu mock đang phù hợp với schema Sales và đã được dùng để tạo baseline, đánh giá ban đầu và notebook phân tích mô hình.
- Tuần 3 đã đạt được mốc: có baseline và mô hình Logistic Regression đầu tiên với kết quả thực thi từ code.
- Công việc tiếp theo: tăng cường tính cân bằng dữ liệu, thử nghiệm threshold và feature engineering, sau đó tích hợp pipeline ML vào API cho backend gọi inference.

### 2026-11-05 - 5: Feature Engineering và Pipeline
- Hoàn thiện quy trình chuẩn hóa từ raw lead data sang model-ready dataset.
- Rà soát các feature hiện có và loại bỏ các trường không biết được tại thời điểm chấm điểm, ví dụ `contract_id`, `deposit_paid`, `delivery_date` và các cột xuất hiện sau khi ký hợp đồng.
- Giữ nguyên định nghĩa target `converted` từ `sales_contracts.signed_at` và tách biệt dữ liệu đã biết lúc chấm lead với dữ liệu sau ký hợp đồng.
- Đề xuất và kiểm tra các feature có thể sinh từ dữ liệu hợp lệ như `budget_ratio`, `days_since_last_contact`, `lead_age_days`, `is_recent_contact`, `is_follow_up_soon`, `has_test_drive`, `has_quotation` khi các cột tương ứng tồn tại.
- Thêm guard cho chia cho 0, missing value, kiểu dữ liệu và extra fields trước khi tính toán feature mới.
- Xây dựng reusable pipeline với `ColumnTransformer`, `SimpleImputer`, `OneHotEncoder(handle_unknown='ignore')`, và `StandardScaler` cho feature số.
- Đảm bảo mọi preprocessing chỉ fit trên train; không fit toàn bộ dataset trước khi train/test split.
- Tạo file reusable cho training và prediction:
  - [ai-service/src/features/build_features.py](ai-service/src/features/build_features.py)
  - [ai-service/src/models/train_pipeline.py](ai-service/src/models/train_pipeline.py)
  - [ai-service/src/models/train.py](ai-service/src/models/train.py)
  - [ai-service/src/models/predict.py](ai-service/src/models/predict.py)
- So sánh trước/sau feature engineering bằng cùng quy trình đánh giá, với dữ liệu thực tế và không khẳng định hiệu quả nếu mô hình chưa chứng minh được lợi thế.
- Mục tiêu của tuần 5: chuẩn hóa quá trình feature engineering và pipeline deployment-ready, làm nền tảng cho các iteration tiếp theo về class imbalance và threshold tuning.

### 2026-11-05 - 6: Đánh giá cuối cùng và chọn model
- Kiểm tra toàn bộ quá trình train/test và xác nhận không có data leakage: tất cả feature đều phải biết được tại thời điểm chấm lead, không dùng `signed_at`, `contract_status`, `paid_amount`, `delivery_date` hay dữ liệu sau khi ký hợp đồng.
- Dùng `train_test_split(..., stratify=y)` để tách train/test 80/20, đồng thời giữ test set làm tập đánh giá cuối cùng.
- Với mô hình Random Forest, tuning bằng `GridSearchCV` chỉ được thực hiện trên tập train. Test set không dùng để chọn mô hình hay hyperparameter.
- Kết quả thực thi code tuần 6 cho thấy:
  - Majority Baseline: accuracy = 0.8000, precision = 0.0000, recall = 0.0000, f1 = 0.0000, roc_auc = 0.5000, confusion matrix = [[240, 0], [60, 0]]
  - Logistic Regression: accuracy = 0.8000, precision = 0.0000, recall = 0.0000, f1 = 0.0000, roc_auc = 0.4625, confusion matrix = [[240, 0], [60, 0]]
  - RandomForestClassifier: accuracy = 0.7967, precision = 0.0000, recall = 0.0000, f1 = 0.0000, roc_auc = 0.4138, confusion matrix = [[239, 1], [60, 0]]
- So với các metric nghiệp vụ, không mô hình nào hiện tại đạt được recall dương ở ngưỡng mặc định 0.5, nghĩa là chưa có model đủ tốt để deploy trực tiếp. Dữ liệu mock vẫn rất mất cân bằng nên accuracy cao không phản ánh thực lực phân loại lead.
- Dùng thêm time-based split để kiểm tra tính ổn định theo thời gian: Logistic Regression trên split theo thời gian cho accuracy = 0.7933, precision = 0.0000, recall = 0.0000, f1 = 0.0000, roc_auc = 0.5296, confusion matrix = [[238, 0], [62, 0]].
- Về phân tích nghiệp vụ, `false negative` có chi phí cao vì bỏ sót khách hàng tiềm năng, trong khi `false positive` làm lãng phí thời gian Sales trên lead không chất lượng. Do đó, `Recall` và `ROC-AUC` là hai metric quan trọng hơn `Accuracy` trong bối cảnh chăm sóc lead tiềm năng.
- Kết luận chọn model: hiện tại nên giữ `Logistic Regression` như mô hình nền để tiếp tục tối ưu vì nó dễ giải thích, ổn định và không bị thua rõ ràng so với Random Forest. Tuy nhiên, chưa chốt production model; cần thực hiện class imbalance handling, threshold tuning, và kiểm chứng trên dữ liệu thật/historical trước khi triển khai.
- Tài liệu báo cáo và notebook đánh giá cuối cùng: [ai-service/notebooks/05_evaluation.ipynb](ai-service/notebooks/05_evaluation.ipynb), [ai-service/model_evaluation_summary.md](ai-service/model_evaluation_summary.md).

### 2026-11-06 - Xử lý class imbalance và tuning threshold
- Tiếp tục chiến lược tối ưu hóa mô hình dựa trên thực tế dữ liệu mock đang mất cân bằng mạnh: tỷ lệ positive khoảng 20%, do đó threshold 0.5 không còn mang tính business-relevant.
- Thêm mô hình `LogisticRegression(class_weight="balanced")` và `RandomForestClassifier(class_weight="balanced")` để giảm thiên lệch do class 0 chiếm ưu thế.
- Thực hiện tuning ngưỡng dựa trên `StratifiedKFold` và `cross_val_predict` trên tập train-only, dùng F1 làm tiêu chí chọn ngưỡng thay vì mặc định 0.5.
- Kết quả thực thi ở phiên bản mới nhất cho thấy:
  - Majority Baseline: accuracy 0.8000, precision 0.0000, recall 0.0000, f1 0.0000, roc_auc 0.5000
  - Logistic Regression: accuracy 0.8000, precision 0.0000, recall 0.0000, f1 0.0000, roc_auc 0.4625
  - Logistic Regression (balanced): accuracy 0.3000, precision 0.1901, recall 0.7667, f1 0.3046, roc_auc 0.4660
  - RandomForestClassifier (balanced + tuned threshold): accuracy 0.2167, precision 0.1930, recall 0.9167, f1 0.3188, roc_auc 0.4138
  - Threshold tối ưu cho Logistic balanced là 0.40 với F1 0.3395 trên validation folds; threshold tối ưu cho Random Forest balanced là 0.10 với F1 0.3370.
- Kết luận bước hiện tại: sau khi xử lý class imbalance, mô hình tốt nhất theo F1 và threshold tuning trên validation-only là `RandomForestClassifier (balanced + tuned threshold)`, nhưng `Logistic Regression` vẫn là mô hình tham chiếu dễ giải thích, ổn định và tương tranh. Nếu cần chốt model tạm thời cho benchmark, Random Forest balanced với threshold 0.10 là lựa chọn theo số liệu hiện tại, nhưng vẫn cần kiểm thử thêm trên dữ liệu historical và kiểm tra business requirement trước khi deploy.
- File thực thi mới: [ai-service/src/evaluation/final_evaluation.py](ai-service/src/evaluation/final_evaluation.py).

### 2026-11-06 - 7: API độc lập FastAPI cho model đã chốt
- Tổ chức lại mã nguồn thành các phần rõ ràng:
  - training: [ai-service/src/models/train_final_model.py](ai-service/src/models/train_final_model.py)
  - model artifact: [ai-service/models](ai-service/models)
  - API schema: [ai-service/app/api/schemas.py](ai-service/app/api/schemas.py)
  - API service: [ai-service/app/services/lead_scoring_service.py](ai-service/app/services/lead_scoring_service.py)
  - endpoint: [ai-service/app/main.py](ai-service/app/main.py)
  - tests: [ai-service/tests/test_api.py](ai-service/tests/test_api.py)
- Mô hình đã chốt là `RandomForestClassifier` với `class_weight="balanced"`, lưu dưới dạng một `Pipeline` scikit-learn hoàn chỉnh bằng `joblib` để prediction dùng đúng đúng quy trình train.
- API độc lập chạy không cần PostgreSQL hay ASP.NET.
- Endpoint: `POST /api/ai/lead-score`
- Response trả về `lead_id`, `probability`, `level`, `model_version`.
- Threshold cho `HOT/WARM/COLD` được đặt trong cấu hình có thể chỉnh sửa, không phải ngưỡng tối ưu đã được chứng minh.
- Validation kiểm tra: input rỗng, missing values, category không hợp lệ, category chưa từng gặp trong train, và lỗi model loading.

### Hướng dẫn chạy local
```bash
cd ai-service
python -m venv .venv312
.venv312\Scripts\activate
pip install -r requirements.txt
python src/models/train_final_model.py
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Sau khi chạy, truy cập Swagger UI tại:
- http://localhost:8000/docs
- http://localhost:8000/redoc

### Ví dụ request mẫu
```json
{
  "lead_id": "LEAD-1001",
  "source": "Website",
  "interested_model_id": "Model-A",
  "budget_min": 600000000,
  "budget_max": 900000000,
  "lead_status": "Qualified",
  "ai_score": 82,
  "ai_classification": "High",
  "budget_ratio": 0.67,
  "days_since_last_contact": 4,
  "lead_age_days": 15,
  "days_to_next_follow_up": 2,
  "has_test_drive": 1,
  "has_quotation": 1,
  "is_recent_contact": 1,
  "is_follow_up_soon": 1
}
```

### Tiêu chí nghiệm thu cuối tuần
- Model được train và lưu thành pipeline duy nhất bằng `joblib`.
- API có endpoint `POST /api/ai/lead-score` và trả về `probability`, `level`, `model_version`.
- Input sai bị reject bằng HTTP 400/422.
- Chạy local độc lập trên dữ liệu mẫu mà không cần PostgreSQL hoặc ASP.NET.
- Unit test cơ bản cho health check, request hợp lệ và request không hợp lệ chạy thành công.
- Dữ liệu mock được dùng như công cụ kiểm thử, nhưng chưa tuyên bố hiệu quả thực tế trên dữ liệu thật.
