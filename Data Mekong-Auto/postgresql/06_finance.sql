CREATE TABLE IF NOT EXISTS public.invoices (
 invoice_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 invoice_number VARCHAR(32) NOT NULL UNIQUE,
 invoice_type VARCHAR(20) NOT NULL CHECK (invoice_type IN ('VEHICLE_SALES','SERVICE_REPAIR','PARTS_RETAIL')),
 reference_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 subtotal DECIMAL(15,2) NOT NULL,
 tax_rate DECIMAL(4,2) NOT NULL DEFAULT 0.10,
 tax_amount DECIMAL(15,2) NOT NULL,
 final_amount DECIMAL(15,2) NOT NULL,
 is_cleared BOOLEAN NOT NULL DEFAULT FALSE,
 cleared_by UUID NULL,
 cleared_at TIMESTAMP(3) WITHOUT TIME ZONE NULL
);
CREATE TABLE IF NOT EXISTS public.transactions (
 transaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 invoice_id UUID NULL,
 payment_purpose VARCHAR(24) NOT NULL CHECK (payment_purpose IN ('CAR_DEPOSIT','CONTRACT_INSTALLMENT','REGISTRATION_FEE','PLATE_FEE','SERVICE_PAYMENT')),
 amount DECIMAL(15,2) NOT NULL CHECK (amount > 0),
 payment_method VARCHAR(16) NOT NULL CHECK (payment_method IN ('CASH','BANK_TRANSFER','POS','CREDIT')),
 cashier_id UUID NOT NULL,
 transaction_date TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
 status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING','CONFIRMED','VOIDED'))
);
CREATE TABLE IF NOT EXISTS public.warranty_records (
 warranty_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 vin VARCHAR(17) NOT NULL,
 job_card_id UUID NOT NULL,
 part_id UUID NULL,
 claim_type VARCHAR(20) NOT NULL CHECK (claim_type IN ('ROUTINE_WARRANTY','FACTORY_CLAIM')),
 claim_status VARCHAR(32) NOT NULL CHECK (claim_status IN ('SUBMITTED_TO_FACTORY','APPROVED_BY_FACTORY','REJECTED_BY_FACTORY')),
 claim_amount DECIMAL(15,2) NOT NULL CHECK (claim_amount >= 0)
);
CREATE TABLE IF NOT EXISTS public.recall_campaigns (
 campaign_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_code VARCHAR(32) NOT NULL UNIQUE,
 title VARCHAR(200) NOT NULL,
 description TEXT NULL,
 affected_model VARCHAR(100) NOT NULL,
 announced_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
 status VARCHAR(16) NOT NULL CHECK (status IN ('OPEN','CLOSED'))
);
CREATE TABLE IF NOT EXISTS public.recall_vins (
 campaign_id UUID NOT NULL,
 vin VARCHAR(17) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CONTACTED','COMPLETED')),
 completed_at TIMESTAMP(3) WITHOUT TIME ZONE NULL,
 CONSTRAINT PK_recall_vins PRIMARY KEY (campaign_id, vin)
);
CREATE TABLE IF NOT EXISTS public.customer_reviews (
 review_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 customer_id UUID NOT NULL,
 reference_type VARCHAR(20) NOT NULL CHECK (reference_type IN ('VEHICLE_SALES','SERVICE_REPAIR')),
 reference_id UUID NOT NULL,
 rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
 comment VARCHAR(2000) NULL,
 created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
);
