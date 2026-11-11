# Danh mục thư mục hình ảnh Mekong Auto

Tài liệu này mô tả toàn bộ dữ liệu trong `frontend/Images`, được đối chiếu với cấu trúc database `mekong_vehicle` trong [README.md](../Data%20Mekong-Auto/README.md). Thư mục này phục vụ phần catalogue và trang chi tiết xe; đây chưa phải ảnh của từng xe tồn kho theo VIN.

## 1. Tổng quan

| Loại dữ liệu | Số lượng |
|---|---:|
| Ảnh JPG | 232 |
| Ảnh JPEG | 22 |
| Ảnh PNG | 36 |
| Tài liệu PDF | 8 |
| File nguồn TXT | 4 |
| **Tổng cộng** | **302** |

Có **3 dòng xe** và **12 phiên bản xe cụ thể**.

| Dòng xe | Số phiên bản |
|---|---:|
| Toyota Camry | 4 |
| Toyota Corolla Cross | 4 |
| Toyota Hilux | 4 |
| **Tổng** | **12** |

Các thư mục `General Illustrations`/`Minh họa chung` là ảnh dùng chung cho cả dòng xe, không tính là phiên bản riêng.

## 2. Giải thích tên thư mục

- `Toyota_Camry`, `Toyota_Corolla_Cross`, `Toyota_Hilux`: dòng xe/hãng xe.
- Tên có năm, ví dụ `Camry_25HV_2024`: ảnh gắn với một phiên bản và năm sản xuất/model.
- `General Illustrations` hoặc `Minh họa chung`: ảnh minh họa chung cho toàn dòng, không đại diện tuyệt đối cho mọi phiên bản.
- `exterior`/`Ngoại thất`: ảnh bên ngoài, góc trước/sau/bên hông, mâm và thân xe.
- `interior`/`Nội thất`: khoang lái, ghế, bảng điều khiển và tiện nghi bên trong.
- `features`/`Tính năng`: công nghệ, an toàn, tiện ích hoặc điểm nổi bật.
- File `.pdf`: brochure/catalogue tham khảo, không phải ảnh gallery.
- File `Source_info.txt`: các URL dùng để tìm kiếm và tham khảo dữ liệu.

## 3. Toyota Camry — 82 ảnh

Thư mục gốc: `frontend/Images/Toyota_Camry`.

### Phiên bản

1. **Camry 2.5HV 2024**: 19 ảnh ngoại thất, 7 ảnh nội thất, 5 ảnh tính năng.
2. **Camry 2.0Q 2025**: 7 ảnh ngoại thất, 12 ảnh nội thất.
3. **Camry HEV Luxury 2026**: 5 ảnh ngoại thất.
4. **Camry HEV Premium 2026**: 5 ảnh ngoại thất.

### Ảnh dùng chung

`General_Illustrations_2026` có 3 ảnh ngoại thất, 12 ảnh nội thất và 7 ảnh tính năng.

### Tài liệu

- `Camry_2024-2025.pdf`
- `Camry_2026.pdf`

## 4. Toyota Corolla Cross — 106 ảnh

Thư mục gốc: `frontend/Images/Toyota_Corolla_Cross`.

### Phiên bản

1. **Corolla Cross 1.8G 2023**: 8 ảnh ngoại thất, 6 ảnh nội thất.
2. **Corolla Cross 1.8V 2023**: 13 ảnh ngoại thất, 5 ảnh nội thất.
3. **Corolla Cross 1.8HEV điện 2026**: 11 ảnh ngoại thất, 3 ảnh nội thất.
4. **Corolla Cross 1.8V xăng 2026**: 5 ảnh ngoại thất.

### Ảnh dùng chung

- `General Illustrations 2023`: 13 ảnh ngoại thất, 7 ảnh nội thất.
- `General Illustrations 2026`: 15 ảnh ngoại thất, 14 ảnh nội thất, 6 ảnh tính năng.

### Tài liệu

- `2026-corollacross-brochure.pdf`
- `COROLLA_CROSS 2026.pdf`
- `COROLLA_CROSS 2023.pdf`
- `Corolla-Cross-Brochure.pdf`

## 5. Toyota Hilux — 102 ảnh

Thư mục gốc: `frontend/Images/Toyota_Hilux`.

### Phiên bản

1. **Hilux 2.8 4x4 AT Adventure 2024**: 29 ảnh ngoại thất, 18 ảnh nội thất, 8 ảnh tính năng.
2. **Hilux Pro 2.8 4x2 AT 2026**: 5 ảnh ngoại thất.
3. **Hilux Standard 2.8 4x2 MT 2026**: 5 ảnh ngoại thất.
4. **Hilux Trailhunter 2.8 4X4 AT 2026**: 5 ảnh ngoại thất.

### Ảnh dùng chung

`General_Illustrations_2026` có 16 ảnh ngoại thất chung, 15 ảnh nội thất chung và 1 ảnh tính năng chung.

### Tài liệu

- `Toyota-Hilux-2024.pdf`
- `Toyota-Hilux-2026-VN.pdf`

## 6. Nguồn tìm kiếm

Các URL dưới đây được lấy từ các file `Source_info.txt` trong từng thư mục. Nguồn ưu tiên gồm website Toyota Việt Nam và đại lý Toyota; các trang này được dùng để tra cứu brochure, phiên bản, hình ảnh và thông số tham khảo.

### Camry

- [Toyota Việt Nam — Camry](https://www.toyota.com.vn/camry?gradeId=11938#data-operation)
- [Toyota Thành Xuân — Camry 2.5Q](https://www.toyotathanhxuan.vn/post/camry-2-5q-gia-lan-banh-2021-chi-tiet-thong-so-ky-thuat)
- [Toyota Thái Bình — Camry 2.5 HV](https://toyota-thaibinh.vn/san-pham/toyota-camry-2-5-hv/)
- [Toyota Yên Bái — Camry 2.5 HV](https://www.toyotayenbai.vn/camry-25hv/)

### Corolla Cross

- [Toyota Việt Nam — Corolla Cross](https://www.toyota.com.vn/corolla-cross?gradeId=1923#data-safety)
- [Toyota Việt Nam — thông tin Corolla Cross](https://www.toyota.com.vn/tin-tuc/thong-tin-bo-tro/toyota-corolla-cross-36361)
- [Toyota Mỹ Đình — Corolla Cross](https://toyotamydinh.com.vn/toyota-corolla-cross)
- [Toyota Thành Xuân — Corolla Cross 1.8G 2023](https://www.toyotathanhxuan.vn/post/toyota-corolla-cross-1-8g-2023-uu-nhuoc-diem-va-gia-ban-co-nen-mua-thoi-diem-hien-tai)
- [Toyota Thành Xuân — Corolla Cross 1.8V 2023](https://www.toyotathanhxuan.vn/post/gia-lan-banh-xe-toyota-corolla-cross-1-8v-2023-va-thong-tin-chi-tiet)
- [Toyota Thành Xuân — Corolla Cross 1.8HEV 2026](https://www.toyotathanhxuan.vn/post/toyota-corolla-cross-1-8hev-hybrid-2026-gia-lan-banh-khuyen-mai-tra-gop)

### Hilux

- [Toyota Việt Nam — Hilux](https://www.toyota.com.vn/hilux#car-versions)
- [Toyota Yên Bái — Hilux 2.8 4x4 AT Adventure](https://www.toyotayenbai.vn/hilux-28l-4x4-at-adventure/)
- [Toyota Bắc Giang — Hilux Pro](https://toyotabacgiang.com.vn/xe-hilux-pro-2-8-4x2-at-269)
- [Toyota Hà Nội — Hilux Pro](https://toyota-hanoi.vn/toyota-hilux-pro-2-8l-4x2-at-752396.html)

## 7. Lưu ý khi tích hợp frontend/database

- Khi lưu vào `vehicle_models`, tạo 3 dòng xe: Camry, Corolla Cross và Hilux.
- Khi lưu vào `vehicle_variants`, tạo 12 phiên bản nêu ở trên; ảnh trong thư mục `General Illustrations` chỉ gắn với model hoặc dùng làm ảnh mặc định.
- Nên lưu đường dẫn tương đối, ví dụ `Images/Toyota_Camry/Camry_20Q_2025/exterior/...`.
- Các ảnh hiện tại là ảnh catalogue theo model/variant, chưa chứa `VIN`, số động cơ hoặc trạng thái kho của từng xe.
- Kiểm tra thực tế cho thấy các phiên bản Camry Luxury/Premium 2026, Corolla Cross 1.8HEV/1.8V 2026 và các phiên bản Hilux 2026 hiện đều có thêm thư mục `interior`; cần tính các thư mục này khi xây gallery.

