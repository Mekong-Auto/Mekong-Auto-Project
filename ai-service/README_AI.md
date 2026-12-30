# AI Service - Mekong Auto 3S

## 1. Tổng quan
AI Service thuộc vai trò **SV09 – Data/AI** của dự án Mekong Auto 3S. Mục tiêu chính là hỗ trợ Sales đánh giá Lead tiềm năng theo xác suất chuyển đổi thành hợp đồng mua xe (`0–1`, lưu DB theo thang `0–100`) và phân loại `HOT` / `WARM` / `COLD`, chạy độc lập mà không phụ thuộc vào PostgreSQL hay Backend Java để inference.

> **Phạm vi mở rộng của SV09:** Ngoài **AI Lead Scoring** (đã tích hợp vào `develop`), chức năng **AI Parts Assistant** (trợ lý AI tra cứu phụ tùng chỉ đọc qua tool calling) được phát triển song song trên nhánh `feature/ai-parts-assistant` (thay thế hướng dự báo nhu cầu phụ tùng cũ).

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
- [src/data/extract_sales_db.py](src/data/extract_sales_db.py): trích xuất dữ liệu **read-only point-in-time** từ PostgreSQL `mekong_sales` (không PII, không leakage, nhãn `converted` theo `signed_at IS NOT NULL`) cho tái huấn luyện offline.
- [src/features/build_features.py](src/features/build_features.py): tạo feature trước thời điểm chấm điểm và nhãn `converted` theo `signed_at` (giữ `NaN` khi lịch follow-up quá hạn hoặc liên hệ tương lai, khớp `LeadRescoringService.java`).
- [src/models/train.py](src/models/train.py): CLI huấn luyện thống nhất (`--model random_forest|logistic_regression`, `--source mock|csv|db`, `--calibrated`).
- [src/models/train_final_model.py](src/models/train_final_model.py): huấn luyện Random Forest Pipeline với GridSearchCV và lưu artifact mặc định.
- [src/models/train_pipeline.py](src/models/train_pipeline.py): xây dựng pipeline Logistic Regression / Random Forest hỗ trợ hiệu chuẩn xác suất (`CalibratedClassifierCV`).
- [src/models/predict.py](src/models/predict.py): tiện ích suy luận CLI dùng chung `MODEL_PATH` mặc định với API.
- [src/evaluation/evaluate.py](src/evaluation/evaluate.py) & [src/evaluation/final_evaluation.py](src/evaluation/final_evaluation.py): so sánh Majority Baseline, Rule-based Scorecard, Logistic Regression, Random Forest (gốc & Calibrated), bảng Calibration 5-bin và Time-based split.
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
- `POST /api/ai/lead-score/explain?top_k=5` : trả về xác suất, phân loại kèm `base_probability` và `top_factors` giải thích các yếu tố đóng góp chính (`positive`/`negative`/`neutral`)
- `POST /api/v1/ai/lead-scoring` : endpoint legacy heuristic (trả `model_version: "legacy-heuristic-v0"`)
- `GET /` : thông tin service & phiên bản model
- `GET /health/live` : liveness (`{"status": "UP"}`)
- `GET /health/ready` : readiness (`{"status": "READY", "model_version": ...}`)

### Biến môi trường
- `PORT`: cổng uvicorn, mặc định `8000`
- `MODEL_PATH`: đường dẫn model `.joblib`
- `MODEL_VERSION`: phiên bản model, mặc định `rf-clean-v2`
- `HOT_THRESHOLD`: ngưỡng HOT, mặc định `0.70` (giả định tạm cho `rf-clean-v2`, xem đề xuất ngưỡng sau hiệu chuẩn trong [model_evaluation_summary.md](model_evaluation_summary.md))
- `WARM_THRESHOLD`: ngưỡng WARM, mặc định `0.40` (bắt buộc `<= HOT_THRESHOLD`)
- `AI_INTERNAL_API_KEY`: khóa xác thực nội bộ tùy chọn qua header `X-AI-Api-Key` (bỏ trống = tắt để tương thích local/Docker hiện tại; khi bật sẽ bắt buộc cho toàn bộ endpoint chấm điểm/giải thích)
- `SALES_DB_DSN`: chuỗi kết nối PostgreSQL `mekong_sales` chỉ dùng cho script tái huấn luyện offline (`src/data/extract_sales_db.py` / `src/models/train.py --source db`), tuyệt đối không dùng trong runtime API
- `LOG_LEVEL`: mức log, mặc định `INFO` (ghi structured `ai_prediction_audit` không chứa PII phục vụ đối soát drift)

---

## 7. Luồng tích hợp End-to-End với `sales-service`
```text
Staff Portal (FE) ─▶ API Gateway (:8080) ─▶ sales-service (:8082) ─(HTTP POST ngoài DB TX)─▶ ai-service (:8000)
                                                                                              POST /api/ai/lead-score
```
- **5 điểm kích hoạt chấm điểm từ `sales-service`:**
  1. **Tạo Lead mới (`POST /api/v1/sales/leads`):** gọi `LeadScoringClient.scoreNew(...)` ngoài DB transaction trước khi INSERT (`lead_age_days=0`, ngày liên hệ/follow-up `null`, `has_test_drive=0`, `has_quotation=0`).
  2. **Sửa Lead (`PATCH /api/v1/sales/leads/{id}`):** tự động rescore khi đổi ít nhất 1 trong 4 trường `budgetMin`, `budgetMax`, `interestedModelId`, `source`.
  3. **Ghi nhận hoạt động chăm sóc Lead (`LeadActivityService`):** cập nhật `lastContactDate`/`nextFollowUpDate` rồi rescore.
  4. **Hoàn tất lái thử (`TestDriveStatus.COMPLETED`):** rescore với `has_test_drive = 1`.
  5. **Tạo báo giá (`QuotationService`):** rescore với `has_quotation = 1`.
  - *(Đổi trạng thái Lead, phân công Sales, chuyển Customer hoặc chỉ sửa `priority`/`contact*` không kích hoạt rescore.)*
- **Cơ chế an toàn & cấu hình mặc định phía `sales-service`:**
  - Chỉ gửi feature sạch (không gửi PII, không gửi `lead_status`/`ai_score`/`ai_classification`); `supported-model-ids=1,2,3,4,5,6,7,8`, `connect-timeout-ms=500`, `read-timeout-ms=3000`, tắt redirect, không retry.
  - Quy đổi `probability` (`0–1`) → `ai_score` (`0–100`, 2 chữ số thập phân) và lưu `ai_scoring_status` (`SCORED`, `UNAVAILABLE`, `UNSUPPORTED_INPUT`, `INVALID_RESPONSE`, `DISABLED`, `INSUFFICIENT_DATA`).
  - Rescore (`LeadRescoringService`) chạy 3 bước `TX1 (read snapshot) → HTTP AI → TX2 (lockById)`: tự hủy response cũ/về trễ (stale/out-of-order), giữ nguyên điểm hợp lệ cũ khi AI lỗi, và gửi `days_to_next_follow_up = null` nếu lịch hẹn đã quá hạn.

### Docker
```powershell
docker build -t mekong-ai-service ./ai-service
docker run --rm -p 8000:8000 --name mekong-ai-service mekong-ai-service
```

---

## 8. Hướng dẫn kiểm thử chức năng Lead Scoring

### 8.1 Unit & API test trong `ai-service` (không cần DB/Java)
```powershell
cd ai-service
.\.venv312\Scripts\python.exe -m compileall -q app src tests
.\.venv312\Scripts\pytest.exe tests/ -q
```
Kỳ vọng: **80 passed** (phủ health/readiness, 7 nguồn gồm `FACEBOOK`, 8 dòng xe `1–8`, trường hợp thiếu budget/dates `null`, chống leakage, giải thích dự đoán `/explain`, khóa nội bộ `X-AI-Api-Key`, trích xuất SQL read-only không PII, validation chặt biên/legacy và mã lỗi `400`/`401`/`422`).

### 8.2 Test tay local với PowerShell
Khởi động `ai-service` theo Mục 5.3 (cổng `8000`), sau đó chạy ở terminal khác:
```powershell
# 1. Health & Readiness (kỳ vọng model_version = rf-clean-v2)
Invoke-RestMethod -Uri "http://127.0.0.1:8000/health/ready"

# 2. Lead mới: FACEBOOK + Model 8 + thiếu budget/dates (200 OK, COLD)
$cold = '{"lead_id":"550e8400-e29b-41d4-a716-446655440001","source":"FACEBOOK","interested_model_id":"8","budget_min":null,"budget_max":null,"days_since_last_contact":null,"lead_age_days":0,"days_to_next_follow_up":null,"has_test_drive":0,"has_quotation":0}'
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/ai/lead-score" -ContentType "application/json" -Body $cold

# 3. Rescore Lead nóng: SHOWROOM + lái thử + báo giá + liên hệ gần (200 OK, HOT >= 0.70)
$hot = '{"lead_id":"550e8400-e29b-41d4-a716-446655440002","source":"SHOWROOM","interested_model_id":"1","budget_min":950000000,"budget_max":1100000000,"days_since_last_contact":1,"lead_age_days":4,"days_to_next_follow_up":1,"has_test_drive":1,"has_quotation":1}'
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/ai/lead-score" -ContentType "application/json" -Body $hot

# 4. Negative check: budget_min > budget_max (422) & nguồn lạ (400)
try { Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/ai/lead-score" -ContentType "application/json" -Body '{"lead_id":"L-ERR","source":"WEBSITE","interested_model_id":"1","budget_min":900,"budget_max":500}' } catch { $_.Exception.Response.StatusCode.value__ }
try { Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/ai/lead-score" -ContentType "application/json" -Body '{"lead_id":"L-ERR","source":"TIKTOK","interested_model_id":"1"}' } catch { $_.Exception.Response.StatusCode.value__ }
```
*(Gửi thêm `"lead_status":"WON","ai_score":99,"ai_classification":"HOT"` vào payload ca #2 phải cho ra xác suất giống hệt — chứng minh không bị leakage.)*

### 8.3 Bộ Postman Collection có sẵn
Import thư mục `../postman/collections/MekongAuto_AI_LeadScoring/` và chạy lần lượt 11 request (`1.1` → `1.11`): health/readiness (`rf-clean-v2`), HOT/COLD, regression `BUG_AI_01/02/03`, negative `400/422`, v2 nullable + `FACEBOOK` + Model 8 và rescore đầy đủ.

### 8.4 Kiểm thử tích hợp với `sales-service`
- **Unit/Integration test phía Sales (mock AI HTTP):**
  ```powershell
  mvn -B -f backend/pom.xml -pl sales-service -am test "-Dtest=LeadScoringClientTest,LeadScoringConfigTest,LeadRescoringServiceTest,LeadServiceTest,LeadControllerIntegrationTest"
  ```
- **Smoke E2E sống (`sales-service` ↔ `ai-service`):** bật `SALES_AI_SCORING_ENABLED=true`, trỏ `AI_SERVICE_URL` về `ai-service:8000` (hoặc `localhost:8000`), kiểm tra đủ 3 kịch bản:
  1. Tạo Lead `FACEBOOK` + dòng xe `4–8` + trống ngân sách → lưu `aiScoringStatus=SCORED`, `aiModelVersion=rf-clean-v2`.
  2. Sửa `budgetMin`/`budgetMax`/`source`/`interestedModelId`, ghi activity, tạo báo giá hoặc hoàn tất lái thử → `aiScore` và `aiScoredAt` tự cập nhật.
  3. Tắt `ai-service` → tạo Lead mới lưu `aiScoringStatus=UNAVAILABLE`; sửa Lead đã có điểm thì **giữ nguyên điểm cũ**, không ghi đè về `0.00`.
