# Tổng kết đánh giá mô hình Lead Scoring (v2 – Không Data Leakage & Kiểm định Hiệu chuẩn)

## 1. Mục tiêu & Nguyên tắc
Đánh giá được thực hiện theo đúng quy tắc chống Data Leakage của dự án Mekong Auto 3S:
- Chia train/test một lần duy nhất (`80/20`, `stratify=y`, `random_state=42`).
- Toàn bộ preprocessing (`SimpleImputer`, `StandardScaler`, `OneHotEncoder`), tuning và 5-fold CV chỉ fit trên tập train.
- Không nhân bản mẫu trước khi chia train/test; `OneHotEncoder` khai báo danh mục cố định cho đủ **7 nguồn Lead** (gồm `FACEBOOK`) và **8 dòng xe (`1–8`)**.
- Nhãn `converted` được suy ra **duy nhất từ `sales_contracts.signed_at IS NOT NULL`** (hợp đồng `DRAFT` chưa ký là `0`; hợp đồng đã ký rồi `CANCELLED` vẫn là `1`).
- Xử lý ngày quá hạn nhất quán giữa train và production: `next_follow_up_date < scoring_timestamp` và `last_contact_date > scoring_timestamp` đều giữ `NaN` (`is_follow_up_soon = 0`, `is_recent_contact = 0`), khớp với `LeadRescoringService.java`.

## 2. Kiểm tra Data Leakage
12 feature sạch đầu vào (đều biết tại/trước `scoring_timestamp`):
- **Categorical:** `source`, `interested_model_id`.
- **Numeric:** `budget_min`, `budget_max`, `budget_ratio`, `days_since_last_contact`, `lead_age_days`, `days_to_next_follow_up`, `has_test_drive`, `has_quotation`, `is_recent_contact`, `is_follow_up_soon`.

Các cột bị **loại bỏ hoàn toàn** khỏi cả trích xuất SQL (`src/data/extract_sales_db.py`), huấn luyện và inference:
- `lead_status`, `ai_score`, `ai_classification` (tránh vòng lặp/leakage `WON`/`LOST`).
- `signed_at`, `contract_status`, `paid_amount`, `handover_date`, `lead_id`, `customer_id`, `assigned_sales_staff_id`, và toàn bộ PII (`contact_full_name`, `contact_phone`, `contact_email`, `contact_address`).

## 3. So sánh mô hình trên tập test giữ lại (`n = 300`, `base_rate = 0.2000`)

> **Lưu ý trung thực:** Toàn bộ số liệu dưới đây đo trên **dữ liệu mock** (`1.500` Lead, `300` hợp đồng đã ký + `25` hợp đồng `DRAFT` chưa ký) sinh bởi [src/data/generate_mock_data.py](src/data/generate_mock_data.py), KHÔNG đại diện cho hiệu quả production trên dữ liệu thực tế của Mekong Auto.

| Mô hình | Thr | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC | Brier | Log-Loss | Mean Prob |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Majority Baseline | 0.50 | 0.8000 | 0.0000 | 0.0000 | 0.0000 | 0.5000 | 0.2000 | 0.2000 | 6.9078 | 0.0000 |
| Rule-based Scorecard (non-ML) | 0.50 | 0.6367 | 0.3419 | 0.8833 | 0.4930 | 0.7795 | 0.4371 | 0.2211 | 0.6390 | 0.4904 |
| Logistic Regression (default) | 0.50 | 0.8000 | 0.5000 | 0.2000 | 0.2857 | 0.7703 | 0.4320 | 0.1391 | 0.4280 | 0.1997 |
| Logistic Regression (`balanced`) | 0.50 | 0.6900 | 0.3659 | 0.7500 | 0.4918 | 0.7695 | 0.4331 | 0.1940 | 0.5717 | 0.4192 |
| **Logistic Regression (`balanced` + Calibrated sigmoid)** | **0.20** | 0.6767 | 0.3588 | 0.7833 | **0.4921** | **0.7688** | 0.4306 | **0.1380** | **0.4266** | **0.1988** |
| Random Forest (`balanced`, tuned CV) | 0.45 | 0.6733 | 0.3362 | 0.6500 | 0.4432 | 0.7496 | 0.4151 | 0.1761 | 0.5260 | 0.3846 |
| **Random Forest (`balanced` + Calibrated sigmoid)** | **0.25** | 0.7100 | 0.3689 | 0.6333 | 0.4663 | 0.7522 | 0.4188 | **0.1405** | **0.4344** | **0.2078** |

### So sánh theo thứ tự thời gian (Time-based Split 80/20 theo `created_at`)

| Mô hình | Thr | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC | Brier | Log-Loss | Mean Prob |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Logistic Regression (`balanced` + Calibrated sigmoid) | 0.25 | 0.7367 | 0.3913 | 0.6102 | 0.4768 | 0.7828 | 0.4275 | **0.1342** | **0.4144** | **0.1943** |
| Random Forest (`balanced`) | 0.50 | 0.7800 | 0.4557 | 0.6102 | **0.5217** | **0.8120** | **0.5271** | 0.1573 | 0.4855 | 0.3692 |

### Khoảng tin cậy 95% Bootstrap (`n_bootstrap = 1.000`, tập test `n = 300`)

| Mô hình | ROC-AUC (95% CI) | PR-AUC (95% CI) | Brier Score (95% CI) |
|---|---:|---:|---:|
| Rule-based Scorecard (non-ML) | `0.7795 [0.7181, 0.8351]` | `0.4371 [0.3242, 0.5693]` | `0.2211 [0.2025, 0.2418]` |
| **Logistic Regression (`balanced` + Calibrated)** | `0.7688 [0.7033, 0.8300]` | `0.4306 [0.3164, 0.5606]` | **`0.1380 [0.1128, 0.1626]`** |
| Random Forest (`balanced`, tuned CV) | `0.7496 [0.6875, 0.8109]` | `0.4151 [0.3085, 0.5426]` | `0.1761 [0.1602, 0.1930]` |
| **Random Forest (`balanced` + Calibrated)** | `0.7522 [0.6889, 0.8144]` | `0.4188 [0.3103, 0.5472]` | **`0.1405 [0.1156, 0.1641]`** |

- **Kết luận thống kê:** Trên `n = 300`, khoảng tin cậy 95% của ROC-AUC/PR-AUC giữa Scorecard và các mô hình ML **chồng lấn**, nên chênh lệch xếp hạng `0.01–0.03` chưa có ý nghĩa thống kê. Ngược lại, trên **Brier Score**, khoảng tin cậy của ML hiệu chuẩn (`[0.1128, 0.1641]`) **tách biệt hoàn toàn** so với Rule-based Scorecard (`[0.2025, 0.2418]`), chứng minh ưu thế hiệu chuẩn xác suất ở mức tin cậy `> 95%`.

## 3.5. Thực nghiệm trích xuất & kiểm thử pipeline trực tiếp trên PostgreSQL `mekong_sales` Docker thật

Đã thực thi truy vấn chỉ đọc `SALES_LEAD_SNAPSHOT_SQL` trong [src/data/extract_sales_db.py](src/data/extract_sales_db.py) (`BEGIN READ ONLY`) trực tiếp trên container `mekong-postgres-17` (`mekong_sales`, sau khi áp đủ migration đến `054`):
- **Quy mô trích xuất:** `1.000` Lead, `200` hợp đồng đã ký (`base_rate = 0.2000`), `0` PII.
- **Phát hiện chất lượng dữ liệu seed (`03_sales.sql`) từ lần chạy thực tế:**
  1. `sales_contracts.signed_at` trong bộ seed cố định ở tháng 4/2026 trong khi `leads.created_at` sinh theo mốc `NOW()` → đã bổ sung `GREATEST(l.created_at, ...)` trong `SALES_LEAD_SNAPSHOT_SQL` để chống âm `lead_age_days`.
  2. Dữ liệu seed `03_sales.sql` có phân bố nhân tạo: chỉ có `3` dòng xe (`1–3`, thiếu `4–8`), chỉ `1/1000` ca lái thử (`test_drive_count > 0`), và `201/1000` báo giá (`quotation_count > 0`) khớp gần `1:1` với `200` Lead đã ký hợp đồng.
  3. Hệ quả đo thực nghiệm trên tập giữ lại `n = 200` từ seed DB: cả LR Calibrated (`Brier = 0.0003`) và RF (`Brier = 0.0010`) đều đạt `ROC-AUC = 1.0000 [1.0000, 1.0000]` (Rule-based đạt `0.8888 [0.8431, 0.9344]`).
- **Quyết định kỹ thuật:** Vì `ROC-AUC = 1.0000` trên seed DB là do tương quan nhân tạo `has_quotation ≈ converted` và thiếu dòng xe `4–8`, **tuyệt đối không thay artifact production `rf-clean-v2` bằng model huấn luyện trên seed DB `03_sales.sql`**. Pipeline `extract_sales_db.py` + `train.py --source db --calibrated` đã được xác minh chạy thật thành công và sẵn sàng tái huấn luyện khi đại lý tích lũy dữ liệu vận hành thực tế.

## 4. Phân tích Hiệu chuẩn xác suất (Calibration) & So sánh với Rule-based Scorecard

### 4.1. Ảnh hưởng của `class_weight="balanced"` lên xác suất dự đoán
Khi bật `class_weight="balanced"` trên tập có tỷ lệ chuyển đổi thật `20%`, xác suất thô bị đẩy cao gấp ~2 lần (`mean_prob = 0.38–0.42`, `Brier = 0.176–0.194`). Sau khi hiệu chuẩn bằng `CalibratedClassifierCV(cv=5, method="sigmoid")`, `mean_prob` hội tụ sát `0.199–0.208` và `Brier Score` giảm gần `29%`:

| Khoảng xác suất | Uncalibrated LR (Dự đoán / Thực tế) | **Calibrated LR (Dự đoán / Thực tế)** | Uncalibrated RF (Dự đoán / Thực tế) | **Calibrated RF (Dự đoán / Thực tế)** |
|---|---:|---:|---:|---:|
| `[0.0, 0.2)` | 0.1174 / 0.0411 (`n=73`) | **0.0930 / 0.0769** (`n=169`) | 0.1349 / 0.0169 (`n=59`) | **0.0929 / 0.0983** (`n=173`) |
| `[0.2, 0.4)` | 0.2915 / 0.0759 (`n=79`) | **0.2622 / 0.3085** (`n=94`) | 0.3070 / 0.1313 (`n=99`) | **0.2909 / 0.2771** (`n=83`) |
| `[0.4, 0.6)` | 0.5120 / 0.3380 (`n=71`) | **0.4754 / 0.4286** (`n=28`) | 0.4964 / 0.2692 (`n=104`) | **0.4786 / 0.4211** (`n=38`) |
| `[0.6, 0.8)` | 0.6876 / 0.2549 (`n=51`) | **0.6627 / 0.6667** (`n=9`) | 0.6649 / 0.4595 (`n=37`) | **0.6587 / 0.6667** (`n=6`) |
| `[0.8, 1.0]` | 0.8750 / 0.5385 (`n=26`) | — (`n=0`) | 0.8180 / 1.0000 (`n=1`) | — (`n=0`) |

### 4.2. Vì sao cần ML thay vì chỉ dùng Rule-based Scorecard?
- Trên mock data (vốn sinh theo quy tắc tuyến tính biết trước), Rule-based Scorecard đạt xếp hạng tốt (`ROC-AUC = 0.7795`) nhưng **hiệu chuẩn xác suất rất kém** (`Brier = 0.2211` — tệ hơn cả Majority Baseline `0.2000`; `Log-Loss = 0.6390`; `mean_prob = 0.4904` vs thực tế `0.2000`).
- Quan trọng hơn, Rule-based Scorecard dùng trọng số cứng không thể tự học khi hành vi khách hàng, giá xe, mùa vụ hoặc kênh marketing thay đổi trên dữ liệu PostgreSQL thật. Pipeline ML + `extract_sales_db.py` + `train.py --source db --calibrated` cho phép tái huấn luyện định kỳ trực tiếp từ dữ liệu ký hợp đồng thật.

## 5. Quyết định kỹ thuật triển khai & Lộ trình chuyển sang mô hình đã hiệu chuẩn
1. **Artifact mặc định hiện hành (`rf-clean-v2`, `HOT >= 0.70`, `WARM >= 0.40`):**
   - Giữ `models/lead_scoring_random_forest_pipeline.joblib` (Random Forest `balanced`, vượt trội trên time-based split với `ROC-AUC = 0.8120`, `PR-AUC = 0.5271`, `F1 = 0.5217`) làm mặc định API để **giữ nguyên hợp đồng v2 đã nghiệm thu với `sales-service` (PR #217/#218), Docker Compose và bộ 11 test Postman** theo quy ước không tự đổi ngưỡng `HOT/WARM/COLD` khi chưa chốt lại với Sales.
   - Trên thang điểm `rf-clean-v2` với `0.70 / 0.40`, phân bố trên `1.500` Lead ở mức hợp lý cho vận hành Sales (`HOT: 83`, `WARM: 580`, `COLD: 837`).
2. **Ứng viên khi triển khai trên dữ liệu PostgreSQL thực tế:**
   - Khi có đủ dữ liệu lịch sử ký hợp đồng thật từ `mekong_sales` qua [src/data/extract_sales_db.py](src/data/extract_sales_db.py), khuyến nghị chuyển sang mô hình đã hiệu chuẩn (`train.py --source db --model logistic_regression --calibrated` hoặc `--model random_forest --calibrated`) và đồng thời thống nhất lại ngưỡng phân loại theo xác suất thực (ví dụ trên tỷ lệ ký `20%`: `HOT >= 0.45`, `WARM >= 0.20`) bằng biến môi trường `MODEL_PATH`, `HOT_THRESHOLD`, `WARM_THRESHOLD` mà không cần sửa mã nguồn API.
3. **Khả năng giải thích (Explainability):**
   - Bổ sung endpoint `POST /api/ai/lead-score/explain` trả về `base_probability` và `top_factors` (mức độ đóng góp `Δprobability` của từng yếu tố nghiệp vụ bằng 1 lượt batch ablation) giúp Sales hiểu rõ *vì sao* một Lead được xếp `HOT` hay `COLD`.
