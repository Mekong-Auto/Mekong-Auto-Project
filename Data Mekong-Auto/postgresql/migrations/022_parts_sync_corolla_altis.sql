-- ============================================================================
-- Migration 022: Đồng bộ 8 dòng xe phụ tùng sang chuẩn [Corolla Altis]
-- Chuyển toàn bộ phụ tùng mang tiền tố [Raize] (từ seed cũ) hoặc [Corolla-Altis]
-- sang tiền tố chuẩn [Corolla Altis] để khớp catalog xe & VehicleDetailPage.
-- Idempotent: chạy lại nhiều lần chỉ UPDATE 0 dòng ở các lần sau.
-- ============================================================================

BEGIN;

UPDATE public.parts
SET part_name = regexp_replace(part_name, '^\[(Raize|Corolla-Altis)\]', '[Corolla Altis]')
WHERE part_name LIKE '[Raize]%'
   OR part_name LIKE '[Corolla-Altis]%';

COMMIT;
