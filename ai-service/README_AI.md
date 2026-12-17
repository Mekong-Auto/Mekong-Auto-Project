# AI Service - Mekong Auto 3S

## 1. Tổng quan
AI Service thuộc vai trò SV09 – Data/AI của dự án Mekong Auto 3S. Mục tiêu chính là hỗ trợ Sales đánh giá lead tiềm năng theo độ khả năng chuyển đổi thành khách hàng mua xe, đồng thời chạy độc lập mà không phụ thuộc vào PostgreSQL hoặc backend Java.

Nền tảng hiện tại:
- Backend hệ thống: Java 21 + Spring Boot
- Database nghiệp vụ: PostgreSQL
- AI service: Python 3.12 + FastAPI + scikit-learn + pandas + joblib

Service này đang tập trung vào mô hình lead scoring để dự đoán khả năng convert và phân loại lead theo mức HOT / WARM / COLD.

## 2. Business rule quan trọng
- Target label chính là `converted`, dựa trên dữ liệu hợp đồng và thời gian ký kết (`signed_at`), không dựa trên `lead_status` như WON/LOST.
- `converted = 1` nếu lead có ít nhất một hợp đồng hợp lệ được ký.
- `converted = 0` nếu lead không có hợp đồng nào được ký.
- Không dùng dữ liệu sau khi ký hợp đồng làm feature khi chấm điểm lead.
- Không dùng `lead_id`, `customer_id` hoặc `signed_at` như feature huấn luyện.
- Tất cả feature phải là thông tin có sẵn tại thời điểm lead được chấm.

## 3. Dataset hiện tại
Dữ liệu mock đang được chuẩn hóa để sát với schema Sales thực tế và tránh các cột không tồn tại trong `03_sales.sql`.

Các file dữ liệu đang dùng:
- [data/processed/mock_leads.csv](data/processed/mock_leads.csv): bảng lead mock cho training và đánh giá
- [data/processed/mock_sales_contracts.csv](data/processed/mock_sales_contracts.csv): bảng hợp đồng mock để suy ra target `converted`
- [data/processed/model_comparison3.csv](data/processed/model_comparison3.csv): so sánh baseline đầu tiên
- [data/processed/model_comparison4.csv](data/processed/model_comparison4.csv): so sánh baseline sau khi thử Random Forest

Các field chính trong mock lead data bao gồm:
- `lead_id`
- `source`
- `interested_model_id`
- `budget_min`, `budget_max`
- `lead_status`
- `ai_score`, `ai_classification`
- `last_contact_date`, `next_follow_up_date`, `created_at`
- `days_since_last_contact`, `lead_age_days`, `has_test_drive`, `has_quotation`, ...

Lưu ý:
- Các cột không có thật trong schema Sales đã bị loại bỏ hoặc điều chỉnh để tương thích với tầng nghiệp vụ.
- Dữ liệu hiện là mock và đang dùng mục tiêu schema-aligned, không phải dữ liệu production.

## 4. Mô hình hiện tại
Mô hình đang hoạt động và được lưu tại:
- [models/lead_scoring_random_forest_pipeline.joblib](models/lead_scoring_random_forest_pipeline.joblib)

Model được build dưới dạng scikit-learn `Pipeline` đầy đủ, bao gồm preprocessing và mô hình phân loại. API sẽ load artifact này để thực hiện inference mà không cần database.

## 5. Cấu trúc AI service
- [app/main.py](app/main.py): FastAPI entry point, health check, và endpoint scoring
- [app/api/schemas.py](app/api/schemas.py): request/response schema cho API
- [app/services/lead_scoring_service.py](app/services/lead_scoring_service.py): validate input và thực hiện predict
- [app/config.py](app/config.py): đường dẫn mô hình và ngưỡng mức độ HOT/WARM/COLD
- [src/features/build_features.py](src/features/build_features.py): feature engineering
- [src/evaluation/final_evaluation.py](src/evaluation/final_evaluation.py): đánh giá cuối cùng và tuning
- [src/models/train_final_model.py](src/models/train_final_model.py): train mô hình cuối cùng và xuất artifact
- [tests/test_api.py](tests/test_api.py): regression tests cho API
- [requirements.txt](requirements.txt): dependency Python

## 6. Chạy local
### 6.1 Cài đặt môi trường
Khuyến nghị dùng Python 3.12 và môi trường `.venv312` đã chuẩn hóa cho project.

```bash
cd ai-service
python -m venv .venv312
.venv312\Scripts\activate
pip install -r requirements.txt
```

### 6.2 Train model
```bash
python src/models/train_final_model.py
```

### 6.3 Chạy API
```bash
uvicorn app.main:app --reload --reload-dir app --host 0.0.0.0 --port 8000
```

### 6.4 Kiểm thử
```bash
pytest -q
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


## 7. API hiện tại
Endpoint hoạt động hiện tại:

- GET `/` : health check
- POST `/api/ai/lead-score` : chấm điểm lead

Response mẫu trả về:
- `lead_id`
- `probability`
- `level` (`HOT`, `WARM`, `COLD`)
- `model_version`

## 8. Trạng thái thực tế
- AI service đã chạy độc lập thành công bằng FastAPI và không cần phụ thuộc vào Spring Boot / PostgreSQL để inference.
- Dữ liệu mock hiện tại đã được căn chỉnh với business schema, tránh thêm cột không có thật trong Sales.
- Mô hình đang ở trạng thái prototype/schema-aligned: có thể chạy, test, và dùng cho benchmarking nội bộ.
- Vẫn cần tiếp tục cải thiện class imbalance và threshold business tuning trước khi chốt production-grade model cho dữ liệu thật.

## 9. Ghi chú quan trọng
- Môi trường hoạt động chuẩn của project là `.venv312`, không phải `.venv` hoặc các môi trường clone khác.
- Khi chỉnh sửa schema nghiệp vụ, chỉ update dữ liệu hoặc feature dựa trên các field thật có sẵn trong `03_sales.sql`; không tự ý thêm cột mới vào bảng Sales.
- Tài liệu này được duy trì để phản ánh trạng thái thực tế của AI service sau khi chuẩn hóa lại dataset và API.

## 10. Tuần 9 — Kiểm thử, Docker và ổn định triển khai

### Kiểm thử

Chạy toàn bộ bộ test:

```bash
python -m pip check
python -m compileall -q app src tests
python -m pytest -q
```

Bộ test Week 9 bao gồm:

- request hợp lệ và score trong khoảng `0–1`
- level theo threshold `HOT_THRESHOLD`/`WARM_THRESHOLD`
- payload rỗng hoặc thiếu field
- sai kiểu dữ liệu
- `NaN`/`Infinity`
- category không tồn tại
- model file không tải được
- liveness/readiness
- tiền tố dữ liệu huấn luyện và inference dùng cùng pipeline

### Docker

Build và chạy AI service riêng:

```bash
docker build -t mekong-ai-service ./ai-service
docker run --rm -p 8000:8000 --name mekong-ai-service mekong-ai-service
```

Hoặc chạy trong Compose nhóm:

```bash
docker compose -f devops/docker/docker-compose.yml up -d --build ai-service
```

Endpoints:

- `GET /health/live`
- `GET /health/ready`
- `POST /api/ai/lead-score`
- `GET /docs`

### Biến môi trường

- `PORT`: cổng uvicorn, mặc định `8000`
- `MODEL_PATH`: đường dẫn model trong container
- `MODEL_VERSION`: phiên bản model
- `HOT_THRESHOLD`: ngưỡng HOT, mặc định `0.70`
- `WARM_THRESHOLD`: ngưỡng WARM, mặc định `0.40`
- `LOG_LEVEL`: mức log, mặc định `INFO`

### Tích hợp ASP.NET Core

Backend gọi endpoint:

```text
POST /api/ai/lead-score
Content-Type: application/json
```

Khuyến nghị timeout:

- Connect timeout: `2 giây`
- Read timeout: `5 giây`
- Retry tối đa: `1 lần`, chỉ retry khi timeout/5xx và là request an toàn

Fallback khi AI lỗi:

- Không ghi sai score hoặc temperature
- Ghi rõ AI unavailable trong log
- Trả lead response với giá trị mặc định nghiệp vụ hiện có hoặc đánh dấu cần xử lý thủ công

### Hiệu năng cơ bản

Chỉ ghi nhận kết quả đo trong môi trường local. Không dùng kết quả này để tuyên bố hiệu năng production.

### Checklist nghiệm thu

- [ ] `python -m pytest -q` đạt trạng thái pass
- [ ] Score nằm trong `0–1`
- [ ] Level khớp threshold cấu hình
- [ ] Payload sai type/thiếu field/category lạ bị reject
- [ ] Model missing trả lỗi rõ ràng
- [ ] `/health/live` trả `UP`
- [ ] `/health/ready` chỉ trả READY sau khi model load
- [ ] Docker image build thành công
- [ ] Container non-root và healthcheck hoạt động
- [ ] API Gateway route tới AI hoạt động
- [ ] ASP.NET Core timeout/fallback đã ghi log
- [ ] Không thay đổi schema Sales trong phạm vi AI
