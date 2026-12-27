-- Migration 052: Điều chỉnh tỷ lệ dữ liệu seed chiến dịch triệu hồi RC-2026-TAKATA-01 (50 VIN)
-- về đúng tỷ lệ Đề tài 16: 37 xe đã bán (có trong customer_vehicles) / 13 xe chưa bán hoặc ngoài đại lý.
-- Quy tắc:
--   - Không sửa file 048_workshop_dt16_seed_300_vins_and_recall.sql, không xóa/sửa bảng customer_vehicles.
--   - Giữ nguyên VIN ngoài hiện có (MR2KUAAG2N0056519) và VIN đang dùng trong bộ kiểm thử QA Postman (RL4BZ3CDX00000047).
--   - Thay đúng 12 VIN (RL4BZ3CDX00000037..046, RL4BZ3CDX00000048, RL4BZ3CDX00000049)
--     bằng 12 VIN hợp lệ của xe ngoài đại lý (RL4BZ3CDX90000001..RL4BZ3CDX90000012, không tồn tại trong customer_vehicles).
--   - Hoàn toàn idempotent khi replay tuần tự 004 -> 048 -> ... -> 052 trên cả Fresh DB lẫn Existing DB.
BEGIN;

-- 1. Gỡ 12 VIN thay thế khỏi recall_campaign_vins của chiến dịch RC-2026-TAKATA-01
--    (có bảo vệ khóa ngoại job_cards.recall_campaign_vin_id; không đụng tới customer_vehicles).
WITH replacement_map(old_vin, new_vin) AS (
    VALUES
        ('RL4BZ3CDX00000037', 'RL4BZ3CDX90000001'),
        ('RL4BZ3CDX00000038', 'RL4BZ3CDX90000002'),
        ('RL4BZ3CDX00000039', 'RL4BZ3CDX90000003'),
        ('RL4BZ3CDX00000040', 'RL4BZ3CDX90000004'),
        ('RL4BZ3CDX00000041', 'RL4BZ3CDX90000005'),
        ('RL4BZ3CDX00000042', 'RL4BZ3CDX90000006'),
        ('RL4BZ3CDX00000043', 'RL4BZ3CDX90000007'),
        ('RL4BZ3CDX00000044', 'RL4BZ3CDX90000008'),
        ('RL4BZ3CDX00000045', 'RL4BZ3CDX90000009'),
        ('RL4BZ3CDX00000046', 'RL4BZ3CDX90000010'),
        ('RL4BZ3CDX00000048', 'RL4BZ3CDX90000011'),
        ('RL4BZ3CDX00000049', 'RL4BZ3CDX90000012')
)
DELETE FROM public.recall_campaign_vins rcv
USING public.recall_campaigns c, replacement_map m
WHERE rcv.campaign_id = c.id
  AND c.campaign_code = 'RC-2026-TAKATA-01'
  AND rcv.vin = m.old_vin
  AND NOT EXISTS (
      SELECT 1
      FROM public.job_cards jc
      WHERE jc.recall_campaign_vin_id = rcv.id
  );

-- 2. Chèn 12 VIN ngoài đại lý tương ứng khi VIN cũ cùng cặp đã được gỡ.
--    Kết quả cuối: 50 VIN = 37 VIN khớp customer_vehicles (001..036, 047)
--                        + 13 VIN ngoài đại lý (MR2KUAAG2N0056519 + 90000001..90000012).
WITH replacement_map(old_vin, new_vin) AS (
    VALUES
        ('RL4BZ3CDX00000037', 'RL4BZ3CDX90000001'),
        ('RL4BZ3CDX00000038', 'RL4BZ3CDX90000002'),
        ('RL4BZ3CDX00000039', 'RL4BZ3CDX90000003'),
        ('RL4BZ3CDX00000040', 'RL4BZ3CDX90000004'),
        ('RL4BZ3CDX00000041', 'RL4BZ3CDX90000005'),
        ('RL4BZ3CDX00000042', 'RL4BZ3CDX90000006'),
        ('RL4BZ3CDX00000043', 'RL4BZ3CDX90000007'),
        ('RL4BZ3CDX00000044', 'RL4BZ3CDX90000008'),
        ('RL4BZ3CDX00000045', 'RL4BZ3CDX90000009'),
        ('RL4BZ3CDX00000046', 'RL4BZ3CDX90000010'),
        ('RL4BZ3CDX00000048', 'RL4BZ3CDX90000011'),
        ('RL4BZ3CDX00000049', 'RL4BZ3CDX90000012')
)
INSERT INTO public.recall_campaign_vins
    (campaign_id, vin, invited, resolved, completion_status)
SELECT c.id,
       m.new_vin,
       FALSE,
       FALSE,
       'NOT_STARTED'
FROM public.recall_campaigns c
CROSS JOIN replacement_map m
WHERE c.campaign_code = 'RC-2026-TAKATA-01'
  AND NOT EXISTS (
      SELECT 1
      FROM public.recall_campaign_vins existing_old
      WHERE existing_old.campaign_id = c.id
        AND existing_old.vin = m.old_vin
  )
ON CONFLICT (campaign_id, vin) DO NOTHING;

COMMIT;
