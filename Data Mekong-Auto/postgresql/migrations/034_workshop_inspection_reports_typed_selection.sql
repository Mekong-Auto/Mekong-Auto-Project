ALTER TABLE public.service_appointments
    ADD COLUMN IF NOT EXISTS inspection_package_code VARCHAR(32),
    ADD COLUMN IF NOT EXISTS inspection_system_codes JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.receptions
    ADD COLUMN IF NOT EXISTS inspection_package_code VARCHAR(32),
    ADD COLUMN IF NOT EXISTS inspection_system_codes JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_appointments_inspection_package'
    ) THEN
        ALTER TABLE public.service_appointments
            ADD CONSTRAINT fk_appointments_inspection_package
            FOREIGN KEY (inspection_package_code)
            REFERENCES public.inspection_packages(code);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_receptions_inspection_package'
    ) THEN
        ALTER TABLE public.receptions
            ADD CONSTRAINT fk_receptions_inspection_package
            FOREIGN KEY (inspection_package_code)
            REFERENCES public.inspection_packages(code);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.inspection_reports (
    inspection_report_id UUID PRIMARY KEY,
    job_card_id UUID NOT NULL,
    inspection_package_code VARCHAR(32) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT','SUBMITTED','ACCEPTED')),
    submitted_by UUID,
    submitted_at TIMESTAMP(3) WITHOUT TIME ZONE,
    foreman_accepted_by UUID,
    foreman_accepted_at TIMESTAMP(3) WITHOUT TIME ZONE,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_inspection_reports_job_card
        FOREIGN KEY (job_card_id) REFERENCES public.job_cards(job_card_id) ON DELETE CASCADE,
    CONSTRAINT fk_inspection_reports_package
        FOREIGN KEY (inspection_package_code) REFERENCES public.inspection_packages(code)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inspection_reports_open_job_card
    ON public.inspection_reports(job_card_id)
    WHERE status <> 'ACCEPTED';

CREATE TABLE IF NOT EXISTS public.inspection_report_items (
    report_item_id UUID PRIMARY KEY,
    inspection_report_id UUID NOT NULL,
    system_group_code VARCHAR(32) NOT NULL,
    item_code VARCHAR(64),
    item_name VARCHAR(255) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'NOT_CHECKED'
        CHECK (status IN ('PASS','NEEDS_WORK','NOT_CHECKED')),
    findings TEXT,
    measurements JSONB NOT NULL DEFAULT '{}'::jsonb,
    assigned_technician_id UUID,
    submitted_by UUID,
    submitted_at TIMESTAMP(3) WITHOUT TIME ZONE,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_inspection_report_items_report
        FOREIGN KEY (inspection_report_id) REFERENCES public.inspection_reports(inspection_report_id) ON DELETE CASCADE,
    CONSTRAINT fk_inspection_report_items_group
        FOREIGN KEY (system_group_code) REFERENCES public.inspection_groups(code),
    CONSTRAINT fk_inspection_report_items_technician
        FOREIGN KEY (assigned_technician_id) REFERENCES public.workshop_personnel(personnel_id)
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_job_tasks_source_report_item'
    ) THEN
        ALTER TABLE public.job_tasks
            ADD CONSTRAINT fk_job_tasks_source_report_item
            FOREIGN KEY (source_report_item_id)
            REFERENCES public.inspection_report_items(report_item_id);
    END IF;
END $$;
