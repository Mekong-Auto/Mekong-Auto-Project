-- =============================================================================
-- Explicit input mapping schema for Sales v1 -> v2 upgrade
-- Populate these tables BEFORE running sales_v1_to_v2.sql when v1 tables contain rows.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS migration_input;

CREATE TABLE IF NOT EXISTS migration_input.upgrade_options (
    singleton_id INT PRIMARY KEY CHECK (singleton_id = 1),
    v1_timestamp_tz TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS migration_input.timestamp_column_tz (
    table_name TEXT NOT NULL,
    column_name TEXT NOT NULL,
    source_tz TEXT NOT NULL,
    PRIMARY KEY (table_name, column_name)
);

CREATE TABLE IF NOT EXISTS migration_input.customer_owner_mapping (
    customer_id UUID PRIMARY KEY,
    sales_staff_id UUID NOT NULL
);

CREATE TABLE IF NOT EXISTS migration_input.lead_conversion_mapping (
    lead_id UUID PRIMARY KEY,
    customer_converted_at TIMESTAMPTZ NOT NULL,
    customer_converted_by UUID NOT NULL
);

CREATE TABLE IF NOT EXISTS migration_input.contract_mapping (
    contract_id UUID PRIMARY KEY,
    lead_id UUID NOT NULL,
    quotation_id UUID NULL,
    reservation_id UUID NULL,
    payment_method_expected VARCHAR(20) NOT NULL
        CHECK (payment_method_expected IN ('CASH', 'BANK_TRANSFER', 'FINANCING', 'OTHER')),
    pdi_passed_snapshot BOOLEAN NOT NULL,
    signed_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS migration_input.contract_item_type_mapping (
    item_id UUID PRIMARY KEY,
    item_type_v2 VARCHAR(24) NOT NULL
        CHECK (item_type_v2 IN ('VEHICLE', 'ACCESSORY', 'INSURANCE', 'PROMOTION', 'OTHER'))
);

CREATE TABLE IF NOT EXISTS migration_input.registration_expense_mapping (
    expense_id UUID PRIMARY KEY,
    case_code VARCHAR(50) NOT NULL UNIQUE,
    total_collected NUMERIC(15,2) NOT NULL CHECK (total_collected >= 0),
    total_actual_spent NUMERIC(15,2) NULL CHECK (total_actual_spent IS NULL OR total_actual_spent >= 0),
    status_v2 VARCHAR(20) NOT NULL
        CHECK (status_v2 IN ('NOT_STARTED', 'PREPARING', 'SUBMITTED', 'PROCESSING', 'COMPLETED', 'SETTLED', 'CANCELLED')),
    assigned_staff_id UUID NULL,
    license_plate_issued VARCHAR(20) NULL,
    notes TEXT NULL
);

CREATE TABLE IF NOT EXISTS migration_input.bank_loan_mapping (
    dossier_id UUID PRIMARY KEY,
    updated_by UUID NOT NULL,
    status_v2 VARCHAR(20) NOT NULL
        CHECK (status_v2 IN ('NOT_STARTED', 'PREPARING', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'DISBURSED', 'CANCELLED')),
    application_reference VARCHAR(120) NULL,
    loan_amount_approved NUMERIC(15,2) NULL CHECK (loan_amount_approved IS NULL OR loan_amount_approved >= 0),
    interest_rate_annual NUMERIC(5,2) NULL,
    loan_term_months INT NULL CHECK (loan_term_months IS NULL OR loan_term_months > 0),
    guarantee_letter_url TEXT NULL,
    notes TEXT NULL
);
