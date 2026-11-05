# Tuần 6 – Tổng kết đánh giá cuối cùng cho Lead Scoring

## Mục tiêu
Đánh giá cuối cùng được thực hiện theo đúng các quy tắc của dự án:
- chia train/test một lần duy nhất, với `stratify=y` trên toàn bộ dữ liệu mock
- tuning hyperparameter và cross-validation chỉ thực hiện trên tập train
- test set được giữ lại để đánh giá cuối cùng
- không sử dụng feature nào xuất phát từ dữ liệu sau khi lead đã chuyển đổi

## Kiểm tra data leakage
Các feature dùng để huấn luyện chỉ là những trường có thể biết được lúc chấm điểm lead, ví dụ `source`, `interested_model_id`, `budget_min`, `budget_max`, `lead_status`, `ai_score`, `ai_classification`, `days_since_last_contact`, `lead_age_days`, `days_to_next_follow_up`, cũng như các feature dẫn xuất an toàn như `is_recent_contact`, `is_follow_up_soon`.

Các trường liên quan đến hợp đồng và sau khi ký như `signed_at`, `contract_status`, `paid_amount`, `delivery_date` không được dùng làm feature dự đoán. Target `converted` vẫn được xác định bằng việc kiểm tra một lead có ít nhất một hợp đồng có `signed_at` hợp lệ hay không.

## Kết quả đánh giá thực tế từ code

| Mô hình | Accuracy | Precision | Recall | F1 | ROC-AUC | Confusion matrix |
|---|---:|---:|---:|---:|---:|--- |
| Majority Baseline | 0.8000 | 0.0000 | 0.0000 | 0.0000 | 0.5000 | [[240, 0], [60, 0]] |
| Logistic Regression | 0.8000 | 0.0000 | 0.0000 | 0.0000 | 0.4625 | [[240, 0], [60, 0]] |
| RandomForestClassifier | 0.7967 | 0.0000 | 0.0000 | 0.0000 | 0.4138 | [[239, 1], [60, 0]] |

### Kiểm tra theo thời gian
Một kiểm tra theo thời gian cũng đã được thực hiện khi dữ liệu có thứ tự thời gian. Mô hình Logistic Regression trên split theo thời gian 80/20 cho kết quả:

- accuracy = 0.7933
- precision = 0.0000
- recall = 0.0000
- f1 = 0.0000
- roc_auc = 0.5296
- confusion matrix = [[238, 0], [62, 0]]

Điều này cho thấy nên ưu tiên sử dụng time-based split trong đánh giá tương lai khi có dữ liệu lịch sử thật, để mô phỏng khả năng dự đoán lead mới trong tương lai tốt hơn.

## Phân tích và giải thích
Dataset hiện tại rất mất cân bằng: tỉ lệ lead positive thấp, nên mô hình chỉ cần dự đoán hầu hết là class 0 vẫn có thể đạt `accuracy` cao. Đây là điểm nguy hiểm trong lead scoring, vì `accuracy` không phản ánh khả năng Sales thật sự ưu tiên đúng lead tiềm năng.

Với hoạt động Sales, các metric quan trọng là:

1. Recall: số lượng lead tiềm năng thật sự được bắt được
2. Precision: độ tin cậy khi đánh dấu một lead là ưu tiên cao
3. ROC-AUC: khả năng xếp hạng các lead từ tiềm năng đến ít tiềm năng hơn

`False negative` có chi phí rất cao vì đồng nghĩa với việc bỏ lỡ khách hàng tiềm năng. `False positive` cũng tốn thời gian vì đội ngũ Sales sẽ ưu tiên chăm sóc những lead chất lượng thấp hơn. Do đó, trong bối cảnh này, `Recall` và `ROC-AUC` quan trọng hơn `Accuracy`.

## Khuyến nghị cuối cùng
Mô hình tiếp tục nên giữ là `Logistic Regression` vì nó là lựa chọn:
- ổn định trên dữ liệu mock hiện tại
- dễ giải thích với đội ngũ Sales và stakeholder
- phù hợp với yêu cầu sản phẩm về tính minh bạch của điểm lead score

Tuy nhiên, chưa nên deploy mô hình ở thời điểm này. Cần tiếp tục các bước sau:
- xử lý mất cân bằng dữ liệu (`class imbalance`)
- tuning threshold để tối ưu business operating point
- tối ưu `precision/recall` theo mục tiêu chăm sóc lead
- kiểm chứng trên dữ liệu thật hoặc dữ liệu lịch sử tương tự trước khi triển khai toàn diện

## Hạn chế quan trọng
Đây là dữ liệu mock, không phải dữ liệu sản xuất thật. Các số liệu hiện tại có giá trị trong việc rèn quy trình và so sánh phương pháp, nhưng không được coi là bằng chứng về hiệu quả thực tế trên môi trường thật. Mô hình chỉ nên được chốt cho production sau khi được validate trên historical data thực tế và có phản hồi từ bộ phận Sales.
