# MEKONG AUTO 3S - ENTERPRISE MICROSERVICES ARCHITECTURE

> **Đại lý ô tô 3S (Sales - Service - Spare Parts) & Hệ thống quản lý toàn diện theo vòng đời số khung (VIN)**  
> **Dự án Học kỳ Doanh nghiệp Zentech** | **Nhóm phát triển:** 10 Thành viên (SV01 - SV10)

---

## 1. Công nghệ Lựa chọn (Theo hồ sơ kỹ thuật DT16 & Đề xuất)

| Phân hệ | Công nghệ lựa chọn | Mục đích & Đánh giá đáp ứng |
| :--- | :--- | :--- |
| **Backend & Realtime** | **Java 21 LTS + Spring Boot 3.5.16 + Spring WebSocket** | Đảm bảo đồng bộ phiên bản, hiệu năng đa luồng xử lý khóa giữ xe/phụ tùng đồng thời và realtime 25 khoang xưởng. |
| **Cơ sở dữ liệu** | **PostgreSQL 17** | Hỗ trợ transaction và khóa bi quan theo dòng (`FOR UPDATE`) chống bán/giữ trùng VIN. |
| **Frontend Web** | **React 19.3.0 + TypeScript 5.9.3** | Xây dựng 3 Cổng Portal tập trung: Customer, Staff & Operations (Showroom, CRM, Cố vấn, 25 khoang, Kho), Admin & Executive. |
| **Mobile App** | **React Native 0.87.1 (kèm React 19.2.3)** | Dùng chung TypeScript với Web cho Kỹ thuật viên (tại khoang), Cố vấn dịch vụ (quét VIN, chụp ảnh) và Tư vấn bán hàng. |
| **AI / Data** | **Python 3.12.10 + scikit-learn 1.7.2 + FastAPI** | Chấm điểm khách tiềm năng AI Lead Scoring (Hot/Warm/Cold, giải thích dự đoán) & Trợ lý AI tra cứu phụ tùng chỉ đọc (AI Parts Assistant cho 6.000 mã phụ tùng). |
| **Tích hợp & DevOps** | **Mockoon 9.0.0 + Docker + GitHub Actions** | Giả lập API cổng hãng xe (triệu hồi, xe đang về, claim bảo hành, backorder), CI/CD tự động cho nhóm 10 người. |

---

## 2. Phân bổ Vai trò 10 Thành viên (SV01 - SV10)

- **SV01 (BA / Tech Lead):** Thiết kế kiến trúc, API Contract, `common-library`, `api-gateway`, `identity-service` (RBAC & Audit Log).
- **SV02 (Backend Sales & CRM):** `sales-service` (Khách tiềm năng, Lái thử, Báo giá, Hợp đồng, Đặt cọc, Thu chi hộ).
- **SV03 (Backend Vehicle Inventory):** `vehicle-service` (Kho xe, Quản lý số VIN, Khóa dòng chống trùng giữ xe, PDI, Xe đang về).
- **SV04 (Backend Service & Warranty):** `workshop-service` (Đặt hẹn, Tiếp nhận, Job Card, Điều phối 25 khoang xưởng, Claim bảo hành hãng, Triệu hồi).
- **SV05 (Backend Parts):** `parts-service` (Danh mục 6.000 mã phụ tùng, Bán lẻ quầy, Giữ/xuất vật tư theo Job Card, Tồn tối thiểu, Backorder).
- **SV06 (Frontend Sales & CRM):** `staff-portal` (Showroom, Pipeline lead AI, Hồ sơ VIN 360, Báo giá, Dashboard kinh doanh).
- **SV07 (Frontend Service & Parts):** `staff-portal` (Màn hình Cố vấn dịch vụ, Bảng Kanban 25 khoang WebSocket, Quầy phụ tùng, Quyết toán).
- **SV08 (Mobile Developer):** `mobile-app` (App Kỹ thuật viên chuyển trạng thái, App Cố vấn quét mã VIN và chụp ảnh xe).
- **SV09 (Data / AI):** `ai-service` (Mô hình AI Lead Scoring Hot/Warm/Cold, đo lường ROC-AUC/Precision/Recall/Calibration, giải thích dự đoán & Trợ lý AI tra cứu phụ tùng chỉ đọc AI Parts Assistant).
- **SV10 (QA / DevOps):** `devops/` & `tests/` (Hạ tầng Docker, CI/CD GitHub Actions, Mockoon cổng hãng, Kiểm thử đồng thời giữ VIN).

---

## 3. Hướng dẫn Khởi chạy Nhanh

```bash
# 1. Khởi động toàn bộ hạ tầng (PostgreSQL 17, Redis, Mockoon OEM Mock)
cd devops/docker
docker-compose up -d postgres database-init redis mockoon-oem

# Mở giao diện quản trị CSDL trên trình duyệt:
# http://localhost:8087
# System: PostgreSQL
# Server: postgres, User: postgres
# Password: MekongAuto2026!Secure, Database: mekong_identity

# 2. Khởi chạy AI Service (Python 3.12)
cd ../../ai-service
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# 3. Khởi chạy Backend Services (Java 21)
cd ../backend
mvn clean install -DskipTests
# Chạy từng service hoặc qua profile Docker

# 4. Khởi chạy Frontend Portals (React 19)
cd ../frontend
npm install
npm run dev:staff    # Cổng tác nghiệp nhân viên
npm run dev:customer # Cổng khách hàng
npm run dev:admin    # Cổng quản trị & ban giám đốc
```
