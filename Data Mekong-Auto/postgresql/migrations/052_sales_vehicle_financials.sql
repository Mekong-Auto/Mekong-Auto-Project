CREATE TABLE IF NOT EXISTS public.sales_vehicle_financials (
    contract_id UUID PRIMARY KEY REFERENCES public.sales_contracts(contract_id) ON DELETE RESTRICT,
    vin VARCHAR(17) NOT NULL,
    sale_before_vat NUMERIC(15,2) NOT NULL CHECK (sale_before_vat >= 0),
    vat_amount NUMERIC(15,2) NOT NULL CHECK (vat_amount >= 0),
    acquisition_cost_before_vat NUMERIC(15,2) NOT NULL CHECK (acquisition_cost_before_vat > 0),
    purchase_reference VARCHAR(120) NOT NULL CHECK (length(btrim(purchase_reference)) > 0),
    sales_document_reference VARCHAR(120) NOT NULL CHECK (length(btrim(sales_document_reference)) > 0),
    contract_price_basis VARCHAR(16) NOT NULL CHECK (contract_price_basis IN ('BEFORE_VAT', 'INCLUDES_VAT')),
    recorded_by UUID NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
