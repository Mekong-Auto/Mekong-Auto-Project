CREATE TABLE IF NOT EXISTS public.customers (
 customer_id UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NULL UNIQUE,
 identity_number VARCHAR(32) NULL UNIQUE,
 full_name VARCHAR(100) NOT NULL,
 phone VARCHAR(20) NOT NULL UNIQUE,
 email VARCHAR(128) NULL,
 address VARCHAR(500) NULL,
 created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
);
CREATE TABLE IF NOT EXISTS public.leads (
 lead_id UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
 customer_id UUID NULL,
 assigned_sales_staff_id UUID NOT NULL,
 source VARCHAR(32) NOT NULL,
 interested_model_id INT NOT NULL,
 lead_status VARCHAR(24) NOT NULL CHECK (lead_status IN ('NEW','CONTACTED','TEST_DRIVEN','NEGOTIATING','WON','LOST')),
 ai_score DECIMAL(5,2) NOT NULL DEFAULT 0 CHECK (ai_score BETWEEN 0 AND 100),
 ai_classification VARCHAR(8) NOT NULL CHECK (ai_classification IN ('HOT','WARM','COLD')),
 last_contact_date TIMESTAMP(3) WITHOUT TIME ZONE NULL,
 next_follow_up_date TIMESTAMP(3) WITHOUT TIME ZONE NULL,
 created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
 updated_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
);
CREATE TABLE IF NOT EXISTS public.test_drive_appointments (
 appointment_id UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
 lead_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 vehicle_inventory_id VARCHAR(17) NOT NULL,
 sales_staff_id UUID NOT NULL,
 appointment_date TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL,
 license_image_url VARCHAR(1000) NOT NULL,
 status VARCHAR(16) NOT NULL CHECK (status IN ('SCHEDULED','COMPLETED','CANCELLED')),
 feedback_notes VARCHAR(1000) NULL
);
CREATE TABLE IF NOT EXISTS public.sales_quotations (
 quotation_id UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
 lead_id UUID NOT NULL,
 variant_id INT NOT NULL,
 sales_staff_id UUID NOT NULL,
 base_price DECIMAL(15,2) NOT NULL,
 discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
 registration_fee_estimated DECIMAL(15,2) NOT NULL DEFAULT 0,
 insurance_estimated DECIMAL(15,2) NOT NULL DEFAULT 0,
 total_amount DECIMAL(15,2) NOT NULL,
 requires_manager_approval BOOLEAN NOT NULL DEFAULT FALSE,
 approval_status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (approval_status IN ('DRAFT','PENDING','APPROVED','REJECTED'))
);
CREATE TABLE IF NOT EXISTS public.sales_contracts (
 contract_id UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
 contract_number VARCHAR(32) NOT NULL UNIQUE,
 customer_id UUID NOT NULL,
 vin VARCHAR(17) NOT NULL UNIQUE,
 sales_staff_id UUID NOT NULL,
 total_price DECIMAL(15,2) NOT NULL,
 paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
 contract_status VARCHAR(20) NOT NULL CHECK (contract_status IN ('DRAFT','DEPOSITED','DISBURSED','FULLY_PAID','CANCELLED')),
 created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
);
CREATE TABLE IF NOT EXISTS public.vehicle_handovers (
 handover_id UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
 contract_id UUID NOT NULL UNIQUE,
 vin VARCHAR(17) NOT NULL,
 sales_staff_id UUID NOT NULL,
 handover_date TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL,
 odometer_reading INT NOT NULL CHECK (odometer_reading >= 0),
 checklist_result TEXT NOT NULL,
 customer_signature_url VARCHAR(1000) NOT NULL,
 status VARCHAR(16) NOT NULL CHECK (status IN ('DRAFT','COMPLETED'))
);
CREATE TABLE IF NOT EXISTS public.vin_reservations (
 reservation_id UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
 vin VARCHAR(17) NOT NULL,
 lead_id UUID NOT NULL,
 sales_staff_id UUID NOT NULL,
 approved_by_manager_id UUID NULL,
 deposit_id UUID NULL,
 hold_type VARCHAR(24) NOT NULL CHECK (hold_type IN ('PRE_ORDER_INCOMING','STOCK_HOLD')),
 status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING_DEPOSIT','LOCKED','EXPIRED','CANCELLED','CONVERTED_CONTRACT')),
 expires_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL,
 created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
);
