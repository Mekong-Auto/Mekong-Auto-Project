# AI Service - Mekong Auto 3S

## 1. Tổng quan
AI Service thuộc vai trò **SV09 – Data/AI** của dự án Mekong Auto 3S. Mục tiêu chính là hỗ trợ Sales đánh giá Lead tiềm năng theo xác suất chuyển đổi thành hợp đồng mua xe (`0–1`, lưu DB theo thang `0–100`) và phân loại `HOT` / `WARM` / `COLD`, chạy độc lập mà không phụ thuộc vào PostgreSQL hay Backend Java để inference.

Nền tảng chính thức:
- **Backend hệ thống:** Java 21 LTS + Spring Boot 3.5.16 (`sales-service`)
- **Database nghiệp vụ:** PostgreSQL 17 (`mekong_sales`)
- **AI Service:** Python 3.12 + FastAPI + scikit-learn 1.7.2 + pandas + joblib

---

## 2. Business rule quan trọng
- Target label chính là `converted`, xác định **duy nhất từ `sales_contracts.signed_at IS NOT NULL`** (hợp đồng `DRAFT` chưa ký → `0`; hợp đồng đã ký rồi `CANCELLED` → vẫn là `1`).
- **Chống Data Leakage:** tuyệt đối không dùng `lead_status` (`WON`/`LOST`), `ai_score`, `ai_classification`, `signed_at`, `contract_status`, `lead_id`, `customer_id` làm feature huấn luyện hoặc suy luận.
- Tất cả feature phải là dữ liệu đã tồn tại tại hoặc trước `scoring_timestamp`.
- Dữ liệu thiếu (`budget_min`, `budget_max`, `days_since_last_contact`, `days_to_next_follow_up`, `lead_age_days`) được phép `null` và xử lý nhất quán bằng `SimpleImputer` bên trong scikit-learn `Pipeline`.

---

## 3. Dataset mock & Feature sạch (v2)
Dữ liệu mock được tạo lại có kiểm soát bởi [src/data/generate_mock_data.py](src/data/generate_mock_data.py) (`seed=42`, `1.500` Lead, `300` hợp đồng đã ký + `25` hợp đồng `DRAFT` chưa ký):
- [data/processed/mock_leads.csv](data/processed/mock_leads.csv): phủ đủ 7 nguồn Lead (`SHOWROOM`, `WEBSITE`, `FACEBOOK`, `REFERRAL`, `PHONE`, `EVENT`, `OTHER`), đủ 8 dòng xe (`1–8`), có `test_drive_count`, `quotation_count`, `scoring_timestamp`, và tỷ lệ giá trị thiếu thực tế ở ngân sách và ngày liên hệ.
- [data/processed/mock_sales_contracts.csv](data/processed/mock_sales_contracts.csv): dùng để suy nhãn `converted` theo `signed_at`.

12 feature đưa vào model (`MODEL_FEATURE_COLUMNS`):
- **Categorical:** `source` (`EVENT`, `FACEBOOK`, `OTHER`, `PHONE`, `REFERRAL`, `SHOWROOM`, `WEBSITE`), `interested_model_id` (`1`–`8`).
- **Numeric:** `budget_min`, `budget_max`, `budget_ratio`, `days_since_last_contact`, `lead_age_days`, `days_to_next_follow_up`, `has_test_drive`, `has_quotation`, `is_recent_contact`, `is_follow_up_soon`.

> **Lưu ý:** Dữ liệu hiện tại là **mock data**, không phải dữ liệu production thực tế của Mekong Auto. Xem chi tiết kết quả đo tại [model_evaluation_summary.md](model_evaluation_summary.md).

---

## 4. Mô hình & Cấu trúc AI Service
Mô hình mặc định được API load:
- [models/lead_scoring_random_forest_pipeline.joblib](models/lead_scoring_random_forest_pipeline.joblib) (`MODEL_VERSION=rf-clean-v2`)
- Mô hình tham chiếu: [models/lead_scoring_logistic_pipeline.joblib](models/lead_scoring_logistic_pipeline.joblib)

Cấu trúc mã nguồn:
- [app/main.py](app/main.py): FastAPI entry point, liveness/readiness, endpoint `POST /api/ai/lead-score` và legacy endpoint.
- [app/api/schemas.py](app/api/schemas.py): Request/Response schema v2 (tương thích ngược payload v1, bỏ qua field leakage cũ).
- [app/services/lead_scoring_service.py](app/services/lead_scoring_service.py): chuẩn hóa `source` (hỗ trợ cả `WEB_PORTAL`, `SHOWROOM_DIRECT`, `HOTLINE`, `FACEBOOK`), chuẩn hóa `interested_model_id` (`1`–`8`), tự tính feature dẫn xuất (`budget_ratio`, `is_recent_contact`, `is_follow_up_soon`, `has_test_drive`, `has_quotation`) và gọi `predict_proba`.
- [app/config.py](app/config.py): đường dẫn model, `MODEL_VERSION`, ngưỡng `HOT_THRESHOLD` (`0.70`), `WARM_THRESHOLD` (`0.40`).
- [src/data/generate_mock_data.py](src/data/generate_mock_data.py): tạo bộ dữ liệu mock sạch, không leakage.
- [src/features/build_features.py](src/features/build_features.py): tạo feature trước thời điểm chấm điểm và nhãn `converted` theo `signed_at`.
- [src/models/train_final_model.py](src/models/train_final_model.py): huấn luyện Random Forest Pipeline và lưu artifact.
- [src/models/train_pipeline.py](src/models/train_pipeline.py): huấn luyện Logistic Regression Pipeline tham chiếu.
- [src/evaluation/final_evaluation.py](src/evaluation/final_evaluation.py): so sánh baseline, Logistic Regression, Random Forest và time-based split.
- [notebooks/01_eda.ipynb](notebooks/01_eda.ipynb) → [notebooks/05_evaluation.ipynb](notebooks/05_evaluation.ipynb): bộ 5 notebook khám phá dữ liệu, baseline, huấn luyện Logistic Regression / Random Forest và tổng kết đánh giá đồng bộ 100% với pipeline `rf-clean-v2` (chạy trên dữ liệu mock).
- [tests/test_api.py](tests/test_api.py), [tests/test_week9.py](tests/test_week9.py), [tests/test_lead_scoring.py](tests/test_lead_scoring.py): bộ test hồi quy API & chống leakage.

---

## 5. Hướng dẫn chạy & kiểm thử trên Windows / VS Code
Môi trường Python chuẩn là `.venv312` (Python 3.12 + scikit-learn 1.7.2).

### 5.1 Cài đặt môi trường
```powershell
cd ai-service
python -m venv .venv312
.\.venv312\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 5.2 Tạo lại mock data, huấn luyện & đánh giá
```powershell
.\.venv312\Scripts\python.exe src\data\generate_mock_data.py
.\.venv312\Scripts\python.exe src\models\train_pipeline.py
.\.venv312\Scripts\python.exe src\models\train_final_model.py
.\.venv312\Scripts\python.exe src\evaluation\final_evaluation.py
```

### 5.3 Chạy API local
```powershell
.\.venv312\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --host 0.0.0.0 --port 8000
```
Swagger UI: `http://localhost:8000/docs`

### 5.4 Kiểm thử
```powershell
.\.venv312\Scripts\python.exe -m compileall -q app src tests
.\.venv312\Scripts\pytest.exe -q
```

---

## 6. API Contract (`POST /api/ai/lead-score`)

### Request v2 gọn (khuyến nghị khi tích hợp mới / Rescore)
```json
{
  "lead_id": "550e8400-e29b-41d4-a716-446655440000",
  "source": "FACEBOOK",
  "interested_model_id": "4",
  "budget_min": null,
  "budget_max": null,
  "days_since_last_contact": null,
  "lead_age_days": 0,
  "days_to_next_follow_up": null,
  "test_drive_count": 0,
  "quotation_count": 0
}
```
- **Tương thích ngược v1:** Backend `sales-service` bản hiện tại vẫn gửi được đầy đủ 16 field cũ (kể cả `lead_status`, `ai_score`, `ai_classification`, `budget_ratio`, `has_test_drive`, `has_quotation`, `is_recent_contact`, `is_follow_up_soon`). Các field leakage cũ bị bỏ qua hoàn toàn để không ảnh hưởng kết quả dự đoán.
- Hỗ trợ mọi `LeadSource` của Sales (`WEBSITE`, `WEB_PORTAL`, `SHOWROOM`, `SHOWROOM_DIRECT`, `PHONE`, `HOTLINE`, `FACEBOOK`, `EVENT`, `REFERRAL`, `OTHER`) và toàn bộ 8 dòng xe (`1`–`8`).

### Response thành công (`200 OK`)
```json
{
  "lead_id": "550e8400-e29b-41d4-a716-446655440000",
  "probability": 0.4215,
  "level": "WARM",
  "model_version": "rf-clean-v2",
  "segment": "Warm"
}
```

### Endpoints khác
- `GET /` : thông tin service & phiên bản model
- `GET /health/live` : liveness (`{"status": "UP"}`)
- `GET /health/ready` : readiness (`{"status": "READY", "model_version": ...}`)

### Biến môi trường
- `PORT`: cổng uvicorn, mặc định `8000`
- `MODEL_PATH`: đường dẫn model `.joblib`
- `MODEL_VERSION`: phiên bản model, mặc định `rf-clean-v2`
- `HOT_THRESHOLD`: ngưỡng HOT, mặc định `0.70` (giả định tạm, chờ chốt chính thức với Sales)
- `WARM_THRESHOLD`: ngưỡng WARM, mặc định `0.40` (giả định tạm, chờ chốt chính thức với Sales)
- `LOG_LEVEL`: mức log, mặc định `INFO`

---

## 7. Tích hợp với Backend Java Spring Boot (`sales-service`)
- Backend gọi `POST /api/ai/lead-score` ngoài DB transaction, quy đổi `probability` (`0–1`) sang `ai_score` (`0–100`) và lưu kèm `ai_scoring_status`, `ai_model_version`, `ai_scored_at`.
- Khuyến nghị cấu hình phía `sales-service`:
  - Timeout: 3–5 giây (hoặc theo thỏa thuận nhóm), có log cảnh báo khi lỗi/timeout (không log PII).
  - Fallback khi AI lỗi: không ghi nhầm kết quả thành điểm AI hợp lệ, giữ `ai_scoring_status` phản ánh đúng trạng thái (`UNAVAILABLE` / `INVALID_RESPONSE` / `UNSUPPORTED_INPUT`), và tách nhóm chưa chấm khỏi nhóm `COLD` trong bộ lọc/báo cáo Analytics.
  - Mở rộng `sales.ai-scoring.supported-model-ids` sang `1,2,3,4,5,6,7,8` và gửi trực tiếp `FACEBOOK`.

### Docker
```powershell
docker build -t mekong-ai-service ./ai-service
docker run --rm -p 8000:8000 --name mekong-ai-service mekong-ai-service
```

---

## 8. Nhật ký thay đổi gần nhất (20/12/2026 – Lead Scoring v2 sạch)
- **File đã tạo/sửa:**
  - Tạo mới: `src/data/generate_mock_data.py`
  - Sửa: `src/features/build_features.py`, `src/evaluation/final_evaluation.py`, `src/models/train_final_model.py`, `src/models/train_pipeline.py`, `src/models/predict.py`, `app/config.py`, `app/api/schemas.py`, `app/services/lead_scoring_service.py`, `app/main.py`, `.env.example`, `tests/test_api.py`, `tests/test_week9.py`, `model_evaluation_summary.md`, `README_AI.md`
  - Train lại: `data/processed/mock_leads.csv`, `data/processed/mock_sales_contracts.csv`, `models/lead_scoring_random_forest_pipeline.joblib`, `models/lead_scoring_logistic_pipeline.joblib`
- **Nội dung & Lý do thay đổi:**
  - Loại bỏ hoàn toàn Data Leakage (`lead_status`, `ai_score`, `ai_classification`, suy `has_quotation` từ `WON`) khỏi huấn luyện và suy luận.
  - Chuẩn hóa nhãn `converted` theo đúng `signed_at IS NOT NULL`.
  - Xóa cơ chế nhân bản dòng trước `train_test_split`, khai báo danh mục cố định cho đủ 7 nguồn Lead (gồm `FACEBOOK`) và 8 dòng xe (`1–8`).
  - Cho phép `budget_min`, `budget_max`, `days_since_last_contact`, `days_to_next_follow_up`, `lead_age_days` nhận `null` và tự tính feature dẫn xuất trong `ai-service`, đồng thời giữ tương thích ngược 100% với payload v1 của `sales-service`.
  - Sửa thông tin tích hợp trong `README_AI.md` từ ASP.NET Core sang Java Spring Boot (`sales-service`).
- **Cách chạy & kiểm thử:** xem Mục 5 ở trên (`pytest -q`).

### 21/12/2026 – Đồng bộ bộ 5 notebook với pipeline `rf-clean-v2` & dọn thư mục cũ
- **File đã sửa:** `notebooks/01_eda.ipynb`, `notebooks/02_baseline.ipynb`, `notebooks/03_logistic_regression.ipynb`, `notebooks/04_random_forest.ipynb`, `notebooks/05_evaluation.ipynb`, `data/processed/model_comparison3.csv`, `data/processed/model_comparison4.csv`, `README_AI.md`.
- **File đã xóa:** `processed/mock_leads.csv`, `processed/mock_sales_contracts.csv` (bản sao mock data cũ của `01_eda.ipynb` v1, không còn script/notebook nào sử dụng; dữ liệu chuẩn nằm tại `data/processed/`).
- **Nội dung & Lý do thay đổi:**
  - Cập nhật lại toàn bộ 5 notebook theo đúng quy tắc chống Data Leakage của `rf-clean-v2` (đọc dữ liệu chuẩn từ `data/processed/`, 12 feature sạch, nhãn `converted` theo `signed_at IS NOT NULL`, đủ 7 nguồn gồm `FACEBOOK` và 8 dòng xe `1–8`, dùng `SimpleImputer` + `StandardScaler` + `OneHotEncoder`, không ghi đè `.joblib` hoặc `mock_*.csv`).
  - Thực thi lại toàn bộ cell với output thực tế (stdout, bảng kết quả, biểu đồ) khớp hoàn toàn với [model_evaluation_summary.md](model_evaluation_summary.md) và cập nhật lại `model_comparison3.csv`, `model_comparison4.csv`.
  - Xóa thư mục trùng lặp `processed/` để tránh nhầm lẫn nguồn dữ liệu mock cũ/mới.
- **Cách chạy & kiểm thử:** mở từng notebook trong VS Code với kernel `.venv312` (Python 3.12) để chạy từ trên xuống dưới; chạy `.\.venv312\Scripts\pytest.exe tests/ -q` từ thư mục `ai-service/` (40/40 PASS).
