-- =============================================================================
-- MEKONG AUTO 3S - ENTERPRISE MICROSERVICES ARCHITECTURE
-- SERVICE: SV02 - Backend Sales & CRM (sales-service)
-- DATABASE: mekong_sales (PostgreSQL 17)
-- CHUẨN HÓA: 3NF | RÀNG BUỘC CONCURRENCY, CHỐT CHẶN NGHIỆP VỤ & SEED NGHIỆM THU
-- ĐỒNG BỘ 100% VỚI 8 DÒNG XE TOYOTA × 4 = 32 PHIÊN BẢN & 300 VIN TRONG 02_vehicle.sql
-- QUY MÔ SEED (MỤC 7.1): 1.000 KHÁCH TIỀM NĂNG (LEADS) & 200 HỢP ĐỒNG (CONTRACTS)
-- =============================================================================

-- Kết nối vào database mekong_sales (nếu chạy qua psql CLI)
-- \c mekong_sales;

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============================================================================
-- 0. HÀM TRIGGER TỰ ĐỘNG CẬP NHẬT updated_at
-- =============================================================================
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 1. BẢNG KHÁCH HÀNG & HỒ SƠ PHÁP LÝ (customers)
-- =============================================================================
CREATE TABLE IF NOT EXISTS customers (
    customer_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NULL,
    sales_staff_id UUID NULL,
    identity_number VARCHAR(32) UNIQUE NULL,
    full_name VARCHAR(160) NOT NULL,
    phone VARCHAR(20) NOT NULL UNIQUE,
    email VARCHAR(128) NULL,
    address TEXT NULL,
    preferred_contact_method VARCHAR(16) NOT NULL DEFAULT 'PHONE'
        CHECK (preferred_contact_method IN ('PHONE', 'EMAIL', 'SMS', 'OTHER')),
    consent_marketing BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_full_name ON customers(full_name);
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'customers'
          AND column_name = 'sales_staff_id'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_customers_sales_staff_id ON customers(sales_staff_id);
    END IF;
END
$$;

DROP TRIGGER IF EXISTS trg_customers_updated_at ON customers;
CREATE TRIGGER trg_customers_updated_at
    BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 2. BẢNG KHÁCH HÀNG TIỀM NĂNG & PHỄU AI (leads)
-- =============================================================================
CREATE TABLE IF NOT EXISTS leads (
    lead_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_code VARCHAR(40) UNIQUE NULL,
    customer_id UUID NULL REFERENCES customers(customer_id) ON DELETE SET NULL,
    assigned_sales_staff_id UUID NULL,
    contact_full_name VARCHAR(160) NULL,
    contact_phone VARCHAR(20) NULL,
    contact_email VARCHAR(128) NULL,
    contact_address VARCHAR(500) NULL,
    source VARCHAR(32) NOT NULL
        CHECK (source IN ('WEB_PORTAL', 'SHOWROOM_DIRECT', 'HOTLINE', 'FACEBOOK', 'EVENT', 'SHOWROOM', 'WEBSITE', 'PHONE', 'REFERRAL', 'OTHER')),
    interested_model_id INT NOT NULL, -- Tham chiếu mekong_vehicle.vehicle_models(model_id): 1..8
    budget_min NUMERIC(15,2) NULL CHECK (budget_min IS NULL OR budget_min >= 0),
    budget_max NUMERIC(15,2) NULL CHECK (budget_max IS NULL OR budget_min IS NULL OR budget_max >= budget_min),
    lead_status VARCHAR(24) NOT NULL DEFAULT 'NEW'
        CHECK (lead_status IN ('NEW', 'CONTACTED', 'TEST_DRIVEN', 'NEGOTIATING', 'WON', 'LOST')),
    priority VARCHAR(16) NOT NULL DEFAULT 'NORMAL'
        CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    ai_score NUMERIC(5,2) NOT NULL DEFAULT 0.00
        CHECK (ai_score BETWEEN 0.00 AND 100.00),
    ai_classification VARCHAR(8) NOT NULL DEFAULT 'COLD'
        CHECK (ai_classification IN ('HOT', 'WARM', 'COLD')),
    ai_scoring_status VARCHAR(32) NOT NULL DEFAULT 'NOT_SCORED',
    ai_model_version VARCHAR(120) NULL,
    ai_scored_at TIMESTAMPTZ NULL,
    last_contact_date TIMESTAMPTZ NULL,
    next_follow_up_date TIMESTAMPTZ NULL,
    customer_converted_at TIMESTAMPTZ NULL,
    customer_converted_by UUID NULL,
    lost_reason VARCHAR(500) NULL,
    created_by UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_leads_staff_status ON leads(assigned_sales_staff_id, lead_status);
CREATE INDEX IF NOT EXISTS idx_leads_ai_class ON leads(ai_classification, ai_score DESC);
CREATE INDEX IF NOT EXISTS idx_leads_followup ON leads(next_follow_up_date, lead_status);

DROP TRIGGER IF EXISTS trg_leads_updated_at ON leads;
CREATE TRIGGER trg_leads_updated_at
    BEFORE UPDATE ON leads
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 2.1 BẢNG LỊCH SỬ ĐIỀU CHUYỂN LEAD (lead_assignments)
-- =============================================================================
CREATE TABLE IF NOT EXISTS lead_assignments (
    assignment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads(lead_id) ON DELETE CASCADE,
    from_sales_staff_id UUID NULL,
    to_sales_staff_id UUID NOT NULL,
    assigned_by_manager_id UUID NOT NULL,
    reason VARCHAR(500) NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lead_assignments_lead_time ON lead_assignments(lead_id, assigned_at DESC);

-- =============================================================================
-- 2.2 BẢNG LỊCH SỬ CHĂM SÓC & TƯƠNG TÁC LEAD (lead_activities)
-- =============================================================================
CREATE TABLE IF NOT EXISTS lead_activities (
    activity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads(lead_id) ON DELETE CASCADE,
    activity_type VARCHAR(24) NOT NULL
        CHECK (activity_type IN ('CALL', 'EMAIL', 'MEETING', 'CONSULTATION', 'TEST_DRIVE', 'NOTE', 'FOLLOW_UP', 'STATUS_CHANGE')),
    activity_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    summary VARCHAR(300) NOT NULL,
    details TEXT NULL,
    outcome VARCHAR(300) NULL,
    next_follow_up_date TIMESTAMPTZ NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lead_activities_lead_time ON lead_activities(lead_id, activity_at DESC);

-- =============================================================================
-- 3. BẢNG LỊCH HẸN LÁI THỬ (test_drive_appointments)
-- =============================================================================
CREATE TABLE IF NOT EXISTS test_drive_appointments (
    appointment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads(lead_id) ON DELETE RESTRICT,
    customer_id UUID NULL REFERENCES customers(customer_id) ON DELETE RESTRICT,
    vehicle_inventory_id VARCHAR(17) NOT NULL
        CHECK (vehicle_inventory_id ~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'),
    sales_staff_id UUID NOT NULL,
    appointment_date TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NULL,
    license_image_url TEXT NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'SCHEDULED'
        CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED')),
    feedback_notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_test_drive_time CHECK (end_at IS NULL OR end_at > appointment_date)
);

CREATE INDEX IF NOT EXISTS idx_test_drive_schedule ON test_drive_appointments(vehicle_inventory_id, appointment_date, status);
CREATE INDEX IF NOT EXISTS idx_test_drive_lead ON test_drive_appointments(lead_id);

-- =============================================================================
-- 4. BẢNG CHƯƠNG TRÌNH KHUYẾN MÃI (promotions)
-- =============================================================================
CREATE TABLE IF NOT EXISTS promotions (
    promotion_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    promotion_code VARCHAR(50) NOT NULL UNIQUE,
    promotion_name VARCHAR(160) NOT NULL,
    description TEXT NULL,
    discount_type VARCHAR(16) NOT NULL CHECK (discount_type IN ('AMOUNT', 'PERCENT')),
    discount_value NUMERIC(15,2) NOT NULL CHECK (discount_value >= 0),
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    terms JSONB NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'EXPIRED')),
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_promotion_dates CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_promotions_active ON promotions(status, start_at, end_at);

-- =============================================================================
-- 5. BẢNG BÁO GIÁ DỰ TOÁN LĂN BÁNH (sales_quotations)
-- =============================================================================
CREATE TABLE IF NOT EXISTS sales_quotations (
    quotation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_code VARCHAR(50) NULL,
    version_no INT NOT NULL DEFAULT 1 CHECK (version_no >= 1),
    lead_id UUID NOT NULL REFERENCES leads(lead_id) ON DELETE RESTRICT,
    variant_id INT NOT NULL, -- Tham chiếu mekong_vehicle.vehicle_variants(variant_id) (1..32)
    sales_staff_id UUID NOT NULL,
    base_price NUMERIC(15,2) NOT NULL CHECK (base_price >= 0),
    discount_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
    accessories_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (accessories_amount >= 0),
    registration_fee_estimated NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (registration_fee_estimated >= 0),
    insurance_estimated NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (insurance_estimated >= 0),
    total_amount NUMERIC(15,2) NOT NULL CHECK (total_amount >= 0),
    requires_manager_approval BOOLEAN NOT NULL DEFAULT FALSE,
    approval_status VARCHAR(16) NOT NULL DEFAULT 'DRAFT'
        CHECK (approval_status IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED')),
    approved_by_manager_id UUID NULL,
    approved_at TIMESTAMPTZ NULL,
    rejection_reason VARCHAR(500) NULL,
    valid_until TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    promotion_id UUID NULL,
    promotion_code_snapshot VARCHAR(50) NULL,
    promotion_discount_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    promotion_applied_at TIMESTAMPTZ NULL,
    promotion_snapshot JSONB NULL,
    CONSTRAINT chk_no_self_approval_quotation
        CHECK (approved_by_manager_id IS NULL OR approved_by_manager_id <> sales_staff_id),
    CONSTRAINT fk_sales_quotations_promotion
        FOREIGN KEY (promotion_id) REFERENCES public.promotions(promotion_id) ON DELETE SET NULL,
    CONSTRAINT chk_sales_quotations_promo_discount_non_negative
        CHECK (promotion_discount_amount >= 0),
    CONSTRAINT chk_sales_quotations_promo_discount_le_total
        CHECK (promotion_discount_amount <= discount_amount),
    CONSTRAINT chk_sales_quotations_promo_discount_le_base
        CHECK (promotion_discount_amount <= base_price),
    CONSTRAINT chk_sales_quotations_promo_snapshot_consistency
        CHECK (
            COALESCE(
                (
                    promotion_snapshot IS NULL
                    AND promotion_id IS NULL
                    AND promotion_code_snapshot IS NULL
                    AND promotion_applied_at IS NULL
                    AND promotion_discount_amount = 0.00
                )
                OR
                (
                    promotion_snapshot IS NOT NULL
                    AND jsonb_typeof(promotion_snapshot) = 'object'
                    AND promotion_code_snapshot IS NOT NULL
                    AND length(btrim(promotion_code_snapshot)) BETWEEN 1 AND 50
                    AND promotion_applied_at IS NOT NULL
                    AND promotion_discount_amount = discount_amount
                    AND promotion_discount_amount <= base_price
                    AND jsonb_typeof(promotion_snapshot->'schemaVersion') = 'number'
                    AND (promotion_snapshot->>'schemaVersion') = '1'
                    AND jsonb_typeof(promotion_snapshot->'promotionId') = 'string'
                    AND (promotion_snapshot->>'promotionId') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
                    AND (promotion_id IS NULL OR promotion_id = (promotion_snapshot->>'promotionId')::uuid)
                    AND jsonb_typeof(promotion_snapshot->'promotionCode') = 'string'
                    AND (promotion_snapshot->>'promotionCode') = promotion_code_snapshot
                    AND jsonb_typeof(promotion_snapshot->'promotionName') = 'string'
                    AND length(btrim(promotion_snapshot->>'promotionName')) BETWEEN 1 AND 160
                    AND jsonb_typeof(promotion_snapshot->'discountType') = 'string'
                    AND (promotion_snapshot->>'discountType') IN ('AMOUNT', 'PERCENT')
                    AND jsonb_typeof(promotion_snapshot->'discountValue') = 'number'
                    AND jsonb_typeof(promotion_snapshot->'termsApplied') = 'object'
                    AND jsonb_typeof(promotion_snapshot->'variantId') = 'number'
                    AND (promotion_snapshot->>'variantId') ~ '^[1-9][0-9]*$'
                    AND (promotion_snapshot->>'variantId')::integer = variant_id
                    AND jsonb_typeof(promotion_snapshot->'modelCode') = 'string'
                    AND length(btrim(promotion_snapshot->>'modelCode')) > 0
                    AND jsonb_typeof(promotion_snapshot->'basePrice') = 'number'
                    AND (promotion_snapshot->>'basePrice')::numeric(15,2) = base_price
                    AND (promotion_snapshot->>'basePrice')::numeric = base_price
                    AND jsonb_typeof(promotion_snapshot->'discountAmount') = 'number'
                    AND (promotion_snapshot->>'discountAmount')::numeric(15,2) = promotion_discount_amount
                    AND (promotion_snapshot->>'discountAmount')::numeric = promotion_discount_amount
                    AND jsonb_typeof(promotion_snapshot->'appliedAt') = 'string'
                    AND length(btrim(promotion_snapshot->>'appliedAt')) > 0
                ),
                FALSE
            )
        )
);

CREATE INDEX IF NOT EXISTS idx_quotations_lead_status ON sales_quotations(lead_id, approval_status);
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'sales_quotations'
          AND column_name = 'promotion_id'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_sales_quotations_promotion_id
            ON public.sales_quotations(promotion_id)
            WHERE promotion_id IS NOT NULL;
    END IF;
END
$$;

DROP TRIGGER IF EXISTS trg_sales_quotations_updated_at ON sales_quotations;
CREATE TRIGGER trg_sales_quotations_updated_at
    BEFORE UPDATE ON sales_quotations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 6. BẢNG LỆNH KHÓA / GIỮ XE THEO SỐ VIN (vin_reservations)
-- =============================================================================
CREATE TABLE IF NOT EXISTS vin_reservations (
    reservation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vin VARCHAR(17) NOT NULL
        CHECK (vin ~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'),
    lead_id UUID NOT NULL REFERENCES leads(lead_id) ON DELETE RESTRICT,
    quotation_id UUID NULL REFERENCES sales_quotations(quotation_id) ON DELETE SET NULL,
    sales_staff_id UUID NOT NULL,
    approved_by_manager_id UUID NULL,
    deposit_id UUID NULL,
    hold_type VARCHAR(24) NOT NULL
        CHECK (hold_type IN ('PRE_ORDER_INCOMING', 'STOCK_HOLD')),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING_DEPOSIT'
        CHECK (status IN ('PENDING_DEPOSIT', 'LOCKED', 'EXPIRED', 'CANCELLED', 'CONVERTED_CONTRACT')),
    expires_at TIMESTAMPTZ NOT NULL,
    release_reason VARCHAR(500) NULL,
    note VARCHAR(500) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_locked_requires_deposit
        CHECK (status <> 'LOCKED' OR deposit_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_vin_reservations_active_vin
    ON vin_reservations(vin)
    WHERE status IN ('PENDING_DEPOSIT', 'LOCKED');

CREATE INDEX IF NOT EXISTS idx_vin_reservations_expiry ON vin_reservations(status, expires_at);

DROP TRIGGER IF EXISTS trg_vin_reservations_updated_at ON vin_reservations;
CREATE TRIGGER trg_vin_reservations_updated_at
    BEFORE UPDATE ON vin_reservations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 7. BẢNG HỢP ĐỒNG MUA BÁN XE PHÁP LÝ (sales_contracts)
-- =============================================================================
CREATE TABLE IF NOT EXISTS sales_contracts (
    contract_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_number VARCHAR(32) NOT NULL UNIQUE,
    lead_id UUID NOT NULL REFERENCES leads(lead_id) ON DELETE RESTRICT,
    quotation_id UUID NULL REFERENCES sales_quotations(quotation_id) ON DELETE RESTRICT,
    reservation_id UUID NULL REFERENCES vin_reservations(reservation_id) ON DELETE RESTRICT,
    customer_id UUID NOT NULL REFERENCES customers(customer_id) ON DELETE RESTRICT,
    vin VARCHAR(17) NOT NULL UNIQUE
        CHECK (vin ~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'),
    sales_staff_id UUID NOT NULL,
    total_price NUMERIC(15,2) NOT NULL CHECK (total_price >= 0),
    paid_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (paid_amount >= 0),
    payment_method_expected VARCHAR(20) NOT NULL DEFAULT 'BANK_TRANSFER'
        CHECK (payment_method_expected IN ('CASH', 'BANK_TRANSFER', 'FINANCING', 'OTHER')),
    contract_status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (contract_status IN ('DRAFT', 'DEPOSITED', 'DISBURSED', 'FULLY_PAID', 'CANCELLED')),
    workflow_status VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
    pdi_passed_snapshot BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    signed_at TIMESTAMPTZ NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_sales_contracts_workflow_status
        CHECK (workflow_status IN ('DRAFT', 'PENDING_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PENDING_SIGNATURE_VERIFICATION', 'VERIFIED')),
    CONSTRAINT chk_contract_fully_paid_amount
        CHECK (contract_status <> 'FULLY_PAID' OR paid_amount >= total_price)
);

CREATE INDEX IF NOT EXISTS idx_sales_contracts_customer ON sales_contracts(customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_contracts_staff_status ON sales_contracts(sales_staff_id, contract_status);
CREATE INDEX IF NOT EXISTS idx_sales_contracts_workflow_status ON sales_contracts(workflow_status, created_at DESC);

CREATE TABLE IF NOT EXISTS sales_contract_workflow_events (
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL REFERENCES sales_contracts(contract_id) ON DELETE RESTRICT,
    action VARCHAR(48) NOT NULL CHECK (action IN (
        'CONTRACT_CREATED', 'SUBMITTED_FOR_REVIEW', 'APPROVED', 'CHANGES_REQUESTED',
        'SIGNED_DOCUMENT_UPLOADED', 'DOCUMENT_RESUBMISSION_REQUESTED', 'SIGNATURE_VERIFIED'
    )),
    previous_status VARCHAR(40) NOT NULL,
    next_status VARCHAR(40) NOT NULL,
    actor_id UUID NOT NULL,
    note VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sales_contract_workflow_events_contract
    ON sales_contract_workflow_events(contract_id, created_at);

CREATE TABLE IF NOT EXISTS sales_contract_signed_documents (
    document_id UUID PRIMARY KEY,
    contract_id UUID NOT NULL REFERENCES sales_contracts(contract_id) ON DELETE RESTRICT,
    storage_key VARCHAR(512) NOT NULL UNIQUE,
    content_type VARCHAR(100) NOT NULL CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png')),
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
    uploaded_by UUID NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    document_status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
        CHECK (document_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    verified_by UUID,
    verified_at TIMESTAMPTZ,
    verification_note VARCHAR(1000),
    CHECK (
        (document_status = 'VERIFIED' AND verified_at IS NOT NULL AND verified_by IS NOT NULL)
        OR (document_status <> 'VERIFIED' AND verified_at IS NULL AND verified_by IS NULL)
    )
);
CREATE INDEX IF NOT EXISTS idx_sales_contract_signed_documents_contract
    ON sales_contract_signed_documents(contract_id, uploaded_at DESC);

DROP TRIGGER IF EXISTS trg_sales_contracts_updated_at ON sales_contracts;
CREATE TRIGGER trg_sales_contracts_updated_at
    BEFORE UPDATE ON sales_contracts
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 7.1 BẢNG CHI TIẾT HẠNG MỤC HỢP ĐỒNG (sales_contract_items)
-- =============================================================================
CREATE TABLE IF NOT EXISTS sales_contract_items (
    item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL REFERENCES sales_contracts(contract_id) ON DELETE CASCADE,
    item_type VARCHAR(24) NOT NULL
        CHECK (item_type IN ('VEHICLE', 'ACCESSORY', 'INSURANCE', 'PROMOTION', 'OTHER')),
    item_name VARCHAR(200) NOT NULL,
    promotion_id UUID NULL REFERENCES promotions(promotion_id) ON DELETE SET NULL,
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (unit_price >= 0),
    discount_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
    line_total NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_contract_items_contract ON sales_contract_items(contract_id);

-- =============================================================================
-- 7.2 BẢNG KHOẢN THU CHI HỘ ĐĂNG KÝ XE (registration_expenses)
-- =============================================================================
CREATE TABLE IF NOT EXISTS registration_expenses (
    expense_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL REFERENCES sales_contracts(contract_id) ON DELETE RESTRICT,
    case_code VARCHAR(50) NOT NULL UNIQUE,
    tax_fee_estimated NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (tax_fee_estimated >= 0),
    plate_fee_estimated NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (plate_fee_estimated >= 0),
    inspection_fee_estimated NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (inspection_fee_estimated >= 0),
    service_fee NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (service_fee >= 0),
    total_collected NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (total_collected >= 0),
    total_actual_spent NUMERIC(15,2) NULL CHECK (total_actual_spent IS NULL OR total_actual_spent >= 0),
    refund_or_supplement_amount NUMERIC(15,2) GENERATED ALWAYS AS (COALESCE(total_collected, 0) - COALESCE(total_actual_spent, 0)) STORED,
    assigned_staff_id UUID NULL,
    license_plate_issued VARCHAR(20) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PREPARING'
        CHECK (status IN ('NOT_STARTED', 'PREPARING', 'SUBMITTED', 'PROCESSING', 'COMPLETED', 'SETTLED', 'CANCELLED')),
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_registration_expenses_contract ON registration_expenses(contract_id, status);

DROP TRIGGER IF EXISTS trg_registration_expenses_updated_at ON registration_expenses;
CREATE TRIGGER trg_registration_expenses_updated_at
    BEFORE UPDATE ON registration_expenses
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 7.3 BẢNG HỒ SƠ VAY TRẢ GÓP NGÂN HÀNG (bank_loan_dossiers)
-- =============================================================================
CREATE TABLE IF NOT EXISTS bank_loan_dossiers (
    dossier_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL REFERENCES sales_contracts(contract_id) ON DELETE RESTRICT,
    bank_name VARCHAR(160) NOT NULL,
    application_reference VARCHAR(120) NULL,
    loan_amount_requested NUMERIC(15,2) NOT NULL CHECK (loan_amount_requested > 0),
    loan_amount_approved NUMERIC(15,2) NULL CHECK (loan_amount_approved IS NULL OR loan_amount_approved >= 0),
    interest_rate_annual NUMERIC(5,2) NULL,
    loan_term_months INT NULL CHECK (loan_term_months IS NULL OR loan_term_months > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'PREPARING'
        CHECK (status IN ('NOT_STARTED', 'PREPARING', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'DISBURSED', 'CANCELLED')),
    guarantee_letter_url TEXT NULL,
    disbursed_at TIMESTAMPTZ NULL,
    updated_by UUID NOT NULL,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bank_loan_contract_status ON bank_loan_dossiers(contract_id, status);

DROP TRIGGER IF EXISTS trg_bank_loan_dossiers_updated_at ON bank_loan_dossiers;
CREATE TRIGGER trg_bank_loan_dossiers_updated_at
    BEFORE UPDATE ON bank_loan_dossiers
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 8. BẢNG BIÊN BẢN BÀN GIAO XE (vehicle_handovers)
-- =============================================================================
CREATE TABLE IF NOT EXISTS vehicle_handovers (
    handover_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL UNIQUE REFERENCES sales_contracts(contract_id) ON DELETE RESTRICT,
    vin VARCHAR(17) NOT NULL
        CHECK (vin ~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'),
    sales_staff_id UUID NOT NULL,
    handover_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    odometer_reading INT NOT NULL DEFAULT 0 CHECK (odometer_reading >= 0),
    checklist_result JSONB NOT NULL DEFAULT '{}'::jsonb,
    customer_signature_url TEXT NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'COMPLETED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_vehicle_handovers_vin ON vehicle_handovers(vin);

DROP TRIGGER IF EXISTS trg_vehicle_handovers_updated_at ON vehicle_handovers;
CREATE TRIGGER trg_vehicle_handovers_updated_at
    BEFORE UPDATE ON vehicle_handovers
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE OR REPLACE FUNCTION fn_enforce_handover_gate()
RETURNS TRIGGER AS $$
DECLARE
    v_contract_status VARCHAR(20);
    v_paid_amount NUMERIC(15,2);
    v_total_price NUMERIC(15,2);
    v_pdi_passed BOOLEAN;
    v_contract_vin VARCHAR(17);
    v_signature_verified BOOLEAN;
BEGIN
    SELECT contract_status, paid_amount, total_price, pdi_passed_snapshot, vin,
           signed_at IS NOT NULL AND workflow_status = 'VERIFIED'
      INTO v_contract_status, v_paid_amount, v_total_price, v_pdi_passed, v_contract_vin, v_signature_verified
      FROM sales_contracts
     WHERE contract_id = NEW.contract_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy hợp đồng tham chiếu (contract_id = %)', NEW.contract_id;
    END IF;

    IF NEW.vin <> v_contract_vin THEN
        RAISE EXCEPTION 'Số VIN bàn giao (%) không khớp với số VIN trên hợp đồng (%)', NEW.vin, v_contract_vin;
    END IF;

    IF v_contract_status <> 'FULLY_PAID' OR v_paid_amount < v_total_price THEN
        RAISE EXCEPTION 'Chốt chặn bàn giao: Hợp đồng chưa thanh toán đủ 100%% (Trạng thái: %, Đã thu: % / %)',
            v_contract_status, v_paid_amount, v_total_price;
    END IF;

    -- Historical demo handovers precede document storage. Migration 055
    -- additionally requires the latest verified upload for new completions.
    IF NEW.status = 'COMPLETED' AND v_signature_verified IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'HANDOVER_CONTRACT_NOT_VERIFIED';
    END IF;

    IF NEW.status = 'COMPLETED' AND v_pdi_passed IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Chốt chặn bàn giao: Xe (VIN: %) chưa hoàn tất kiểm tra kỹ thuật PDI (pdi_status = PASSED)', NEW.vin;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_handover_gate ON vehicle_handovers;
CREATE TRIGGER trg_enforce_handover_gate
    BEFORE INSERT OR UPDATE ON vehicle_handovers
    FOR EACH ROW EXECUTE FUNCTION fn_enforce_handover_gate();


-- =============================================================================
-- 9. SEED DATA CỐT LÕI (5 KHÁCH HÀNG & 5 LEADS KỊCH BẢN DEMO)
-- =============================================================================
INSERT INTO customers (customer_id, user_id, identity_number, full_name, phone, email, address, preferred_contact_method, consent_marketing)
VALUES
    ('c0000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111201', '075091001234', 'Nguyễn Văn An', '0908111222', 'nguyenvanan.bh@gmail.com', 'Số 128 Đường Phạm Văn Thuận, P. Tân Tiến, TP. Biên Hòa, Đồng Nai', 'PHONE', TRUE),
    ('c0000002-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111202', '075088005678', 'Trần Thị Bích Ngọc', '0919333444', 'bichngoc.tran@gmail.com', 'Khu phố 4, P. Trảng Dài, TP. Biên Hòa, Đồng Nai', 'PHONE', TRUE),
    ('c0000003-0000-4000-8000-000000000003', NULL, '3603456789', 'Công ty TNHH Vận Tải Mekong Logistics', '0988555666', 'contact@mekonglogistics.vn', 'KCN Amata, P. Long Bình, TP. Biên Hòa, Đồng Nai', 'EMAIL', TRUE),
    ('c0000004-0000-4000-8000-000000000004', NULL, '075095009988', 'Lê Minh Tuấn', '0977888999', 'leminhtuan.lt@gmail.com', 'Thị trấn Long Thành, H. Long Thành, Đồng Nai', 'PHONE', FALSE),
    ('c0000005-0000-4000-8000-000000000005', NULL, '075092004321', 'Phạm Quốc Đạt', '0933444555', 'phamquocdat.lk@gmail.com', 'P. Xuân An, TP. Long Khánh, Đồng Nai', 'SMS', TRUE)
ON CONFLICT (phone) DO NOTHING;

INSERT INTO leads (
    lead_id, lead_code, customer_id, assigned_sales_staff_id, source, interested_model_id,
    budget_min, budget_max, lead_status, priority, ai_score, ai_classification,
    last_contact_date, next_follow_up_date, contact_full_name, contact_phone
)
VALUES
    ('50000001-0000-4000-8000-000000000001', 'LEAD-2026-0001', 'c0000001-0000-4000-8000-000000000001',
     '11111111-1111-4111-8111-111111111104', 'SHOWROOM_DIRECT', 1,
     850000000, 980000000, 'WON', 'HIGH', 94.50, 'HOT',
     CURRENT_TIMESTAMP - INTERVAL '15 days', NULL,
     (SELECT full_name FROM customers WHERE customer_id = 'c0000001-0000-4000-8000-000000000001'),
     (SELECT phone FROM customers WHERE customer_id = 'c0000001-0000-4000-8000-000000000001')),
    ('50000002-0000-4000-8000-000000000002', 'LEAD-2026-0002', 'c0000002-0000-4000-8000-000000000002',
     '11111111-1111-4111-8111-111111111104', 'WEB_PORTAL', 3,
     950000000, 1100000000, 'WON', 'URGENT', 88.20, 'HOT',
     CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '2 days',
     (SELECT full_name FROM customers WHERE customer_id = 'c0000002-0000-4000-8000-000000000002'),
     (SELECT phone FROM customers WHERE customer_id = 'c0000002-0000-4000-8000-000000000002')),
    ('50000003-0000-4000-8000-000000000003', 'LEAD-2026-0003', 'c0000003-0000-4000-8000-000000000003',
     '11111111-1111-4111-8111-111111111105', 'EVENT', 3,
     950000000, 1100000000, 'NEGOTIATING', 'URGENT', 85.00, 'HOT',
     CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '1 day',
     (SELECT full_name FROM customers WHERE customer_id = 'c0000003-0000-4000-8000-000000000003'),
     (SELECT phone FROM customers WHERE customer_id = 'c0000003-0000-4000-8000-000000000003')),
    ('50000004-0000-4000-8000-000000000004', 'LEAD-2026-0004', 'c0000004-0000-4000-8000-000000000004',
     '11111111-1111-4111-8111-111111111105', 'FACEBOOK', 2,
     850000000, 960000000, 'TEST_DRIVEN', 'NORMAL', 67.40, 'WARM',
     CURRENT_TIMESTAMP - INTERVAL '2 days', CURRENT_TIMESTAMP + INTERVAL '3 days',
     (SELECT full_name FROM customers WHERE customer_id = 'c0000004-0000-4000-8000-000000000004'),
     (SELECT phone FROM customers WHERE customer_id = 'c0000004-0000-4000-8000-000000000004')),
    ('50000005-0000-4000-8000-000000000005', 'LEAD-2026-0005', 'c0000005-0000-4000-8000-000000000005',
     '11111111-1111-4111-8111-111111111104', 'HOTLINE', 1,
     800000000, 920000000, 'CONTACTED', 'HIGH', 78.90, 'WARM',
     CURRENT_TIMESTAMP - INTERVAL '5 days', CURRENT_TIMESTAMP - INTERVAL '2 days',
     (SELECT full_name FROM customers WHERE customer_id = 'c0000005-0000-4000-8000-000000000005'),
     (SELECT phone FROM customers WHERE customer_id = 'c0000005-0000-4000-8000-000000000005'))
ON CONFLICT (lead_id) DO NOTHING;

INSERT INTO lead_activities (activity_id, lead_id, activity_type, summary, details, outcome, created_by)
VALUES
    ('a0000001-0000-4000-8000-000000000001', '50000001-0000-4000-8000-000000000001', 'CONSULTATION',
     'Tư vấn dòng Toyota Corolla Cross 1.8HEV 2026 tại Showroom Biên Hòa', 'Khách rất ưng ý màu Trắng Ngọc Trai (089) và gói an toàn chủ động Toyota Safety Sense.', 'Đặt lịch lái thử và chốt cọc', '11111111-1111-4111-8111-111111111104'),
    ('a0000002-0000-4000-8000-000000000002', '50000002-0000-4000-8000-000000000002', 'CALL',
     'Tư vấn xe Bán tải Toyota Hilux Adventure 2.8 4x4 AT (2024) màu Đỏ (3U5) cuối cùng trong kho', 'Khách đồng ý đặt cọc ngay 50 triệu để khóa VIN MR0BA8CD4N0239739.', 'Đã tạo lệnh giữ xe chờ kế toán xác nhận cọc', '11111111-1111-4111-8111-111111111104')
ON CONFLICT (activity_id) DO NOTHING;

INSERT INTO test_drive_appointments (
    appointment_id, lead_id, customer_id, vehicle_inventory_id, sales_staff_id,
    appointment_date, end_at, license_image_url, status, feedback_notes
)
VALUES
    ('d0000001-0000-4000-8000-000000000001', '50000001-0000-4000-8000-000000000001', 'c0000001-0000-4000-8000-000000000001',
     'MR2KUAAG4N0040869', '11111111-1111-4111-8111-111111111104',
     CURRENT_TIMESTAMP - INTERVAL '18 days', CURRENT_TIMESTAMP - INTERVAL '18 days' + INTERVAL '1 hour',
     'https://storage.mekongauto.vn/licenses/gplx_nguyenvanan_075091001234.jpg', 'COMPLETED',
     'Xe Toyota Corolla Cross 1.8HEV cách âm tốt, động cơ Hybrid 2ZR-FXE mượt mà, khách chốt mua ngay sau lái thử.'),
    ('d0000002-0000-4000-8000-000000000002', '50000004-0000-4000-8000-000000000004', 'c0000004-0000-4000-8000-000000000004',
     'RKLBA0BE4N1004345', '11111111-1111-4111-8111-111111111105',
     CURRENT_TIMESTAMP + INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '1 hour',
     'https://storage.mekongauto.vn/licenses/gplx_leminhtuan_075095009988.jpg', 'SCHEDULED',
     NULL)
ON CONFLICT (appointment_id) DO NOTHING;

INSERT INTO promotions (
    promotion_id, promotion_code, promotion_name, description, discount_type, discount_value,
    start_at, end_at, terms, status, created_by
)
VALUES
    ('60000001-0000-4000-8000-000000000001', 'TMV-HEV-2026', 'Ưu đãi Toyota Hybrid Xanh 2026',
     'Tặng gói phụ kiện chính hãng và giảm trực tiếp 15 triệu tiền mặt cho các dòng xe Toyota Hybrid (Corolla Cross, Corolla Altis, Camry, Innova Cross)', 'AMOUNT', 15000000.00,
     '2026-01-01 00:00:00+07', '2026-12-31 23:59:59+07',
     '{"max_discount": 15000000, "applicable_models": ["COROLLA-CROSS", "COROLLA-ALTIS", "CAMRY", "INNOVA-CROSS"]}'::jsonb, 'PAUSED',
     '11111111-1111-4111-8111-111111111103')
ON CONFLICT (promotion_code) DO NOTHING;

INSERT INTO sales_quotations (
    quotation_id, quotation_code, version_no, lead_id, variant_id, sales_staff_id,
    base_price, discount_amount, accessories_amount, registration_fee_estimated, insurance_estimated,
    total_amount, requires_manager_approval, approval_status, approved_by_manager_id, approved_at
)
VALUES
    ('f0000001-0000-4000-8000-000000000001', 'BG-2026-0001', 1, '50000001-0000-4000-8000-000000000001', 1,
     '11111111-1111-4111-8111-111111111104',
     873000000.00, 15000000.00, 10000000.00, 87300000.00, 13095000.00,
     968395000.00, FALSE, 'APPROVED', NULL, CURRENT_TIMESTAMP - INTERVAL '16 days'),
    ('f0000002-0000-4000-8000-000000000002', 'BG-2026-0002', 1, '50000002-0000-4000-8000-000000000002', 9,
     '11111111-1111-4111-8111-111111111104',
     999000000.00, 10000000.00, 0.00, 59940000.00, 14985000.00,
     1063925000.00, FALSE, 'APPROVED', NULL, CURRENT_TIMESTAMP - INTERVAL '1 day'),
    ('f0000003-0000-4000-8000-000000000003', 'BG-2026-0003', 1, '50000004-0000-4000-8000-000000000004', 5,
     '11111111-1111-4111-8111-111111111105',
     878000000.00, 45000000.00, 5000000.00, 87800000.00, 13170000.00,
     938970000.00, TRUE, 'PENDING', NULL, NULL)
ON CONFLICT (quotation_id) DO NOTHING;

INSERT INTO vin_reservations (
    reservation_id, vin, lead_id, quotation_id, sales_staff_id, approved_by_manager_id,
    deposit_id, hold_type, status, expires_at
)
VALUES
    ('e0000001-0000-4000-8000-000000000001', 'MR2KUAAG2N0056519', '50000001-0000-4000-8000-000000000001',
     'f0000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111104', NULL,
     '99999999-0000-4000-8000-000000000001', 'STOCK_HOLD', 'CONVERTED_CONTRACT',
     CURRENT_TIMESTAMP - INTERVAL '14 days'),
    ('e0000002-0000-4000-8000-000000000002', 'MR0BA8CD4N0239739', '50000002-0000-4000-8000-000000000002',
     'f0000002-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111104', NULL,
     '99999999-0000-4000-8000-000000000002', 'STOCK_HOLD', 'LOCKED',
     CURRENT_TIMESTAMP + INTERVAL '48 hours'),
    ('e0000003-0000-4000-8000-000000000003', 'MR0KB9CD5L5340503', '50000003-0000-4000-8000-000000000003',
     NULL, '11111111-1111-4111-8111-111111111105', NULL,
     NULL, 'PRE_ORDER_INCOMING', 'PENDING_DEPOSIT',
     CURRENT_TIMESTAMP + INTERVAL '24 hours')
ON CONFLICT (reservation_id) DO NOTHING;

INSERT INTO sales_contracts (
    contract_id, contract_number, lead_id, quotation_id, reservation_id, customer_id,
    vin, sales_staff_id, total_price, paid_amount, payment_method_expected,
    contract_status, workflow_status, pdi_passed_snapshot, signed_at
)
VALUES
    ('b0000001-0000-4000-8000-000000000001', 'HDMB-2026-0001',
     '50000001-0000-4000-8000-000000000001', 'f0000001-0000-4000-8000-000000000001', 'e0000001-0000-4000-8000-000000000001',
     'c0000001-0000-4000-8000-000000000001', 'MR2KUAAG2N0056519',
     '11111111-1111-4111-8111-111111111104',
     881095000.00, 881095000.00, 'FINANCING',
     'FULLY_PAID', 'VERIFIED', TRUE, CURRENT_TIMESTAMP - INTERVAL '14 days'),
    ('b0000002-0000-4000-8000-000000000002', 'HDMB-2026-0002',
     '50000002-0000-4000-8000-000000000002', 'f0000002-0000-4000-8000-000000000002', 'e0000002-0000-4000-8000-000000000002',
     'c0000002-0000-4000-8000-000000000002', 'MR0BA8CD4N0239739',
     '11111111-1111-4111-8111-111111111104',
     1003985000.00, 50000000.00, 'FINANCING',
     'DEPOSITED', 'VERIFIED', FALSE, CURRENT_TIMESTAMP - INTERVAL '12 hours')
ON CONFLICT (contract_number) DO NOTHING;

INSERT INTO sales_contract_items (item_id, contract_id, item_type, item_name, promotion_id, quantity, unit_price, discount_amount, line_total)
VALUES
    ('10000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', 'VEHICLE',
     'Xe Toyota Corolla Cross 1.8HEV Hybrid (2026) - Trắng Ngọc Trai (089)', '60000001-0000-4000-8000-000000000001', 1, 873000000.00, 15000000.00, 858000000.00),
    ('10000002-0000-4000-8000-000000000002', 'b0000001-0000-4000-8000-000000000001', 'ACCESSORY',
     'Gói dán phim cách nhiệt 3M Crystalline chính hãng Toyota & Camera hành trình', NULL, 1, 10000000.00, 0.00, 10000000.00),
    ('10000003-0000-4000-8000-000000000003', 'b0000001-0000-4000-8000-000000000001', 'INSURANCE',
     'Bảo hiểm vật chất thân vỏ xe Toyota Gói Vàng 1 năm', NULL, 1, 13095000.00, 0.00, 13095000.00)
ON CONFLICT (item_id) DO NOTHING;

INSERT INTO registration_expenses (
    expense_id, contract_id, case_code, tax_fee_estimated, plate_fee_estimated,
    inspection_fee_estimated, service_fee, total_collected, total_actual_spent,
    assigned_staff_id, license_plate_issued, status, notes
)
VALUES
    ('20000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', 'DKH-2026-0001',
     87300000.00, 1000000.00, 1900000.00, 2000000.00, 92200000.00, 92200000.00,
     '11111111-1111-4111-8111-111111111104', '60A-888.99', 'SETTLED',
     'Đã nộp thuế trước bạ điện tử và bấm biển tại Phòng CSGT Công an tỉnh Đồng Nai cho xe Corolla Cross 1.8HEV (MR2KUAAG2N0056519).')
ON CONFLICT (case_code) DO NOTHING;

INSERT INTO bank_loan_dossiers (
    dossier_id, contract_id, bank_name, application_reference, loan_amount_requested,
    loan_amount_approved, interest_rate_annual, loan_term_months, status,
    guarantee_letter_url, disbursed_at, updated_by, notes
)
VALUES
    ('30000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001',
     'Tài chính Toyota Việt Nam (TFSVN) / Vietcombank Biên Hòa', 'TFSVN-BH-2026-0981', 550000000.00,
     550000000.00, 6.99, 60, 'DISBURSED',
     'https://storage.mekongauto.vn/loans/tfsvn_camket_HDMB-2026-0001.pdf',
     CURRENT_TIMESTAMP - INTERVAL '10 days', '11111111-1111-4111-8111-111111111104',
     'TFSVN đã giải ngân 550 triệu vào tài khoản đại lý.'),
    ('30000002-0000-4000-8000-000000000002', 'b0000002-0000-4000-8000-000000000002',
     'VPBank - Chi nhánh Đồng Nai', 'VPB-DN-2026-1120', 650000000.00,
     NULL, 8.20, 72, 'UNDER_REVIEW',
     NULL, NULL, '11111111-1111-4111-8111-111111111104',
     'Đang thẩm định hồ sơ nguồn thu của khách hàng mua xe Toyota Hilux 2.8L Adventure.')
ON CONFLICT (dossier_id) DO NOTHING;

INSERT INTO vehicle_handovers (
    handover_id, contract_id, vin, sales_staff_id, handover_date,
    odometer_reading, checklist_result, customer_signature_url, status
)
VALUES
    ('40000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001',
     'MR2KUAAG2N0056519', '11111111-1111-4111-8111-111111111104',
     CURRENT_TIMESTAMP - INTERVAL '9 days', 12,
     '{"exterior_paint": "PASSED", "interior_cleanliness": "PASSED", "spare_tire_and_tools": "PASSED", "two_smart_keys": "PASSED", "warranty_booklet_activated": true, "accessories_installed": ["3M_Film", "Dashcam"]}'::jsonb,
     'https://storage.mekongauto.vn/signatures/sig_nguyenvanan_handover.png', 'COMPLETED')
ON CONFLICT (contract_id) DO NOTHING;


-- =============================================================================
-- 10. BULK SEED BẰNG generate_series: 1.000 LEADS & 200 HỢP ĐỒNG TRÊN 8 DÒNG / 32 PHIÊN BẢN
-- =============================================================================

-- 10.1 Sinh thêm 395 Khách hàng (g = 6..400) -> Tổng cộng 400 Hồ sơ khách hàng
INSERT INTO customers (
    customer_id, user_id, identity_number, full_name, phone, email, address,
    preferred_contact_method, consent_marketing, created_at
)
SELECT
    ('c0000000-0000-4000-8000-' || LPAD(g::text, 12, '0'))::uuid AS customer_id,
    NULL AS user_id,
    '0750' || LPAD(g::text, 8, '0') AS identity_number,
    (ARRAY['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng'])[g % 10 + 1] || ' ' ||
    (ARRAY['Văn', 'Thị', 'Minh', 'Quốc', 'Hoàng', 'Thanh', 'Đức', 'Ngọc', 'Gia', 'Bảo'])[(g / 10) % 10 + 1] || ' ' ||
    (ARRAY['Hùng', 'Dũng', 'Tuấn', 'Kiệt', 'Phúc', 'Linh', 'Hương', 'Tâm', 'Thảo', 'Khoa'])[(g / 100) % 10 + 1] || ' ' || g AS full_name,
    '09' || LPAD(g::text, 8, '0') AS phone,
    'khachhang' || g || '@mekong-client.vn' AS email,
    'Số ' || (g % 300 + 1) || ', ' ||
    (ARRAY[
        'P. Tân Hiệp, TP. Biên Hòa, Đồng Nai',
        'P. Thống Nhất, TP. Biên Hòa, Đồng Nai',
        'P. Long Bình, TP. Biên Hòa, Đồng Nai',
        'TT. Long Thành, H. Long Thành, Đồng Nai',
        'Xã Hiệp Phước, H. Nhơn Trạch, Đồng Nai',
        'TT. Trảng Bom, H. Trảng Bom, Đồng Nai',
        'P. Xuân An, TP. Long Khánh, Đồng Nai'
    ])[g % 7 + 1] AS address,
    (ARRAY['PHONE', 'EMAIL', 'SMS'])[g % 3 + 1] AS preferred_contact_method,
    (g % 2 = 0) AS consent_marketing,
    CURRENT_TIMESTAMP - ((1000 - g) || ' hours')::interval AS created_at
FROM generate_series(6, 400) AS g
ON CONFLICT (phone) DO NOTHING;

-- 10.2 Sinh thêm 995 Khách hàng tiềm năng (g = 6..1000) -> ĐẠT ĐÚNG 1.000 LEADS phân bổ đều trên 8 dòng xe (model_id 1..8)
INSERT INTO leads (
    lead_id, lead_code, customer_id, assigned_sales_staff_id, source, interested_model_id,
    budget_min, budget_max, lead_status, priority, ai_score, ai_classification,
    last_contact_date, next_follow_up_date, lost_reason, created_by, created_at,
    contact_full_name, contact_phone
)
SELECT
    ('a0000000-0000-4000-8000-' || LPAD(g::text, 12, '0'))::uuid AS lead_id,
    'LEAD-2026-' || LPAD(g::text, 4, '0') AS lead_code,
    CASE
        WHEN g <= 400 THEN ('c0000000-0000-4000-8000-' || LPAD(g::text, 12, '0'))::uuid
        ELSE NULL
    END AS customer_id,
    CASE
        WHEN g % 2 = 0 THEN '11111111-1111-4111-8111-111111111104'::uuid
        ELSE '11111111-1111-4111-8111-111111111105'::uuid
    END AS assigned_sales_staff_id,
    (ARRAY['SHOWROOM_DIRECT', 'WEB_PORTAL', 'EVENT', 'FACEBOOK', 'HOTLINE'])[g % 5 + 1] AS source,
    (g % 8 + 1) AS interested_model_id,
    450000000.00 + ((g % 8) * 120000000.00) AS budget_min,
    600000000.00 + ((g % 8) * 140000000.00) AS budget_max,
    CASE
        WHEN g <= 203 THEN 'WON'
        WHEN g <= 350 THEN 'NEGOTIATING'
        WHEN g <= 500 THEN 'TEST_DRIVEN'
        WHEN g <= 700 THEN 'CONTACTED'
        WHEN g <= 850 THEN 'NEW'
        ELSE 'LOST'
    END AS lead_status,
    CASE
        WHEN g <= 203 THEN 'HIGH'
        WHEN g <= 350 THEN 'URGENT'
        WHEN g <= 700 THEN 'NORMAL'
        ELSE 'LOW'
    END AS priority,
    CASE
        WHEN g <= 203 THEN ROUND((82.00 + (g % 18) * 0.95)::numeric, 2)
        WHEN g <= 350 THEN ROUND((75.00 + (g % 20) * 0.85)::numeric, 2)
        WHEN g <= 500 THEN ROUND((55.00 + (g % 20) * 0.90)::numeric, 2)
        WHEN g <= 700 THEN ROUND((40.00 + (g % 25) * 0.75)::numeric, 2)
        WHEN g <= 850 THEN ROUND((25.00 + (g % 30) * 0.60)::numeric, 2)
        ELSE ROUND((5.00 + (g % 25) * 0.80)::numeric, 2)
    END AS ai_score,
    CASE
        WHEN g <= 300 THEN 'HOT'
        WHEN g <= 650 THEN 'WARM'
        ELSE 'COLD'
    END AS ai_classification,
    CURRENT_TIMESTAMP - ((1050 - g) || ' hours')::interval AS last_contact_date,
    CASE
        WHEN g BETWEEN 204 AND 850 THEN CURRENT_TIMESTAMP + (((g % 14) - 3) || ' days')::interval
        ELSE NULL
    END AS next_follow_up_date,
    CASE
        WHEN g > 850 THEN (ARRAY[
            'Khách chuyển sang mua xe hãng khác cùng phân khúc',
            'Chưa đủ điều kiện chứng minh thu nhập vay ngân hàng',
            'Tạm hoãn kế hoạch mua xe sang năm sau',
            'Không thống nhất được mức chiết khấu tiền mặt'
        ])[g % 4 + 1]
        ELSE NULL
    END AS lost_reason,
    CASE
        WHEN g % 2 = 0 THEN '11111111-1111-4111-8111-111111111104'::uuid
        ELSE '11111111-1111-4111-8111-111111111105'::uuid
    END AS created_by,
    CURRENT_TIMESTAMP - ((1100 - g) || ' hours')::interval AS created_at,
    seed_customer.full_name AS contact_full_name,
    seed_customer.phone AS contact_phone
FROM generate_series(6, 1000) AS g
LEFT JOIN customers seed_customer ON seed_customer.customer_id = CASE
    WHEN g <= 400 THEN ('c0000000-0000-4000-8000-' || LPAD(g::text, 12, '0'))::uuid
    ELSE NULL END
ON CONFLICT (lead_id) DO NOTHING;

-- 10.3 Sinh tự động 198 Báo giá (sales_quotations) khớp giá niêm yết thực tế của 32 phiên bản (c = 3..200)
INSERT INTO sales_quotations (
    quotation_id, quotation_code, version_no, lead_id, variant_id, sales_staff_id,
    base_price, discount_amount, accessories_amount, registration_fee_estimated, insurance_estimated,
    total_amount, requires_manager_approval, approval_status, approved_by_manager_id, approved_at, created_at
)
SELECT
    ('f0000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS quotation_id,
    'BG-2026-' || LPAD((c + 1)::text, 4, '0') AS quotation_code,
    1 AS version_no,
    ('a0000000-0000-4000-8000-' || LPAD((c + 3)::text, 12, '0'))::uuid AS lead_id,
    v_id AS variant_id,
    staff_id AS sales_staff_id,
    v_price AS base_price,
    10000000.00 AS discount_amount,
    5000000.00 AS accessories_amount,
    ROUND(v_price * 0.10, 2) AS registration_fee_estimated,
    ROUND(v_price * 0.015, 2) AS insurance_estimated,
    (v_price - 10000000.00 + 5000000.00 + ROUND(v_price * 0.10, 2) + ROUND(v_price * 0.015, 2)) AS total_amount,
    (c % 10 = 0) AS requires_manager_approval,
    'APPROVED' AS approval_status,
    CASE WHEN c % 10 = 0 THEN '11111111-1111-4111-8111-111111111103'::uuid ELSE NULL END AS approved_by_manager_id,
    CURRENT_TIMESTAMP - ((250 - c) || ' days')::interval AS approved_at,
    CURRENT_TIMESTAMP - ((255 - c) || ' days')::interval AS created_at
FROM (
    SELECT
        c,
        ((c - 2) % 32 + 1) AS v_id,
        CASE ((c - 2) % 32 + 1)
            WHEN 1  THEN 873000000.00
            WHEN 2  THEN 820000000.00
            WHEN 3  THEN 860000000.00
            WHEN 4  THEN 755000000.00
            WHEN 5  THEN 878000000.00
            WHEN 6  THEN 780000000.00
            WHEN 7  THEN 725000000.00
            WHEN 8  THEN 725000000.00
            WHEN 9  THEN 999000000.00
            WHEN 10 THEN 903000000.00
            WHEN 11 THEN 706000000.00
            WHEN 12 THEN 632000000.00
            WHEN 13 THEN 1542000000.00
            WHEN 14 THEN 1460000000.00
            WHEN 15 THEN 1495000000.00
            WHEN 16 THEN 1220000000.00
            WHEN 17 THEN 553000000.00
            WHEN 18 THEN 545000000.00
            WHEN 19 THEN 488000000.00
            WHEN 20 THEN 458000000.00
            WHEN 21 THEN 1358000000.00
            WHEN 22 THEN 1185000000.00
            WHEN 23 THEN 1055000000.00
            WHEN 24 THEN 1250000000.00
            WHEN 25 THEN 968000000.00
            WHEN 26 THEN 960000000.00
            WHEN 27 THEN 825000000.00
            WHEN 28 THEN 730000000.00
            WHEN 29 THEN 668000000.00
            WHEN 30 THEN 660000000.00
            WHEN 31 THEN 646000000.00
            ELSE         638000000.00
        END AS v_price,
        CASE
            WHEN (c + 3) % 2 = 0 THEN '11111111-1111-4111-8111-111111111104'::uuid
            ELSE '11111111-1111-4111-8111-111111111105'::uuid
        END AS staff_id
    FROM generate_series(3, 200) AS c
) AS q
ON CONFLICT (quotation_id) DO NOTHING;

-- 10.4 Sinh tự động 198 Lệnh giữ VIN (vin_reservations) khớp 1-1 với VIN thực tế trong 02_vehicle.sql
INSERT INTO vin_reservations (
    reservation_id, vin, lead_id, quotation_id, sales_staff_id, approved_by_manager_id,
    deposit_id, hold_type, status, expires_at, created_at
)
SELECT
    ('e0000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS reservation_id,
    vin_full AS vin,
    ('a0000000-0000-4000-8000-' || LPAD((c + 3)::text, 12, '0'))::uuid AS lead_id,
    ('f0000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS quotation_id,
    CASE
        WHEN (c + 3) % 2 = 0 THEN '11111111-1111-4111-8111-111111111104'::uuid
        ELSE '11111111-1111-4111-8111-111111111105'::uuid
    END AS sales_staff_id,
    NULL AS approved_by_manager_id,
    ('99999999-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS deposit_id,
    'STOCK_HOLD' AS hold_type,
    'CONVERTED_CONTRACT' AS status,
    CURRENT_TIMESTAMP - ((240 - c) || ' days')::interval AS expires_at,
    CURRENT_TIMESTAMP - ((245 - c) || ' days')::interval AS created_at
FROM (
    SELECT
        c,
        CASE
            WHEN ((c - 2) % 32 + 1) IN (1, 2)        THEN 'MR2KUAAG2N0' || LPAD((57000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (3, 4)        THEN 'MR2KUAAG6N0' || LPAD((45000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) = 5              THEN 'RKLBA0BE4N1' || LPAD((5000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (6, 7, 8)     THEN 'RKLBB0BE7P0' || LPAD((46000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (9, 10)       THEN 'MR0BA8CD4N0' || LPAD((24000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (11, 12)      THEN 'MR0DB9CD6T5' || LPAD((178000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (13, 14)      THEN 'JTNAG4CK5S3' || LPAD((16000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (15, 16)      THEN 'JTNB24HK8N3' || LPAD((116000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (17,18,19,20) THEN 'RL4B23F32L5' || LPAD((88000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (21, 24)      THEN 'MHFBA3FS2R1' || LPAD((55000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (22, 23)      THEN 'RL4AB3GS8L2' || LPAD((887000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (25, 26)      THEN 'MHFABAAA3S0' || LPAD((35000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (27, 28)      THEN 'MHFAABAA6R0' || LPAD((606000 + (c - 1))::text, 6, '0')
            ELSE                                          'RL4AB1BB4R6' || LPAD((303300 + (c - 1))::text, 6, '0')
        END AS vin_full
    FROM generate_series(3, 200) AS c
) AS r
ON CONFLICT (reservation_id) DO NOTHING;

-- 10.5 Sinh tự động 198 Hợp đồng mua bán xe (sales_contracts c = 3..200) -> ĐẠT ĐÚNG 200 HỢP ĐỒNG
INSERT INTO sales_contracts (
    contract_id, contract_number, lead_id, quotation_id, reservation_id, customer_id,
    vin, sales_staff_id, total_price, paid_amount, payment_method_expected,
    contract_status, workflow_status, pdi_passed_snapshot, created_at, signed_at
)
SELECT
    ('b0000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS contract_id,
    'HDMB-2026-' || LPAD(c::text, 4, '0') AS contract_number,
    ('a0000000-0000-4000-8000-' || LPAD((c + 3)::text, 12, '0'))::uuid AS lead_id,
    ('f0000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS quotation_id,
    ('e0000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS reservation_id,
    ('c0000000-0000-4000-8000-' || LPAD((c + 3)::text, 12, '0'))::uuid AS customer_id,
    vin_full AS vin,
    staff_id AS sales_staff_id,
    contract_val AS total_price,
    CASE
        WHEN c <= 186 THEN contract_val
        ELSE 50000000.00
    END AS paid_amount,
    (ARRAY['BANK_TRANSFER', 'FINANCING', 'CASH'])[c % 3 + 1] AS payment_method_expected,
    CASE
        WHEN c <= 186 THEN 'FULLY_PAID'
        ELSE 'DEPOSITED'
    END AS contract_status,
    'VERIFIED' AS workflow_status,
    (c <= 186) AS pdi_passed_snapshot,
    CURRENT_TIMESTAMP - ((240 - c) || ' days')::interval AS created_at,
    CURRENT_TIMESTAMP - ((239 - c) || ' days')::interval AS signed_at
FROM (
    SELECT
        c,
        vin_full,
        (v_price - 10000000.00 + 5000000.00 + ROUND(v_price * 0.015, 2)) AS contract_val,
        CASE
            WHEN (c + 3) % 2 = 0 THEN '11111111-1111-4111-8111-111111111104'::uuid
            ELSE '11111111-1111-4111-8111-111111111105'::uuid
        END AS staff_id
    FROM (
        SELECT
            c,
            CASE
                WHEN ((c - 2) % 32 + 1) IN (1, 2)        THEN 'MR2KUAAG2N0' || LPAD((57000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (3, 4)        THEN 'MR2KUAAG6N0' || LPAD((45000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) = 5              THEN 'RKLBA0BE4N1' || LPAD((5000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (6, 7, 8)     THEN 'RKLBB0BE7P0' || LPAD((46000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (9, 10)       THEN 'MR0BA8CD4N0' || LPAD((24000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (11, 12)      THEN 'MR0DB9CD6T5' || LPAD((178000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (13, 14)      THEN 'JTNAG4CK5S3' || LPAD((16000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (15, 16)      THEN 'JTNB24HK8N3' || LPAD((116000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (17,18,19,20) THEN 'RL4B23F32L5' || LPAD((88000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (21, 24)      THEN 'MHFBA3FS2R1' || LPAD((55000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (22, 23)      THEN 'RL4AB3GS8L2' || LPAD((887000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (25, 26)      THEN 'MHFABAAA3S0' || LPAD((35000 + (c - 1))::text, 6, '0')
                WHEN ((c - 2) % 32 + 1) IN (27, 28)      THEN 'MHFAABAA6R0' || LPAD((606000 + (c - 1))::text, 6, '0')
                ELSE                                          'RL4AB1BB4R6' || LPAD((303300 + (c - 1))::text, 6, '0')
            END AS vin_full,
            CASE ((c - 2) % 32 + 1)
                WHEN 1  THEN 873000000.00
                WHEN 2  THEN 820000000.00
                WHEN 3  THEN 860000000.00
                WHEN 4  THEN 755000000.00
                WHEN 5  THEN 878000000.00
                WHEN 6  THEN 780000000.00
                WHEN 7  THEN 725000000.00
                WHEN 8  THEN 725000000.00
                WHEN 9  THEN 999000000.00
                WHEN 10 THEN 903000000.00
                WHEN 11 THEN 706000000.00
                WHEN 12 THEN 632000000.00
                WHEN 13 THEN 1542000000.00
                WHEN 14 THEN 1460000000.00
                WHEN 15 THEN 1495000000.00
                WHEN 16 THEN 1220000000.00
                WHEN 17 THEN 553000000.00
                WHEN 18 THEN 545000000.00
                WHEN 19 THEN 488000000.00
                WHEN 20 THEN 458000000.00
                WHEN 21 THEN 1358000000.00
                WHEN 22 THEN 1185000000.00
                WHEN 23 THEN 1055000000.00
                WHEN 24 THEN 1250000000.00
                WHEN 25 THEN 968000000.00
                WHEN 26 THEN 960000000.00
                WHEN 27 THEN 825000000.00
                WHEN 28 THEN 730000000.00
                WHEN 29 THEN 668000000.00
                WHEN 30 THEN 660000000.00
                WHEN 31 THEN 646000000.00
                ELSE         638000000.00
            END AS v_price
        FROM generate_series(3, 200) AS c
    ) AS base
) AS sub
ON CONFLICT (contract_number) DO NOTHING;

-- 10.6 Sinh tự động Khoản thu chi hộ đăng ký xe (registration_expenses) cho Hợp đồng 3..200
INSERT INTO registration_expenses (
    expense_id, contract_id, case_code, tax_fee_estimated, plate_fee_estimated,
    inspection_fee_estimated, service_fee, total_collected, total_actual_spent,
    assigned_staff_id, license_plate_issued, status, notes
)
SELECT
    ('20000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS expense_id,
    ('b0000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS contract_id,
    'DKH-2026-' || LPAD(c::text, 4, '0') AS case_code,
    78000000.00 AS tax_fee_estimated,
    1000000.00 AS plate_fee_estimated,
    1900000.00 AS inspection_fee_estimated,
    2000000.00 AS service_fee,
    82900000.00 AS total_collected,
    CASE WHEN c <= 151 THEN 82900000.00 ELSE NULL END AS total_actual_spent,
    '11111111-1111-4111-8111-111111111104'::uuid AS assigned_staff_id,
    CASE WHEN c <= 151 THEN '60A-' || LPAD((10000 + c)::text, 5, '0') ELSE NULL END AS license_plate_issued,
    CASE WHEN c <= 151 THEN 'SETTLED' ELSE 'PREPARING' END AS status,
    'Hồ sơ thu chi hộ đăng ký xe tách riêng khỏi doanh thu hợp đồng HDMB-2026-' || LPAD(c::text, 4, '0')
FROM generate_series(3, 200) AS c
ON CONFLICT (case_code) DO NOTHING;

-- 10.7 Sinh tự động Biên bản bàn giao xe (vehicle_handovers) cho Hợp đồng 3..151 (Tổng cộng 150 xe đã bàn giao)
INSERT INTO vehicle_handovers (
    handover_id, contract_id, vin, sales_staff_id, handover_date,
    odometer_reading, checklist_result, customer_signature_url, status
)
SELECT
    ('40000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS handover_id,
    ('b0000000-0000-4000-8000-' || LPAD(c::text, 12, '0'))::uuid AS contract_id,
    vin_full AS vin,
    CASE
        WHEN (c + 3) % 2 = 0 THEN '11111111-1111-4111-8111-111111111104'::uuid
        ELSE '11111111-1111-4111-8111-111111111105'::uuid
    END AS sales_staff_id,
    CURRENT_TIMESTAMP - ((230 - c) || ' days')::interval AS handover_date,
    (8 + (c % 15)) AS odometer_reading,
    '{"exterior_paint": "PASSED", "interior_cleanliness": "PASSED", "spare_tire_and_tools": "PASSED", "two_smart_keys": "PASSED", "warranty_booklet_activated": true}'::jsonb AS checklist_result,
    'https://storage.mekongauto.vn/signatures/sig_hdmb_' || LPAD(c::text, 4, '0') || '.png' AS customer_signature_url,
    'COMPLETED' AS status
FROM (
    SELECT
        c,
        CASE
            WHEN ((c - 2) % 32 + 1) IN (1, 2)        THEN 'MR2KUAAG2N0' || LPAD((57000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (3, 4)        THEN 'MR2KUAAG6N0' || LPAD((45000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) = 5              THEN 'RKLBA0BE4N1' || LPAD((5000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (6, 7, 8)     THEN 'RKLBB0BE7P0' || LPAD((46000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (9, 10)       THEN 'MR0BA8CD4N0' || LPAD((24000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (11, 12)      THEN 'MR0DB9CD6T5' || LPAD((178000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (13, 14)      THEN 'JTNAG4CK5S3' || LPAD((16000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (15, 16)      THEN 'JTNB24HK8N3' || LPAD((116000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (17,18,19,20) THEN 'RL4B23F32L5' || LPAD((88000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (21, 24)      THEN 'MHFBA3FS2R1' || LPAD((55000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (22, 23)      THEN 'RL4AB3GS8L2' || LPAD((887000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (25, 26)      THEN 'MHFABAAA3S0' || LPAD((35000 + (c - 1))::text, 6, '0')
            WHEN ((c - 2) % 32 + 1) IN (27, 28)      THEN 'MHFAABAA6R0' || LPAD((606000 + (c - 1))::text, 6, '0')
            ELSE                                          'RL4AB1BB4R6' || LPAD((303300 + (c - 1))::text, 6, '0')
        END AS vin_full
    FROM generate_series(3, 151) AS c
) AS h
ON CONFLICT (contract_id) DO NOTHING;

COMMIT;
