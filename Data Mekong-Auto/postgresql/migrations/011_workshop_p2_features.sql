ALTER TABLE public.maintenance_packages
    ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS code VARCHAR(64),
    ADD COLUMN IF NOT EXISTS name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS mileage_milestone INTEGER,
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS estimated_cost NUMERIC(15,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS recommended_items JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

UPDATE public.maintenance_packages
SET id = COALESCE(id, gen_random_uuid()),
    name = COALESCE(name, package_name),
    estimated_cost = COALESCE(estimated_cost, 0),
    recommended_items = COALESCE(recommended_items, '[]'::jsonb),
    active = COALESCE(active, TRUE),
    created_at = COALESCE(created_at, NOW())
WHERE id IS NULL OR name IS NULL OR estimated_cost IS NULL OR recommended_items IS NULL
   OR active IS NULL OR created_at IS NULL;

ALTER TABLE public.maintenance_packages
    ALTER COLUMN id SET NOT NULL,
    ALTER COLUMN mileage_milestone SET NOT NULL,
    ALTER COLUMN name SET NOT NULL;

ALTER TABLE public.maintenance_packages
    ALTER COLUMN model_id DROP NOT NULL,
    ALTER COLUMN package_name DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_maintenance_packages_id
    ON public.maintenance_packages(id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_maintenance_packages_code
    ON public.maintenance_packages(code);

CREATE TABLE IF NOT EXISTS public.csat_surveys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_card_id UUID NOT NULL UNIQUE REFERENCES public.job_cards(job_card_id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    submitted_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.service_appointments
    ADD COLUMN IF NOT EXISTS note TEXT,
    ADD COLUMN IF NOT EXISTS license_plate VARCHAR(16),
    ADD COLUMN IF NOT EXISTS appointment_code VARCHAR(32);

ALTER TABLE public.workshop_personnel
    ADD COLUMN IF NOT EXISTS phone VARCHAR(32);

ALTER TABLE public.service_quotations
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS customer_rejected_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS is_current BOOLEAN NOT NULL DEFAULT TRUE;

WITH ranked AS (
    SELECT quotation_id,
           ROW_NUMBER() OVER (
               PARTITION BY job_card_id
               ORDER BY quotation_version DESC, updated_at DESC NULLS LAST, created_at DESC NULLS LAST, quotation_id DESC
           ) AS rn
    FROM public.service_quotations
)
UPDATE public.service_quotations q
SET is_current = (r.rn = 1)
FROM ranked r
WHERE q.quotation_id = r.quotation_id;

CREATE UNIQUE INDEX IF NOT EXISTS ux_service_quotations_one_current
    ON public.service_quotations(job_card_id)
    WHERE is_current;

CREATE UNIQUE INDEX IF NOT EXISTS ux_service_appointments_code
    ON public.service_appointments(appointment_code);

ALTER TABLE public.customer_vehicles
    ADD COLUMN IF NOT EXISTS delivered_at DATE,
    ADD COLUMN IF NOT EXISTS model_code VARCHAR(64);

CREATE TABLE IF NOT EXISTS public.recall_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_code VARCHAR(64) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    default_task_name VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.recall_campaigns
    ADD COLUMN IF NOT EXISTS required_part_code VARCHAR(64),
    ADD COLUMN IF NOT EXISTS labor_hours NUMERIC(8,2),
    ADD COLUMN IF NOT EXISTS issued_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.recall_campaign_vins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES public.recall_campaigns(id) ON DELETE CASCADE,
    vin VARCHAR(17) NOT NULL,
    invited BOOLEAN NOT NULL DEFAULT FALSE,
    invited_at TIMESTAMPTZ,
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (campaign_id, vin)
);

INSERT INTO public.maintenance_packages
    (code, name, mileage_milestone, description, estimated_cost, recommended_items)
VALUES
    ('MAINT-5000', 'Bảo dưỡng 5.000 km', 5000, 'Bảo dưỡng định kỳ cơ bản', 500000, '["Thay dầu động cơ","Kiểm tra tổng quát"]'::jsonb),
    ('MAINT-10000', 'Bảo dưỡng 10.000 km', 10000, 'Bảo dưỡng định kỳ tiêu chuẩn', 1200000, '["Thay dầu động cơ","Thay lọc dầu","Kiểm tra phanh"]'::jsonb),
    ('MAINT-20000', 'Bảo dưỡng 20.000 km', 20000, 'Bảo dưỡng mở rộng', 2500000, '["Thay dầu động cơ","Thay lọc gió","Kiểm tra hệ thống treo"]'::jsonb),
    ('MAINT-40000', 'Bảo dưỡng 40.000 km', 40000, 'Bảo dưỡng lớn', 5000000, '["Thay dầu động cơ","Thay lọc gió","Thay dầu hộp số","Kiểm tra toàn diện"]'::jsonb)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    mileage_milestone = EXCLUDED.mileage_milestone,
    description = EXCLUDED.description,
    estimated_cost = EXCLUDED.estimated_cost,
    recommended_items = EXCLUDED.recommended_items,
    active = TRUE;

INSERT INTO public.recall_campaigns
    (campaign_code, title, description, default_task_name, status)
VALUES
    ('RECALL-DEMO-001', 'Kiểm tra an toàn hệ thống phanh', 'Chiến dịch triệu hồi mẫu cho dữ liệu demo',
     'Hạng mục triệu hồi: kiểm tra hệ thống phanh', 'ACTIVE')
ON CONFLICT (campaign_code) DO UPDATE SET
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    default_task_name = EXCLUDED.default_task_name,
    status = EXCLUDED.status;

INSERT INTO public.recall_campaign_vins (campaign_id, vin)
SELECT c.id, v.vin
FROM public.recall_campaigns c
CROSS JOIN (VALUES
    ('RL4BZ3CDX00000001'),
    ('RL4BZ3CDX00000002')
) AS v(vin)
WHERE c.campaign_code = 'RECALL-DEMO-001'
ON CONFLICT (campaign_id, vin) DO NOTHING;

CREATE INDEX IF NOT EXISTS ix_recall_campaign_vins_vin_resolved
    ON public.recall_campaign_vins(vin, resolved);
CREATE INDEX IF NOT EXISTS ix_recall_campaign_vins_campaign_invited
    ON public.recall_campaign_vins(campaign_id, invited);
CREATE INDEX IF NOT EXISTS ix_csat_surveys_created_at
    ON public.csat_surveys(created_at);
CREATE INDEX IF NOT EXISTS ix_job_cards_status_vin
    ON public.job_cards(status, vin);
