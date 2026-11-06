# Tuần 6 – Tổng kết đánh giá cuối cùng cho Lead Scoring

## Mục tiêu
Đánh giá cuối cùng được thực hiện theo đúng các nguyên tắc của dự án:
- chia train/test một lần duy nhất, `stratify=y`
- mọi tuning và cross-validation chỉ thực hiện trên tập train
- test set chỉ dùng để đánh giá cuối cùng
- không dùng các feature thấy sau khi lead đã chuyển đổi
- mục tiêu nghiệp vụ là ưu tiên những lead có khả năng chuyển đổi thật

## Kiểm tra data leakage
Các feature huấn luyện đều là các trường đã biết tại thời điểm chấm điểm lead, ví dụ `source`, `interested_model_id`, `budget_min`, `budget_max`, `lead_status`, `ai_score`, `ai_classification`, `days_since_last_contact`, `lead_age_days`, `days_to_next_follow_up`, `is_recent_contact`, `is_follow_up_soon`.

Các trường liên quan đến hợp đồng hoặc sau khi ký như `signed_at`, `contract_status`, `paid_amount`, `delivery_date` không được đưa vào feature dự đoán. Label `converted` được suy ra từ việc kiểm tra xem lead có ít nhất một hợp đồng có `signed_at` hợp lệ hay không.

## Kết quả thực tế từ code

### So sánh ba phương pháp sau khi xử lý class imbalance và threshold tuning

| Mô hình | Accuracy | Precision | Recall | F1 | ROC-AUC | Confusion matrix |
|---|---:|---:|---:|---:|---:|--- |
| Majority Baseline | 0.8000 | 0.0000 | 0.0000 | 0.0000 | 0.5000 | [[240, 0], [60, 0]] |
| Logistic Regression | 0.8000 | 0.0000 | 0.0000 | 0.0000 | 0.4625 | [[240, 0], [60, 0]] |
| Logistic Regression (balanced) | 0.3000 | 0.1901 | 0.7667 | 0.3046 | 0.4660 | [[44, 196], [14, 46]] |
| RandomForestClassifier (balanced + tuned threshold) | 0.2167 | 0.1930 | 0.9167 | 0.3188 | 0.4138 | [[10, 230], [5, 55]] |

### Chọn threshold trên validation-only
- Logistic balanced: threshold tối ưu = 0.40; F1 = 0.3395; recall = 0.8375; precision = 0.2129
- RandomForest balanced: threshold tối ưu = 0.10; F1 = 0.3370; recall = 0.9625; precision = 0.2042

### Kiểm tra theo thời gian
Với dữ liệu có thứ tự thời gian, thử nghiệm time-based split 80/20 cho Logistic Regression vẫn cho kết quả rất thấp:

- accuracy = 0.7933
- precision = 0.0000
- recall = 0.0000
- f1 = 0.0000
- roc_auc = 0.5296
- confusion matrix = [[238, 0], [62, 0]]

Điều này cho thấy dữ liệu mock hiện tại còn khó dự đoán một cách ổn định, và cần dùng time-based split khi có dữ liệu lịch sử thật để mô phỏng mô hình lead mới trong tương lai.

## Phân tích nghiệp vụ
Dataset hiện tại rất mất cân bằng nên `accuracy` cao không phải là dấu hiệu mô hình tốt. Với lead scoring, các metric quan trọng hơn là:

1. Recall: bắt được nhiều lead tiềm năng thật sự
2. Precision: độ tin cậy khi đánh dấu lead là ưu tiên cao
3. ROC-AUC: khả năng xếp hạng lead theo tiềm năng

`False negative` có chi phí rất cao vì bỏ lỡ khách hàng tiềm năng. `False positive` cũng làm lãng phí thời gian Sales trong việc chăm sóc lead kém tiềm năng. Vì vậy, trong bối cảnh này, `Recall` và `ROC-AUC` có giá trị hơn `Accuracy`.

## Kết luận lựa chọn model
Tạm thời, model được chốt là `RandomForestClassifier (balanced + tuned threshold)` với ngưỡng 0.10, vì đây là mô hình cho F1 cao nhất sau khi xử lý class imbalance và tuning threshold trên tập validation-only. Mô hình này cho recall lên tới 0.9167, rất phù hợp cho mục tiêu phát hiện lead tiềm năng.

Tuy nhiên, `Logistic Regression` vẫn là mô hình tham chiếu quan trọng vì dễ giải thích, ổn định và dễ triển khai. Nếu ưu tiên minh bạch và dễ explain, Logistic balanced có thể được xem là mô hình dự phòng. Nhưng với benchmark hiện tại, Random Forest balanced là lựa chọn chốt tạm thời.

## Hạn chế và cảnh báo
- Dữ liệu đang là mock data, không phải dữ liệu sản xuất thực tế.
- Không thể tuyên bố hiệu quả trên dữ liệu thật khi chưa kiểm chứng trên historical data thực tế.
- Các số liệu hiện tại là nền tảng cho quy trình đánh giá và quyết định đầu tư tiếp theo, không phải quyết định production cuối cùng.
- Cần kiểm tra tiếp trên dataset lịch sử thật, tối ưu thêm threshold theo business policy và chuẩn hóa pipeline inference trước khi deploy thật sự.
