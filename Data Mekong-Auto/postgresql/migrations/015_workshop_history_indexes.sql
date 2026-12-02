CREATE INDEX IF NOT EXISTS ix_job_cards_vin_status_end_time
    ON public.job_cards(vin, status, end_time DESC);

CREATE INDEX IF NOT EXISTS ix_service_quotations_approved_history
    ON public.service_quotations(job_card_id, customer_approved_at DESC)
    WHERE status = 'APPROVED';

CREATE INDEX IF NOT EXISTS ix_job_tasks_job_card_history
    ON public.job_tasks(job_card_id);
