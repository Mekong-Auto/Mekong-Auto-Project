ALTER TABLE public.parts_po_items
    ADD COLUMN IF NOT EXISTS target_job_card_id UUID NULL,
    ADD COLUMN IF NOT EXISTS target_part_request_id UUID NULL;

CREATE INDEX IF NOT EXISTS IX_parts_po_items_backorder_job_card
    ON public.parts_po_items(target_job_card_id);

CREATE INDEX IF NOT EXISTS IX_parts_po_items_backorder_request
    ON public.parts_po_items(target_part_request_id);

CREATE TABLE IF NOT EXISTS public.part_substitutes (
    part_id UUID NOT NULL,
    substitute_part_id UUID NOT NULL,
    notes VARCHAR(128) NULL,
    CONSTRAINT PK_part_substitutes PRIMARY KEY (part_id, substitute_part_id),
    CONSTRAINT FK_part_substitutes_part
        FOREIGN KEY (part_id) REFERENCES public.parts(part_id) ON DELETE CASCADE,
    CONSTRAINT FK_part_substitutes_substitute
        FOREIGN KEY (substitute_part_id) REFERENCES public.parts(part_id) ON DELETE RESTRICT,
    CONSTRAINT CK_part_substitutes_different CHECK (part_id <> substitute_part_id)
);

CREATE TABLE IF NOT EXISTS public.part_counter_sales (
    sale_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_number VARCHAR(32) NOT NULL UNIQUE,
    customer_id UUID NULL,
    warehouse_staff_id UUID NOT NULL,
    total_amount DECIMAL(15,2) NOT NULL CHECK (total_amount >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.part_counter_sale_items (
    item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id UUID NOT NULL,
    part_id UUID NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price DECIMAL(15,2) NOT NULL CHECK (unit_price >= 0),
    total_price DECIMAL(15,2) NOT NULL CHECK (total_price >= 0),
    CONSTRAINT FK_part_counter_sale_items_sale
        FOREIGN KEY (sale_id) REFERENCES public.part_counter_sales(sale_id) ON DELETE CASCADE,
    CONSTRAINT FK_part_counter_sale_items_part
        FOREIGN KEY (part_id) REFERENCES public.parts(part_id) ON DELETE RESTRICT
);
