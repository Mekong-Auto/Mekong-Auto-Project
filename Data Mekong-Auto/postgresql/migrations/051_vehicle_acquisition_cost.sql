CREATE TABLE IF NOT EXISTS public.vehicle_acquisition_costs (
    vin VARCHAR(17) PRIMARY KEY REFERENCES public.vehicle_inventory(vin) ON DELETE RESTRICT,
    cost_before_vat NUMERIC(15,2) NOT NULL CHECK (cost_before_vat > 0),
    purchase_reference VARCHAR(120) NOT NULL CHECK (length(btrim(purchase_reference)) > 0),
    recorded_by UUID NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
