ALTER TABLE public.sales_contracts
    ADD COLUMN IF NOT EXISTS vehicle_price DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS accessory_total DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS service_fee_total DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS on_behalf_total DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) NOT NULL DEFAULT 'CASH';

ALTER TABLE public.sales_contracts
    DROP CONSTRAINT IF EXISTS CK_sales_contracts_payment_method;

ALTER TABLE public.sales_contracts
    ADD CONSTRAINT CK_sales_contracts_payment_method
    CHECK (payment_method IN ('CASH', 'BANK_INSTALLMENT'));

CREATE TABLE IF NOT EXISTS public.sales_contract_items (
    item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL,
    item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('ACCESSORY', 'INSURANCE', 'EXTENDED_WARRANTY')),
    item_code VARCHAR(64) NOT NULL,
    item_name VARCHAR(128) NOT NULL,
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price DECIMAL(15,2) NOT NULL CHECK (unit_price >= 0),
    total_amount DECIMAL(15,2) NOT NULL CHECK (total_amount >= 0),
    CONSTRAINT FK_sales_contract_items_contract
        FOREIGN KEY (contract_id) REFERENCES public.sales_contracts(contract_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS IX_sales_contract_items_contract_id
    ON public.sales_contract_items(contract_id);

CREATE TABLE IF NOT EXISTS public.registration_expenses (
    registration_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL UNIQUE,
    registration_tax_fee DECIMAL(15,2) NOT NULL DEFAULT 0.00 CHECK (registration_tax_fee >= 0),
    plate_fee DECIMAL(15,2) NOT NULL DEFAULT 0.00 CHECK (plate_fee >= 0),
    inspection_fee DECIMAL(15,2) NOT NULL DEFAULT 0.00 CHECK (inspection_fee >= 0),
    road_maintenance_fee DECIMAL(15,2) NOT NULL DEFAULT 0.00 CHECK (road_maintenance_fee >= 0),
    civil_insurance_fee DECIMAL(15,2) NOT NULL DEFAULT 0.00 CHECK (civil_insurance_fee >= 0),
    service_charge DECIMAL(15,2) NOT NULL DEFAULT 0.00 CHECK (service_charge >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('ADVANCED', 'SUBMITTED', 'SETTLED')),
    CONSTRAINT FK_registration_expenses_contract
        FOREIGN KEY (contract_id) REFERENCES public.sales_contracts(contract_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.bank_loan_dossiers (
    loan_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL UNIQUE,
    bank_name VARCHAR(64) NOT NULL,
    loan_amount DECIMAL(15,2) NOT NULL CHECK (loan_amount >= 0),
    approval_status VARCHAR(20) NOT NULL CHECK (approval_status IN ('SUBMITTED', 'PRE_APPROVED', 'REJECTED', 'DISBURSED')),
    disbursement_reference VARCHAR(64) NULL,
    disbursed_at TIMESTAMPTZ NULL,
    CONSTRAINT FK_bank_loan_dossiers_contract
        FOREIGN KEY (contract_id) REFERENCES public.sales_contracts(contract_id) ON DELETE RESTRICT
);
