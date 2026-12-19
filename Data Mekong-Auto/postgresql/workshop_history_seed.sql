BEGIN;

UPDATE public.service_quotations
SET is_current = FALSE
WHERE job_card_id = '77777777-7777-7777-7777-777777777777'
  AND is_current
  AND quotation_id <> '51000004-1000-4000-8000-000000000001';

INSERT INTO public.service_quotations
    (quotation_id, job_card_id, total_labor_cost, total_parts_cost, tax_amount, grand_total,
     customer_approved_at, parts_items, rejection_reason, status,
     quotation_version, is_current, created_at, updated_at)
SELECT '51000004-1000-4000-8000-000000000001',
       job_card_id, 2000000, 0, 200000, 2200000,
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '4 days',
       '[]'::jsonb, NULL, 'APPROVED', 4, TRUE,
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '5 days',
       (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '4 days'
FROM public.job_cards
WHERE job_card_id = '77777777-7777-7777-7777-777777777777'
ON CONFLICT (quotation_id) DO UPDATE SET
    job_card_id = EXCLUDED.job_card_id,
    total_labor_cost = EXCLUDED.total_labor_cost,
    total_parts_cost = EXCLUDED.total_parts_cost,
    tax_amount = EXCLUDED.tax_amount,
    grand_total = EXCLUDED.grand_total,
    customer_approved_at = EXCLUDED.customer_approved_at,
    parts_items = EXCLUDED.parts_items,
    rejection_reason = EXCLUDED.rejection_reason,
    status = EXCLUDED.status,
    quotation_version = EXCLUDED.quotation_version,
    is_current = EXCLUDED.is_current,
    created_at = EXCLUDED.created_at,
    updated_at = EXCLUDED.updated_at;

WITH capacity AS (
    SELECT GREATEST(3000 - COUNT(*), 0)::INTEGER AS remaining
    FROM public.job_cards
),
candidate_cards AS (
    SELECT sequence_number,
           'JC-HISTORY-' || LPAD(sequence_number::TEXT, 4, '0') AS job_card_number
    FROM generate_series(1, 3000) AS series(sequence_number)
    WHERE NOT EXISTS (
        SELECT 1
        FROM public.job_cards existing
        WHERE existing.job_card_number =
              'JC-HISTORY-' || LPAD(sequence_number::TEXT, 4, '0')
    )
    ORDER BY sequence_number
    LIMIT (SELECT remaining FROM capacity)
),
vehicle_pool AS (
    SELECT vin,
           customer_id,
           current_mileage,
           ROW_NUMBER() OVER (ORDER BY vin) AS vehicle_number,
           COUNT(*) OVER () AS vehicle_count
    FROM public.customer_vehicles
),
history_cards AS (
    SELECT md5('mekong-history-card:' || candidate.job_card_number)::UUID AS job_card_id,
           candidate.job_card_number,
           vehicle_pool.vin,
           vehicle_pool.customer_id,
           vehicle_pool.current_mileage,
           (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')
               - candidate.sequence_number * INTERVAL '1 day' AS created_at
    FROM candidate_cards candidate
    JOIN vehicle_pool
      ON vehicle_pool.vehicle_number =
         ((candidate.sequence_number - 1) % vehicle_pool.vehicle_count) + 1
),
inserted_cards AS (
    INSERT INTO public.job_cards
        (job_card_id, job_card_number, vin, customer_id, service_advisor_id, foreman_id,
         intake_odometer, fuel_level, intake_images, initial_symptoms, service_type, status,
         start_time, end_time, promised_at, created_at)
    SELECT history_cards.job_card_id,
           history_cards.job_card_number,
           history_cards.vin,
           history_cards.customer_id,
           '11111111-1111-4111-8111-111111111106',
           '11111111-1111-4111-8111-111111111107',
           history_cards.current_mileage,
           'HALF',
           '[]',
           'Bảo dưỡng định kỳ; dữ liệu lịch sử demo.',
           'PERIODIC_MAINTENANCE',
           'COMPLETED',
           history_cards.created_at + INTERVAL '1 hour',
           history_cards.created_at + INTERVAL '10 hours',
           history_cards.created_at + INTERVAL '12 hours',
           history_cards.created_at
    FROM history_cards
    ON CONFLICT (job_card_number) DO NOTHING
    RETURNING job_card_id, vin, customer_id, created_at
),
inserted_tasks AS (
    INSERT INTO public.job_tasks
        (task_id, job_card_id, bay_id, technician_id, task_name, standard_labor_hours,
         hourly_rate, status, started_at, finished_at)
    SELECT md5('mekong-history-task:' || inserted_cards.job_card_id::TEXT || ':'
               || task_number::TEXT)::UUID,
           inserted_cards.job_card_id,
           NULL,
           CASE WHEN task_number = 1
                THEN '11111111-1111-4111-8111-111111111108'::UUID
                ELSE '11111111-1111-4111-8111-111111111113'::UUID
           END,
           CASE WHEN task_number = 1 THEN 'Bảo dưỡng định kỳ' ELSE 'Kiểm tra an toàn xe' END,
           CASE WHEN task_number = 1 THEN 1.00 ELSE 0.50 END,
           350000,
           'FINISHED',
           inserted_cards.created_at + INTERVAL '1 hour',
           inserted_cards.created_at + INTERVAL '3 hours'
    FROM inserted_cards
    CROSS JOIN generate_series(1, 2) AS tasks(task_number)
    ON CONFLICT (task_id) DO NOTHING
    RETURNING job_card_id
),
inserted_quotations AS (
    INSERT INTO public.service_quotations
        (quotation_id, job_card_id, total_labor_cost, total_parts_cost, tax_amount, grand_total,
         customer_approved_at, parts_items, rejection_reason, status,
         quotation_version, is_current, created_at, updated_at)
    SELECT md5('mekong-history-quotation:' || inserted_cards.job_card_id::TEXT)::UUID,
           inserted_cards.job_card_id, 525000, 0, 52500, 577500,
           inserted_cards.created_at + INTERVAL '30 minutes',
           '[]'::jsonb, NULL, 'APPROVED', 4, TRUE,
           inserted_cards.created_at + INTERVAL '15 minutes',
           inserted_cards.created_at + INTERVAL '30 minutes'
    FROM inserted_cards
    ON CONFLICT (quotation_id) DO NOTHING
    RETURNING job_card_id
),
inserted_qc AS (
    INSERT INTO public.qc_inspections
        (qc_id, job_card_id, inspector_id, test_drive_required, checklist_items,
         result, failure_reason, inspected_at)
    SELECT md5('mekong-history-qc:' || inserted_cards.job_card_id::TEXT)::UUID,
           inserted_cards.job_card_id,
           '11111111-1111-4111-8111-111111111107',
           TRUE,
           '[{"item":"Lịch sử kiểm tra xe","passed":true},{"item":"Chạy thử","passed":true}]'::jsonb,
           'PASSED',
           NULL,
           inserted_cards.created_at + INTERVAL '9 hours'
    FROM inserted_cards
    ON CONFLICT (qc_id) DO NOTHING
    RETURNING job_card_id
),
inserted_history AS (
    INSERT INTO public.job_card_status_history(job_card_id, status, changed_at, changed_by)
    SELECT inserted_cards.job_card_id, states.status, inserted_cards.created_at + states.offset_time, 'history-seed'
    FROM inserted_cards
    CROSS JOIN (VALUES
        ('INTAKE', INTERVAL '0 hours'),
        ('QUOTED', INTERVAL '15 minutes'),
        ('CUSTOMER_APPROVED', INTERVAL '30 minutes'),
        ('IN_PROGRESS', INTERVAL '1 hour'),
        ('QC_PENDING', INTERVAL '8 hours'),
        ('QC_PASSED', INTERVAL '9 hours'),
        ('PAYMENT_PENDING', INTERVAL '9 hours 30 minutes'),
        ('COMPLETED', INTERVAL '10 hours')
    ) AS states(status, offset_time)
    RETURNING job_card_id
)
SELECT (SELECT COUNT(*) FROM inserted_cards) AS inserted_job_cards,
       (SELECT COUNT(*) FROM inserted_tasks) AS inserted_tasks,
       (SELECT COUNT(*) FROM inserted_quotations) AS inserted_quotations,
       (SELECT COUNT(*) FROM inserted_qc) AS inserted_qc_inspections,
       (SELECT COUNT(*) FROM inserted_history) AS inserted_history_rows;

DO $$
BEGIN
    IF (SELECT COUNT(*) FROM public.job_cards) < 3000 THEN
        RAISE EXCEPTION 'Workshop history seed expected at least 3000 job cards after seeding';
    END IF;
END $$;

ANALYZE public.job_cards;
ANALYZE public.job_tasks;
ANALYZE public.service_quotations;
ANALYZE public.qc_inspections;
ANALYZE public.job_card_status_history;

COMMIT;
