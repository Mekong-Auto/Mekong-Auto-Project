BEGIN;

ALTER TABLE public.customers
    ADD COLUMN IF NOT EXISTS sales_staff_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_customers_sales_staff_id
    ON public.customers(sales_staff_id);

COMMIT;
