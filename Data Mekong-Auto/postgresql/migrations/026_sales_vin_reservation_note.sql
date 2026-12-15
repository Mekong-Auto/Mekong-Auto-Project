ALTER TABLE public.vin_reservations
    ADD COLUMN IF NOT EXISTS note VARCHAR(500) NULL;
