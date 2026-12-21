# Bằng chứng Diễn tập Sao lưu & Khôi phục PostgreSQL 17 UTF-8 (`EVD_04`) — Mekong Auto 3S

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S — Hệ thống Quản lý Đại lý Ô tô 3S (Đề tài 16) |
| **Phụ trách** | Mai Xuân Hiển (SV10 — QA Automation & DevOps) |
| **Đợt diễn tập mới nhất (Azure Server Live)** | `21/12/2026` trên Azure VM (`85.211.181.252`, PostgreSQL 17 `mekong-postgres-17`), khôi phục từ bản sao lưu tự động ban đêm `/opt/mekong-auto/backups/20261220-233001` |
| **Phương thức an toàn** | **Non-destructive Restore Drill:** khôi phục song song vào 6 CSDL diễn tập tạm `mekong_drill_*`, đối chiếu toàn vẹn `SHA256SUMS` + số bảng + số dòng + mã băm MD5 tiếng Việt UTF-8 với 6 CSDL sống, sau đó `DROP DATABASE` dọn sạch |
| **Kết quả tổng hợp** | **ĐẠT 100% (PASS — 6/6 CSDL)** — Toàn bộ `6/6` tệp `.sql.gz` khớp `SHA256SUMS`, tổng thời gian khôi phục cả 6 CSDL (RTO) đạt **`5.38 giây`** (`5,377 ms`), **khớp 100% số bảng (`96/96`), số dòng và mã băm MD5 tiếng Việt UTF-8 trên cả 6 CSDL (`identity`, `vehicle`, `sales`, `workshop`, `parts`, `finance`)** |

---

## 1. Kết quả Diễn tập Khôi phục 6/6 CSDL từ Bản sao lưu Đêm trên Azure VM (`21/12/2026`)

### 1.1. Xác minh toàn vẹn gói sao lưu đêm (`/opt/mekong-auto/backups/20261220-233001`)
Cron sao lưu tự động lúc `23:30` mỗi tối (`backup-db-linux.sh`) đã xuất trọn vẹn 6 tệp nén `.sql.gz` (~`1,564.83 KB` tổng dung lượng nén) cùng tệp kiểm tổng `SHA256SUMS`. Kết quả `sha256sum -c SHA256SUMS` đạt **`6/6 OK`**:

```text
mekong_finance.sql.gz: OK
mekong_identity.sql.gz: OK
mekong_parts.sql.gz: OK
mekong_sales.sql.gz: OK
mekong_vehicle.sql.gz: OK
mekong_workshop.sql.gz: OK
```

### 1.2. Đối chiếu khôi phục độc lập (`mekong_*` ↔ `mekong_drill_*`) — 6/6 CSDL

| STT | CSDL nguồn ↔ CSDL diễn tập | Dung lượng `.sql.gz` | Thời gian nạp (`RTO`) | Số bảng (`Nguồn / Khôi phục`) | Bảng đối chiếu | Số dòng (`Nguồn / Khôi phục`) | Mã băm MD5 cột văn bản UTF-8 (`Nguồn = Khôi phục`) | Mẫu tiếng Việt UTF-8 xác minh | Kết quả |
| :-: | :--- | :---: | :---: | :---: | :--- | :---: | :--- | :--- | :---: |
| 1 | `mekong_identity` ↔ `mekong_drill_identity` | `13,756 B` (`13.4 KB`) | `616 ms` | `7 / 7` | `public.users` | `18 / 18` | `3168c772b5570c38c716b6c2b1786f7e` | `Đặng Hệ Thống (Admin)` | **KHỚP 100%** |
| 2 | `mekong_vehicle` ↔ `mekong_drill_vehicle` | `13,789 B` (`13.5 KB`) | `523 ms` | `5 / 5` | `public.vehicle_inventory` | `300 / 300` | `ddea3810132ef5756eff84a476561b72` | `Trắng Ngọc Trai (089) \| Đã bàn giao cho khách hàng (HDMB-2026-0014)` | **KHỚP 100%** |
| 3 | `mekong_sales` ↔ `mekong_drill_sales` | `67,143 B` (`65.6 KB`) | `942 ms` | `16 / 16` | `public.customers` | `404 / 404` | `d7725e20ab702cae2a5df4e0246ae0c8` | `nguyễn văn p` | **KHỚP 100%** |
| 4 | `mekong_workshop` ↔ `mekong_drill_workshop` | `1,108,618 B` (`1.06 MB`) | `1,853 ms` | `43 / 43` | `public.workshop_personnel` | `4 / 4` | `bb1898e47e24319d35a46715cbc530bc` | `Cố vấn dịch vụ demo` | **KHỚP 100%** |
| 5 | `mekong_parts` ↔ `mekong_drill_parts` | `394,790 B` (`385.5 KB`) | `764 ms` | `16 / 16` | `public.parts` | `6,001 / 6,001` | `fb11067070b9f5f0bd001c41ceeb2fd0` | `[Corolla Cross] Cụm bơm nước kèm gioăng phớt - Toyota Genuine Parts` | **KHỚP 100%** |
| 6 | `mekong_finance` ↔ `mekong_drill_finance` | `4,286 B` (`4.2 KB`) | `679 ms` | `9 / 9` | `public.invoices` | `1 / 1` | `2563a4b6fa990847865de7af4660a30c` | `FIN-20261220-6C67AB44 \| PAID` | **KHỚP 100%** |
| | **TỔNG CỘNG (6/6 CSDL)** | **`1,602,382 B` (~1.53 MB)** | **`5,377 ms` (`5.38 s`)** | **`96 / 96` bảng** | **Toàn bộ 6 dịch vụ** | **Khớp 100%** | **6 / 6 MD5 trùng khớp tuyệt đối** | **Không lỗi font / không BOM** | **PASS 100%** |

### 1.3. Xác nhận dọn sạch CSDL diễn tập tạm sau kiểm tra
Ngay sau khi hoàn tất đối chiếu, toàn bộ 6 CSDL diễn tập `mekong_drill_*` đã được gỡ bỏ (`DROP DATABASE IF EXISTS ...`) bằng bẫy `trap cleanup EXIT`. Danh sách CSDL sống còn lại trên cụm `mekong-postgres-17` sạch tuyệt đối với mã hóa `UTF8`:

```text
mekong_finance|UTF8
mekong_identity|UTF8
mekong_parts|UTF8
mekong_sales|UTF8
mekong_vehicle|UTF8
mekong_workshop|UTF8
postgres|UTF8
```

---

## 2. Cơ chế vận hành Sao lưu / Khôi phục tự động trên Azure & Windows

- **Trên Azure Server Linux (`devops/scripts/backup-db-linux.sh` & `.github/workflows/ops-restore-drill.yml`):**
  - Cron tự động chạy lúc `23:30` mỗi tối (`Asia/Ho_Chi_Minh`), xuất nén `.sql.gz` chuẩn UTF-8 cho cả 6 CSDL kèm `SHA256SUMS` vào `/opt/mekong-auto/backups/<YYYYMMDD-HHMMSS>/` và xoay vòng giữ bản gần nhất.
  - Có sẵn workflow `ops-restore-drill.yml` hỗ trợ kích hoạt diễn tập khôi phục 1 chạm trên GitHub Actions không làm gián đoạn dịch vụ đang chạy.
- **Trên máy phát triển Windows (`devops/scripts/backup-db.ps1` & `devops/scripts/restore-db.ps1`):**
  - Đã kiểm chứng từ đợt nền `01/12/2026` (`8,210.22 KB` dạng `.sql` chưa nén cho 6/6 CSDL, bao gồm cả luồng khôi phục độc lập lẫn luồng ghi đè trực tiếp `in-place` có `pg_terminate_backend` + `--clean --if-exists`).
  - Xuất tệp trực tiếp trong container Linux (`pg_dump --encoding=UTF8 -f /tmp/...`) rồi `docker cp` ra host Windows để tuyệt đối tránh lỗi UTF-16LE/BOM của PowerShell pipe `>`.

---

## 3. Lệnh tái chạy diễn tập nhanh

```powershell
# 1. Sao lưu cả 6 CSDL trên máy cá nhân Windows:
powershell -ExecutionPolicy Bypass -File devops/scripts/backup-db.ps1

# 2. Khôi phục thử 1 CSDL sang DB tạm không ảnh hưởng dữ liệu thật:
powershell -ExecutionPolicy Bypass -File devops/scripts/restore-db.ps1 `
  -BackupFile devops\backups\<timestamp>\mekong_vehicle.sql `
  -Database mekong_drill_vehicle -Force

# 3. Xóa DB tạm sau khi đối chiếu:
docker exec mekong-postgres-17 psql -U postgres -d postgres -c "DROP DATABASE IF EXISTS mekong_drill_vehicle;"
```
