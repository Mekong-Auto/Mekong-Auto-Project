# Tổng kết đánh giá mô hình Lead Scoring (v2 – Không Data Leakage)

## 1. Mục tiêu & Nguyên tắc
Đánh giá được thực hiện theo đúng quy tắc chống Data Leakage của dự án Mekong Auto 3S:
- Chia train/test một lần duy nhất (`80/20`, `stratify=y`, `random_state=42`).
- Toàn bộ preprocessing (`SimpleImputer`, `StandardScaler`, `OneHotEncoder`), tuning và 5-fold CV chỉ fit trên tập train.
- Không nhân bản mẫu trước khi chia train/test; `OneHotEncoder` khai báo danh mục cố định cho đủ **7 nguồn Lead** (gồm `FACEBOOK`) và **8 dòng xe (`1–8`)**.
- Nhãn `converted` được suy ra **duy nhất từ `sales_contracts.signed_at IS NOT NULL`** (hợp đồng `DRAFT` chưa ký vẫn là `0`; hợp đồng đã ký rồi `CANCELLED` vẫn là `1`).

## 2. Kiểm tra Data Leakage
12 feature sạch đầu vào (đều biết tại/trước `scoring_timestamp`):
- Categorical: `source`, `interested_model_id`.
- Numeric: `budget_min`, `budget_max`, `budget_ratio`, `days_since_last_contact`, `lead_age_days`, `days_to_next_follow_up`, `has_test_drive`, `has_quotation`, `is_recent_contact`, `is_follow_up_soon`.

Các cột đã **loại bỏ hoàn toàn** khỏi huấn luyện và inference:
- `lead_status`, `ai_score`, `ai_classification` (tránh vòng lặp/leakage `WON`/`LOST`).
- `signed_at`, `contract_status`, `paid_amount`, `handover_date`, `lead_id`, `customer_id`, `assigned_sales_staff_id`.

## 3. Kết quả đo trên tập mock mới (`1.500` Lead, `300` hợp đồng đã ký + `25` hợp đồng `DRAFT` chưa ký)

> **Lưu ý trung thực:** Toàn bộ số liệu dưới đây đo trên **dữ liệu mock** tạo bởi [src/data/generate_mock_data.py](src/data/generate_mock_data.py), KHÔNG đại diện cho hiệu quả production trên dữ liệu thật của Mekong Auto.

### So sánh mô hình trên tập test giữ lại (`300` mẫu: `240` chưa chuyển đổi, `60` đã ký hợp đồng)

| Mô hình | Accuracy | Precision | Recall | F1 | ROC-AUC | Confusion matrix |
|---|---:|---:|---:|---:|---:|---|
| Majority Baseline | 0.8000 | 0.0000 | 0.0000 | 0.0000 | 0.5000 | `[[240, 0], [60, 0]]` |
| Logistic Regression (mặc định) | 0.8000 | 0.5000 | 0.2000 | 0.2857 | 0.7703 | `[[228, 12], [48, 12]]` |
| Logistic Regression (`balanced`, threshold 0.50) | 0.6900 | 0.3659 | 0.7500 | 0.4918 | 0.7695 | `[[162, 78], [15, 45]]` |
| RandomForestClassifier (`balanced`, tuned CV + thr 0.40) | 0.6900 | 0.3514 | 0.6500 | 0.4561 | 0.7479 | `[[168, 72], [21, 39]]` |
| RandomForestClassifier lưu inference (`train_final_model.py`, thr 0.50) | 0.7233 | 0.3736 | 0.5667 | 0.4503 | 0.7496 | `[[183, 57], [26, 34]]` |

### Kiểm tra theo thứ tự thời gian (Time-based split 80/20 – Logistic Regression)
- `accuracy = 0.8100`, `precision = 0.5455`, `recall = 0.2034`, `f1 = 0.2963`, `roc_auc = 0.7841`, `confusion_matrix = [[231, 10], [47, 12]]`.

## 4. Nhận xét & Hạn chế
- Cả Logistic Regression (balanced) và Random Forest (balanced) đều vượt xa Majority Baseline về ROC-AUC (~0.75–0.77) và Recall (0.57–0.75) mà không sử dụng bất kỳ cột leakage nào.
- Hiện tại artifact mặc định của API vẫn giữ đường dẫn `models/lead_scoring_random_forest_pipeline.joblib` (`MODEL_VERSION=rf-clean-v2`) để không phá cấu hình Docker/env đang chạy; đồng thời `models/lead_scoring_logistic_pipeline.joblib` cũng đã được train lại sạch làm mô hình tham chiếu.
- Ngưỡng phân loại API giữ nguyên cấu hình tạm thời `HOT >= 0.70`, `WARM >= 0.40`, `COLD < 0.40` (chưa tự đổi cho tới khi thống nhất chính thức với Sales).
- Cần huấn luyện và kiểm chứng lại bằng time-based split khi có dữ liệu lịch sử thực tế từ PostgreSQL `mekong_sales`.
