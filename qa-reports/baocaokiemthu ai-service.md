# BÁO CÁO KIỂM THỬ & DANH SÁCH BUG PHÂN HỆ AI SERVICE (BẢN ĐỘC LẬP)

* **Dự án:** Hệ thống quản lý đại lý ô tô 3S (Mekong Auto - DT16)
* **Phân hệ kiểm thử:** `ai-service` (AI Lead Scoring - Chấm điểm khách hàng tiềm năng)
* **Phiên bản mô hình kiểm thử:** `rf-balanced-v1` (`lead_scoring_random_forest_pipeline.joblib`)
* **Người thực hiện kiểm thử:** SV10 (QA / Tester)
* **Người nhận báo cáo:** SV09 (Data / AI Developer)
* **Tài liệu đính kèm:** `Test - ai-service.docx` (Minh chứng Pass) & `bug ai-service.docx` (Minh chứng Bug)

---

## I. TỔNG KẾT KẾT QUẢ KIỂM THỬ CHỨC NĂNG ĐÃ HOÀN THÀNH (PASSED)

Qua kiểm thử thực tế trên Terminal (`pytest`) và Postman (chi tiết hình ảnh trong file `Test - ai-service.docx`), các chức năng cốt lõi của nhánh `ai-service` bản độc lập đã hoạt động tốt và đạt các tiêu chí nghiệm thu cơ bản:

| Mã Test | Hạng mục kiểm thử | Phương thức & Endpoint | Kết quả thực tế | Đánh giá |
| :--- | :--- | :--- | :--- | :--- |
| **UT_AI_01** | Kiểm thử tự động Unit Test (`pytest -v`) | Chạy 7 test cases trong `test_api.py` & `test_lead_scoring.py` | `7 passed [100%]` | **PASS** |
| **TC_AI_01** | Kiểm tra trạng thái hoạt động (Health Check) | `GET http://localhost:8000/` | `200 OK` - Trả về `"status": "UP"`, `"model_version": "rf-balanced-v1"`, `"sklearn_version": "1.7.2"` | **PASS** |
| **TC_AI_02** | Chấm điểm Lead phân loại mức **WARM** | `POST /api/ai/lead-score` | `200 OK` - Trả về `"probability": 0.4`, `"level": "WARM"`, `"segment": "Warm"` | **PASS** |
| **TC_AI_03** | Chấm điểm Lead tiềm năng cao ra mức **HOT** | `POST /api/ai/lead-score` | `200 OK` - Trả về `"probability": 0.73` ($\ge 0.70$), `"level": "HOT"`, `"segment": "Hot"` | **PASS** |
| **TC_AI_04** | Chấm điểm Lead tiềm năng thấp ra mức **COLD** | `POST /api/ai/lead-score` | `200 OK` - Trả về `"probability": 0.135` ($< 0.40$), `"level": "COLD"`, `"segment": "Cold"` | **PASS** |
| **TC_AI_05** | Chặn danh mục nguồn khách (`source`) không hợp lệ | `POST /api/ai/lead-score` (`"source": "UnknownChannel"`) | `400 Bad Request` - Báo lỗi rõ danh sách các giá trị `Allowed` | **PASS** |
| **TC_AI_06** | Chặn dữ liệu rỗng `""` hoặc điểm vượt ngưỡng `> 100` | `POST /api/ai/lead-score` (`"ai_classification": ""`, `"ai_score": 150`) | `422 Unprocessable Entity` - Pydantic chặn đúng quy tắc | **PASS** |

---

## II. CHI TIẾT 3 BUG PHÁT HIỆN TRONG BẢN ĐỘC LẬP HIỆN TẠI

Dưới đây là 3 lỗi thực tế phát sinh trong phạm vi chức năng đã xây dựng (hình ảnh bằng chứng tái hiện lỗi trên Postman đính kèm trong file `bug ai-service.docx`):

### 1. [BUG_AI_01] Gửi JSON rỗng `{}` vào `/api/ai/lead-score` không báo lỗi mà vẫn trả về `200 OK`
* **Mức độ ưu tiên:** **Cao (Major)** - Vi phạm tiêu chí nghiệm thu *"Input sai bị reject bằng HTTP 400/422"*.
* **Vị trí trong code:** File `app/main.py` (Hàm `_coerce_legacy_payload` và hàm `score_lead`).
* **Các bước tái hiện (Steps to Reproduce):**
  1. Mở Postman, chọn phương thức `POST` tới URL: `http://localhost:8000/api/ai/lead-score`.
  2. Tại phần Body (raw - JSON), nhập payload rỗng:
     ```json
     {}
     ```
  3. Bấm **Send**.
* **Kết quả thực tế (Actual Result):**
  * Hệ thống trả về **`200 OK`** kèm dữ liệu tự sinh:
    ```json
    {
      "lead_id": "LEGACY-LEAD",
      "probability": 0.295,
      "level": "COLD",
      "model_version": "rf-balanced-v1",
      "segment": "Cold"
    }
    ```
* **Kết quả mong đợi (Expected Result):**
  * Hệ thống phải từ chối request và trả về mã lỗi **`422 Unprocessable Entity`** (hoặc `400 Bad Request`) báo thiếu các trường dữ liệu bắt buộc.
* **Nguyên nhân & Gợi ý khắc phục:**
  * Hàm `_coerce_legacy_payload(payload: dict)` đang kiểm tra `if "source" in payload or "budget_min" in payload:`. Khi gửi `{}` (không có cả 2 khóa này), code hiểu nhầm là payload kiểu cũ nên tự điền giá trị mặc định (`LEGACY-LEAD`).
  * **Cách sửa:** Đổi kiểu nhận dữ liệu của endpoint `/api/ai/lead-score` thành `payload: LeadScoreRequest` để FastAPI bắt lỗi trực tiếp, chỉ giữ logic legacy ở endpoint `/api/v1/ai/lead-scoring`.

---

### 2. [BUG_AI_02] Hai trường `has_test_drive` và `has_quotation` trên API bị mô hình bỏ qua, không làm thay đổi điểm dự đoán
* **Mức độ ưu tiên:** **Cao (Major)** - Lỗi đồng bộ giữa Feature của mô hình huấn luyện và Schema của API.
* **Vị trí trong code:** File `src/models/train_final_model.py`, `src/features/build_features.py` và `data/processed/mock_leads.csv`.
* **Các bước tái hiện (Steps to Reproduce):**
  1. Gửi request `POST http://localhost:8000/api/ai/lead-score` với mẫu JSON chuẩn (`LEAD-1001`), trong đó đặt khách hàng **đã lái thử và đã nhận báo giá**:
     ```json
     "has_test_drive": 1,
     "has_quotation": 1
     ```
     $\rightarrow$ Nhận kết quả: `"probability": 0.4`, `"level": "WARM"`.
  2. Giữ nguyên toàn bộ thông tin của `LEAD-1001`, sửa lại thành khách hàng **chưa lái thử và chưa nhận báo giá**:
     ```json
     "has_test_drive": 0,
     "has_quotation": 0
     ```
     $\rightarrow$ Bấm **Send** và so sánh kết quả.
* **Kết quả thực tế (Actual Result):**
  * Cả 2 lần gọi API đều trả về kết quả giống hệt nhau là **`"probability": 0.4`** (không thay đổi bất kỳ chữ số thập phân nào).
* **Kết quả mong đợi (Expected Result):**
  * Hai đặc trưng quan trọng của nghiệp vụ bán xe là `has_test_drive` (đã lái thử) và `has_quotation` (đã nhận báo giá) khi thay đổi từ `0` sang `1` phải được mô hình đưa vào tính toán và làm thay đổi xác suất chuyển đổi (`probability`).
* **Nguyên nhân & Gợi ý khắc phục:**
  * File dữ liệu huấn luyện `mock_leads.csv` hiện chưa có cột `test_drive_count`/`has_test_drive` và `quotation_count`/`has_quotation`. Do đó, khi chạy `train_final_model.py`, bộ `ColumnTransformer` trong file `lead_scoring_random_forest_pipeline.joblib` chỉ học 13 cột khác và đánh rơi (`remainder="drop"`) 2 cột `has_test_drive`, `has_quotation`.
  * **Cách sửa:** Bổ sung 2 cột này vào dữ liệu huấn luyện và chạy lại `python src/models/train_final_model.py` để cập nhật file `.joblib`.

---

### 3. [BUG_AI_03] Chưa kiểm tra ràng buộc logic khi nhập Ngân sách tối thiểu lớn hơn Ngân sách tối đa (`budget_min > budget_max`)
* **Mức độ ưu tiên:** **Thấp / Trung bình (Minor)** - Lỗi kiểmtra ràng buộc logic số học đầu vào.
* **Vị trí trong code:** File `app/api/schemas.py` (Class `LeadScoreRequest`).
* **Các bước tái hiện (Steps to Reproduce):**
  1. Gửi request `POST http://localhost:8000/api/ai/lead-score` với mẫu JSON hợp lệ nhưng nhập ngân sách tối thiểu (900 triệu) lớn hơn ngân sách tối đa (500 triệu):
     ```json
     "budget_min": 900000000,
     "budget_max": 500000000
     ```
  2. Bấm **Send**.
* **Kết quả thực tế (Actual Result):**
  * Hệ thống không báo lỗi mà vẫn chấp nhận tính toán và trả về **`200 OK`** (`"probability": 0.41`, `"level": "WARM"`).
* **Kết quả mong đợi (Expected Result):**
  * Hệ thống trả về mã lỗi **`422 Unprocessable Entity`** (hoặc `400 Bad Request`) khi `budget_min > budget_max`.
* **Nguyên nhân & Gợi ý khắc phục:**
  * Trong `LeadScoreRequest` mới chỉ kiểm tra từng trường `ge=0` (lớn hơn hoặc bằng 0) độc lập mà chưa so sánh 2 trường với nhau.
  * **Cách sửa:** Thêm `@model_validator(mode="after")` trong `LeadScoreRequest` (file `app/api/schemas.py`) để kiểm tra `if self.budget_min > self.budget_max: raise ValueError("budget_min cannot be greater than budget_max")`.

---

## III. GHI CHÚ BỔ SUNG VỀ MÔI TRƯỜNG CHẠY LOCAL
* Khi chạy lệnh `uvicorn app.main:app --reload --host 0.0.0.0 --port 8000` trên Windows (đặc biệt khi thư mục nằm trong OneDrive), công cụ `WatchFiles` quét nhầm vào thư mục môi trường ảo `.venv312` gây hiện tượng tự động Reload và ngắt kết nối ngẫu nhiên.
* **Đề xuất cập nhật vào `README_AI.md`:** Đổi lệnh hướng dẫn chạy API thành:
  ```powershell
  uvicorn app.main:app --reload --reload-dir app --host 0.0.0.0 --port 8000
  ```