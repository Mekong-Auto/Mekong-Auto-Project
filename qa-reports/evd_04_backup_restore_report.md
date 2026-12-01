# Bằng chứng Diễn tập Sao lưu & Khôi phục PostgreSQL 17 UTF-8 (`EVD_04`) — Mekong Auto 3S

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S — Hệ thống Quản lý Đại lý Ô tô 3S (Đề tài 16) |
| **Phụ trách** | Mai Xuân Hiển (SV10 — QA Automation & DevOps) |
| **Công cụ diễn tập** | `devops/scripts/backup-db.ps1` & `devops/scripts/restore-db.ps1` trên Windows PowerShell + PostgreSQL `17.11` (`mekong-postgres-17`) |
| **Ngày thực thi** | `01/12/2026` (Snapshot: `devops/backups/20261201_235005/`) |
| **Kết quả tổng hợp** | **ĐẠT 100% (PASS)** — Sao lưu trọn vẹn **6 / 6 CSDL (`8,210.22 KB`)**, khôi phục thành công cả hai luồng (tạo mới độc lập + ghi đè trực tiếp có ngắt kết nối), **khớp 100% MD5 nội dung & bảo toàn dấu tiếng Việt UTF-8 không vỡ ký tự / không BOM**. |

---

## 1. Kết quả Sao lưu toàn bộ 6 CSDL (`backup-db.ps1`)

Lệnh thực thi:
```powershell
powershell -ExecutionPolicy Bypass -File devops/scripts/backup-db.ps1
```

| STT | Cơ sở dữ liệu | Trạng thái | Dung lượng `.sql` | Tệp đích (được chặn trong `.gitignore`) |
| :-: | :--- | :---: | :---: | :--- |
| 1 | `mekong_identity` | **OK** | `34.50 KB` | `devops/backups/20261201_235005/mekong_identity.sql` |
| 2 | `mekong_vehicle` | **OK** | `131.54 KB` | `devops/backups/20261201_235005/mekong_vehicle.sql` |
| 3 | `mekong_sales` | **OK** | `862.87 KB` | `devops/backups/20261201_235005/mekong_sales.sql` |
| 4 | `mekong_workshop` | **OK** | `5,891.44 KB` | `devops/backups/20261201_235005/mekong_workshop.sql` |
| 5 | `mekong_parts` | **OK** | `1,276.02 KB` | `devops/backups/20261201_235005/mekong_parts.sql` |
| 6 | `mekong_finance` | **OK** | `13.85 KB` | `devops/backups/20261201_235005/mekong_finance.sql` |
| | **TỔNG CỘNG** | **6 / 6 OK (`EXIT 0`)** | **`8,210.22 KB` (~8.02 MB)** | Tự động giữ tối đa `-KeepLatest 5` bản gần nhất |

> **Cơ chế chống lỗi UTF-8 trên Windows:** `backup-db.ps1` chạy `pg_dump --encoding=UTF8 --clean --if-exists --no-owner --no-privileges -f /tmp/...` trực tiếp bên trong container Linux và dùng `docker cp` kéo ra host Windows (tuyệt đối không dùng pipe `>` của PowerShell gây ghi đè UTF-16LE/BOM).

---

## 2. Kết quả Diễn tập Khôi phục & Đối chiếu MD5 Tiếng Việt UTF-8 (`restore-db.ps1`)

Diễn tập kiểm chứng cả 2 kịch bản khôi phục thực tế:
1. **Khôi phục độc lập sang CSDL diễn tập (`mekong_drill_*`):** Nạp bản sao lưu `mekong_identity.sql`, `mekong_parts.sql` (>6.000 dòng) và `mekong_sales.sql` qua `docker cp` + `psql -v ON_ERROR_STOP=1 -f` để so khớp số dòng, ký tự tiếng Việt có dấu và mã băm MD5 toàn cột văn bản với CSDL sống.
2. **Khôi phục ghi đè trực tiếp (`in-place`):** Khôi phục đè `mekong_finance.sql` trực tiếp lên `mekong_finance` để kiểm chứng cơ chế ngắt kết nối (`pg_terminate_backend`) + `--clean --if-exists` hoàn tất `EXIT 0`.

| CSDL nguồn vs CSDL diễn tập | Bảng đối chiếu | Số dòng nguồn / khôi phục | Mã băm MD5 toàn cột tiếng Việt (Nguồn / Khôi phục) | Mẫu tiếng Việt UTF-8 xác minh | Kết quả |
| :--- | :--- | :---: | :---: | :--- | :---: |
| `mekong_identity` ↔ `mekong_drill_identity` | `public.users` | `14` / `14` | `c5a98dbff808784a682f3b5c07fdaf84` = `c5a98dbff808784a682f3b5c07fdaf84` | `Nguyễn Văn An` | **KHỚP 100%** |
| `mekong_parts` ↔ `mekong_drill_parts` | `public.parts` | `6,002` / `6,002` | `899365d3453e5061fd7ea2b0b489f1cf` = `899365d3453e5061fd7ea2b0b489f1cf` | `Phụ tùng kiểm thử Race Condition k6 (...)` | **KHỚP 100%** |
| `mekong_sales` ↔ `mekong_drill_sales` | `public.customers` | `424` / `424` | `0eed792262c3c103e2368c7c66308a1f` = `0eed792262c3c103e2368c7c66308a1f` | `Nguyễn Minh Quân (RBAC Sales)` | **KHỚP 100%** |
| `mekong_finance` *(ghi đè trực tiếp)* | Toàn bộ schema | `EXIT 0` | `pg_terminate_backend` + `--clean --if-exists` không lỗi | Encoding `UTF8` (`en_US.utf8`) | **PASS** |

- Sau khi đối chiếu khớp 100%, cả 3 CSDL diễn tập tạm (`mekong_drill_identity`, `mekong_drill_parts`, `mekong_drill_sales`) đã được xóa sạch (`DROP DATABASE`), hệ thống PostgreSQL giữ nguyên đúng 6 CSDL chính thức.

---

## 3. Lệnh tái chạy diễn tập nhanh

```powershell
# 1. Sao lưu cả 6 CSDL:
powershell -ExecutionPolicy Bypass -File devops/scripts/backup-db.ps1

# 2. Khôi phục thử 1 CSDL sang DB tạm không ảnh hưởng dữ liệu thật:
powershell -ExecutionPolicy Bypass -File devops/scripts/restore-db.ps1 `
  -BackupFile devops\backups\<timestamp>\mekong_identity.sql `
  -Database mekong_drill_identity -Force

# 3. Xóa DB tạm sau khi kiểm tra:
docker exec mekong-postgres-17 psql -U postgres -d postgres -c "DROP DATABASE IF EXISTS mekong_drill_identity;"
```
