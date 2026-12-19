-- Migration 043: Backfill handed_off_at/handed_off_by cho các phiếu đã qua bàn giao và seed 1 phiếu mẫu hoàn chỉnh cho tech.staff01 + foreman.qc.
-- Idempotent: có thể chạy lại nhiều lần không lỗi và không vi phạm unique index mở theo VIN/Reception.
BEGIN;

-- 1. Backfill handed_off_at và handed_off_by (chỉ gán handed_off_by nếu tồn tại trong workshop_personnel để đảm bảo FK)
UPDATE public.job_cards jc
SET handed_off_at = COALESCE(jc.start_time, jc.created_at),
    handed_off_by = COALESCE(
        jc.handed_off_by,
        (SELECT wp.personnel_id
         FROM public.workshop_personnel wp
         WHERE wp.personnel_id = jc.service_advisor_id)
    )
WHERE jc.status NOT IN ('DRAFT', 'CANCELLED')
  AND jc.handed_off_at IS NULL;

-- 2. Đảm bảo nhân sự lõi và xe demo tồn tại (phòng trường hợp migration chạy trước seed trên DB mới)
INSERT INTO public.workshop_personnel (personnel_id, full_name, role_code, phone, login_username)
VALUES
    ('11111111-1111-4111-8111-111111111106', 'Cố vấn dịch vụ demo', 'SERVICE_ADVISOR', '0900000001', 'service.advisor'),
    ('11111111-1111-4111-8111-111111111107', 'Quản đốc xưởng demo', 'FOREMAN_QC', '0900000002', 'foreman.qc'),
    ('11111111-1111-4111-8111-111111111108', 'Kỹ thuật viên A demo', 'TECHNICIAN', '0900000003', 'tech.staff01')
ON CONFLICT (personnel_id) DO NOTHING;

INSERT INTO public.customer_vehicles
    (vin, license_plate, customer_id, customer_name, customer_phone, brand, model, variant, color,
     production_year, current_mileage, warranty_end_date, warranty_km_limit, delivered_at, model_code)
VALUES
    ('RL4BZ3CDX00000014', '51A-TEST14', '11111111-1111-4111-8111-111111111201',
     'Nguyễn Văn An', '0908111222', 'Toyota', 'Vios', '1.5G CVT', 'Bạc',
     2026, 15000, CURRENT_DATE + INTERVAL '3 years', 100000,
     CURRENT_DATE - INTERVAL '30 days', 'VIOS')
ON CONFLICT (vin) DO NOTHING;

-- 3. Seed phiếu Reception mẫu đã chốt RECEIVED (chỉ chèn khi VIN chưa có Job Card mở khác)
INSERT INTO public.receptions
    (id, reception_code, reception_type, appointment_id, vin, customer_id, status,
     check_in_note, handed_over_by, safety_warning_flag, exterior_checklist,
     odometer_at_reception, fuel_level, created_by,
     customer_acknowledged, customer_acknowledged_by, customer_acknowledged_at,
     received_at, received_by, created_at, updated_at)
SELECT 'd4300001-0000-4000-8000-000000000001'::uuid,
       'REC-DEMO-DISPATCH-001',
       'WALK_IN',
       NULL,
       'RL4BZ3CDX00000014',
       '11111111-1111-4111-8111-111111111201'::uuid,
       'RECEIVED',
       'Phiếu tiếp nhận mẫu đã bàn giao xưởng cho KTV tech.staff01.',
       'Nguyễn Văn An',
       FALSE,
       '["Ngoại thất nguyên vẹn","Kính chắn gió không nứt","Đủ lốp dự phòng"]'::jsonb,
       15000,
       'HALF',
       'service.advisor',
       TRUE,
       'service.advisor',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '2 hours',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '2 hours',
       'service.advisor',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '2 hours 30 minutes',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '2 hours'
WHERE NOT EXISTS (
    SELECT 1
    FROM public.job_cards jc
    WHERE jc.vin = 'RL4BZ3CDX00000014'
      AND jc.status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED')
      AND jc.job_card_id <> 'd4300002-0000-4000-8000-000000000001'::uuid
)
ON CONFLICT DO NOTHING;

INSERT INTO public.reception_status_history
    (id, reception_id, event_type, previous_status, new_status, actor_identifier, actor_role, reason, changed_at)
SELECT h.id,
       'd4300001-0000-4000-8000-000000000001'::uuid,
       h.event_type,
       h.previous_status,
       h.new_status,
       'service.advisor',
       'SERVICE_ADVISOR',
       h.reason,
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - h.offset_interval
FROM (VALUES
    ('d4300006-0000-4000-8000-000000000001'::uuid, 'CREATED', NULL, 'CHECKING',
     'Tiếp nhận xe mẫu tại xưởng.', INTERVAL '2 hours 30 minutes'),
    ('d4300006-0000-4000-8000-000000000002'::uuid, 'RECEIVED', 'CHECKING', 'RECEIVED',
     'Khách đã ký xác nhận bàn giao.', INTERVAL '2 hours')
) AS h(id, event_type, previous_status, new_status, reason, offset_interval)
WHERE EXISTS (SELECT 1 FROM public.receptions r WHERE r.id = 'd4300001-0000-4000-8000-000000000001'::uuid)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.service_request_items
    (id, reception_id, item_type, item_code, name_snapshot, description,
     diagnosis_status, approval_status, repair_authorized, approval_reason,
     approved_by, approved_at, created_at, updated_at)
SELECT item.id,
       'd4300001-0000-4000-8000-000000000001'::uuid,
       item.item_type,
       item.item_code,
       item.name_snapshot,
       item.description,
       'COMPLETED',
       'ACCEPTED',
       TRUE,
       'Khách hàng xác nhận thực hiện.',
       '11111111-1111-4111-8111-111111111201',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '2 hours',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '2 hours 20 minutes',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '2 hours'
FROM (VALUES
    ('d4300003-0000-4000-8000-000000000001'::uuid, 'OPERATION', 'OIL_CHANGE',
     'Thay dầu động cơ', 'Thay dầu động cơ định kỳ 15.000 km.'),
    ('d4300003-0000-4000-8000-000000000002'::uuid, 'REPAIR', 'CABIN_AIR_FILTER_REPLACEMENT',
     'Thay lọc gió điều hoà', 'Lọc gió điều hoà bám bụi, cần thay mới.'),
    ('d4300003-0000-4000-8000-000000000003'::uuid, 'REPAIR', 'FRONT_BRAKE_PAD_REPLACEMENT',
     'Thay má phanh trước', 'Má phanh trước mòn sát giới hạn, cần thay thế.')
) AS item(id, item_type, item_code, name_snapshot, description)
WHERE EXISTS (SELECT 1 FROM public.receptions r WHERE r.id = 'd4300001-0000-4000-8000-000000000001'::uuid)
ON CONFLICT (id) DO NOTHING;

-- 4. Seed Job Card mẫu đã bàn giao qua Reception (handed_off_at IS NOT NULL, gán khoang & KTV chính tech.staff01)
WITH demo_bay AS (
    SELECT COALESCE(
        (SELECT bay_id FROM public.service_bays WHERE bay_number = 'BAY-15' AND is_active = TRUE LIMIT 1),
        (SELECT bay_id FROM public.service_bays WHERE is_active = TRUE ORDER BY bay_id ASC LIMIT 1)
    ) AS bay_id
)
INSERT INTO public.job_cards
    (job_card_id, job_card_number, reception_id, vin, customer_id,
     service_advisor_id, foreman_id, intake_odometer, fuel_level, intake_images,
     initial_symptoms, service_type, status, primary_bay_id,
     lead_technician_id, handed_off_at, handed_off_by,
     start_time, end_time, promised_at, created_at)
SELECT 'd4300002-0000-4000-8000-000000000001'::uuid,
       'JC-DEMO-DISPATCH-001',
       'd4300001-0000-4000-8000-000000000001'::uuid,
       'RL4BZ3CDX00000014',
       '11111111-1111-4111-8111-111111111201'::uuid,
       '11111111-1111-4111-8111-111111111106'::uuid,
       '11111111-1111-4111-8111-111111111107'::uuid,
       15000,
       'HALF',
       '[]',
       'Toyota Vios: thay dầu động cơ, lọc gió điều hoà và má phanh trước (phiếu mẫu điều phối).',
       'GENERAL_REPAIR',
       'IN_PROGRESS',
       demo_bay.bay_id,
       '11111111-1111-4111-8111-111111111108'::uuid,
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '1 hour 45 minutes',
       '11111111-1111-4111-8111-111111111106'::uuid,
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '1 hour 45 minutes',
       NULL,
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') + INTERVAL '6 hours',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '1 hour 45 minutes'
FROM demo_bay
WHERE demo_bay.bay_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.receptions r WHERE r.id = 'd4300001-0000-4000-8000-000000000001'::uuid)
  AND NOT EXISTS (
      SELECT 1
      FROM public.job_cards jc
      WHERE jc.vin = 'RL4BZ3CDX00000014'
        AND jc.status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED')
        AND jc.job_card_id <> 'd4300002-0000-4000-8000-000000000001'::uuid
  )
ON CONFLICT DO NOTHING;

-- 5. Seed 3 task DISPATCHED cho tech.staff01 đủ technician_id + bay_id + operation_code
WITH demo_bay AS (
    SELECT COALESCE(
        (SELECT bay_id FROM public.service_bays WHERE bay_number = 'BAY-15' AND is_active = TRUE LIMIT 1),
        (SELECT bay_id FROM public.service_bays WHERE is_active = TRUE ORDER BY bay_id ASC LIMIT 1)
    ) AS bay_id
)
INSERT INTO public.job_tasks
    (task_id, job_card_id, bay_id, technician_id, task_name, operation_code,
     standard_labor_hours, hourly_rate, status, task_type, approval_status,
     approval_origin, source_type, billing_party, source_request_item_id, notes, updated_at)
SELECT t.task_id,
       'd4300002-0000-4000-8000-000000000001'::uuid,
       demo_bay.bay_id,
       '11111111-1111-4111-8111-111111111108'::uuid,
       t.task_name,
       so.operation_code,
       t.labor_hours,
       t.hourly_rate,
       'DISPATCHED',
       t.task_type,
       'APPROVED',
       'RECEPTION_ADDON',
       'RECEPTION_REQUEST',
       'CUSTOMER',
       t.source_request_item_id,
       t.notes,
       NOW()
FROM demo_bay
CROSS JOIN (VALUES
    ('d4300004-0000-4000-8000-000000000001'::uuid, 'OIL_CHANGE', 'Thay dầu động cơ',
     0.50::numeric(4,2), 350000.00::numeric(15,2), 'MAINTENANCE',
     'd4300003-0000-4000-8000-000000000001'::uuid, 'Thay dầu động cơ định kỳ 15.000 km.'),
    ('d4300004-0000-4000-8000-000000000002'::uuid, 'CABIN_AIR_FILTER_REPLACEMENT', 'Thay lọc gió điều hoà',
     0.30::numeric(4,2), 350000.00::numeric(15,2), 'REPAIR',
     'd4300003-0000-4000-8000-000000000002'::uuid, 'Lọc gió điều hoà bám bụi, cần thay mới.'),
    ('d4300004-0000-4000-8000-000000000003'::uuid, 'FRONT_BRAKE_PAD_REPLACEMENT', 'Thay má phanh trước',
     1.00::numeric(4,2), 350000.00::numeric(15,2), 'REPAIR',
     'd4300003-0000-4000-8000-000000000003'::uuid, 'Má phanh trước mòn sát giới hạn, cần thay thế.')
) AS t(task_id, op_code, task_name, labor_hours, hourly_rate, task_type, source_request_item_id, notes)
LEFT JOIN public.service_operations so ON so.operation_code = t.op_code
WHERE demo_bay.bay_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.job_cards jc WHERE jc.job_card_id = 'd4300002-0000-4000-8000-000000000001'::uuid)
ON CONFLICT (task_id) DO NOTHING;

-- 6. Seed 1 báo giá xưởng DRAFT (1.80h * 350.000 = 630.000, VAT 10% = 63.000, tổng = 693.000)
INSERT INTO public.service_quotations
    (quotation_id, job_card_id, total_labor_cost, total_parts_cost, total_inspection_fee,
     tax_amount, grand_total, parts_items, status, quotation_version, is_current, created_at, updated_at)
SELECT 'd4300005-0000-4000-8000-000000000001'::uuid,
       'd4300002-0000-4000-8000-000000000001'::uuid,
       630000.00,
       0.00,
       0.00,
       63000.00,
       693000.00,
       '[]'::jsonb,
       'DRAFT',
       1,
       TRUE,
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '1 hour 30 minutes',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '1 hour 30 minutes'
WHERE EXISTS (SELECT 1 FROM public.job_cards jc WHERE jc.job_card_id = 'd4300002-0000-4000-8000-000000000001'::uuid)
  AND NOT EXISTS (
      SELECT 1 FROM public.service_quotations sq
      WHERE sq.job_card_id = 'd4300002-0000-4000-8000-000000000001'::uuid
        AND sq.is_current = TRUE
  )
ON CONFLICT (quotation_id) DO NOTHING;

INSERT INTO public.job_card_status_history (job_card_id, status, changed_at, changed_by)
SELECT 'd4300002-0000-4000-8000-000000000001'::uuid,
       'IN_PROGRESS',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '1 hour 45 minutes',
       'service.advisor'
WHERE EXISTS (SELECT 1 FROM public.job_cards jc WHERE jc.job_card_id = 'd4300002-0000-4000-8000-000000000001'::uuid)
  AND NOT EXISTS (
      SELECT 1 FROM public.job_card_status_history h
      WHERE h.job_card_id = 'd4300002-0000-4000-8000-000000000001'::uuid
        AND h.status = 'IN_PROGRESS'
  );

COMMIT;
