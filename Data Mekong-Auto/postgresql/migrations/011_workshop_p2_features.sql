CREATE TABLE IF NOT EXISTS public.maintenance_packages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    mileage_milestone INTEGER NOT NULL CHECK (mileage_milestone > 0),
    description TEXT,
    estimated_cost NUMERIC(15,2) NOT NULL DEFAULT 0,
    recommended_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.csat_surveys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_card_id UUID NOT NULL UNIQUE REFERENCES public.job_cards(job_card_id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    submitted_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.recall_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_code VARCHAR(64) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    default_task_name VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.recall_campaigns
    (campaign_code, title, description, default_task_name, status)
VALUES
    ('RECALL-DEMO-001', 'Kiểm tra an toàn hệ thống phanh', 'Chiến dịch triệu hồi mẫu cho dữ liệu demo',
     'Hạng mục triệu hồi: kiểm tra hệ thống phanh', 'ACTIVE')
ON CONFLICT (campaign_code) DO NOTHING;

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
