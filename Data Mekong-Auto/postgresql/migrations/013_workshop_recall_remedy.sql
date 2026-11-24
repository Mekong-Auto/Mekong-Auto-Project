ALTER TABLE public.recall_campaigns
    ADD COLUMN IF NOT EXISTS remedy_type VARCHAR(32);

ALTER TABLE public.recall_campaign_vins
    ADD COLUMN IF NOT EXISTS completion_status VARCHAR(32) NOT NULL DEFAULT 'NOT_STARTED';

UPDATE public.recall_campaign_vins
SET completion_status = 'NOT_STARTED'
WHERE completion_status IS NULL;

UPDATE public.recall_campaigns
SET remedy_type = 'REPLACE_ALL'
WHERE campaign_code = 'RECALL-DEMO-001';
