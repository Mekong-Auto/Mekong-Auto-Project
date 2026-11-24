# Hướng dẫn Chạy Kiểm thử Đồng thời Grafana k6 — Minh chứng `EVD_02` (`TC_CONC_01`)

Kịch bản [`tc_conc_01_hold_vin.js`](./tc_conc_01_hold_vin.js) giả lập **20 Tư vấn bán hàng (`20 VUs`)** bấm giữ cùng 1 mã số khung `RL4BZ3CDX99900101` (`VIN_RED_LAST`) tại cùng một thời điểm để kiểm chứng khóa bi quan `@Lock(LockModeType.PESSIMISTIC_WRITE)` trong `VehicleRepository.java`.

## Điều kiện trước khi lấy ảnh minh chứng `EVD_02`
1. `vehicle-service` (`8083`) đã mở Controller API giữ xe và khởi chạy trên Docker.
2. Trong bảng kho xe đang có mã `RL4BZ3CDX99900101` ở trạng thái sẵn sàng (`IN_WAREHOUSE` / `IN_STOCK`).

## Cách 1: Chạy bằng 1 lệnh Docker `grafana/k6` (Khuyên dùng — không cần cài thêm phần mềm)
Chạy tại thư mục gốc `Mekong-Auto-Project`:
```powershell
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
```

## Cách 2: Chạy bằng `k6` đã cài trực tiếp trên Windows
```powershell
k6 run -e VEHICLE_BASE_URL=http://localhost:8083 devops/k6/tc_conc_01_hold_vin.js
```

## Tùy chỉnh nhanh nếu Backend đổi đường dẫn hoặc bật JWT
```powershell
docker run --rm -i -v "${PWD}:/work" -w /work `
  -e TARGET_VIN=RL4BZ3CDX99900101 `
  -e HOLD_PATH=/api/v1/vehicles/RL4BZ3CDX99900101/hold `
  -e AUTH_HEADER="Bearer <JWT_TOKEN>" `
  grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
```

## Kết quả nghiệm thu tự động
- Màn hình Terminal in bảng tổng kết tiếng Việt rõ ràng để chụp ảnh minh chứng **`EVD_02`**:
  - `hold_success_2xx = 1` (Đúng 1 tư vấn viên giữ xe thành công)
  - `hold_conflict_409 = 19` (19 tư vấn viên còn lại nhận `409 Conflict`)
  - `hold_unexpected_error = 0`
- Đồng thời tự động xuất file kết quả JSON vào `qa-reports/evd_02_k6_summary.json`.
