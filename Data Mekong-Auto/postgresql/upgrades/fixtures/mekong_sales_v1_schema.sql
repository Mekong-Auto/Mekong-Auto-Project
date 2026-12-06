--
-- PostgreSQL database dump
--

\restrict 0pruUadoMfT6KccOYmYvOmDrHYNyuCh7LTTrGyWEBMQTfThfElea7KfdCTil99S

-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.11

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: bank_loan_dossiers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bank_loan_dossiers (
    loan_id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_id uuid NOT NULL,
    bank_name character varying(64) NOT NULL,
    loan_amount numeric(15,2) NOT NULL,
    approval_status character varying(20) NOT NULL,
    disbursement_reference character varying(64),
    disbursed_at timestamp with time zone,
    CONSTRAINT bank_loan_dossiers_approval_status_check CHECK (((approval_status)::text = ANY ((ARRAY['SUBMITTED'::character varying, 'PRE_APPROVED'::character varying, 'REJECTED'::character varying, 'DISBURSED'::character varying])::text[]))),
    CONSTRAINT bank_loan_dossiers_loan_amount_check CHECK ((loan_amount >= (0)::numeric))
);


--
-- Name: customers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customers (
    customer_id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    identity_number character varying(32),
    full_name character varying(100) NOT NULL,
    phone character varying(20) NOT NULL,
    email character varying(128),
    address character varying(500),
    created_at timestamp(3) without time zone DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text) NOT NULL
);


--
-- Name: leads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.leads (
    lead_id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_id uuid,
    assigned_sales_staff_id uuid NOT NULL,
    source character varying(32) NOT NULL,
    interested_model_id integer NOT NULL,
    lead_status character varying(24) NOT NULL,
    ai_score numeric(5,2) DEFAULT 0 NOT NULL,
    ai_classification character varying(8) NOT NULL,
    last_contact_date timestamp(3) without time zone,
    next_follow_up_date timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text) NOT NULL,
    updated_at timestamp(3) without time zone DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text) NOT NULL,
    CONSTRAINT leads_ai_classification_check CHECK (((ai_classification)::text = ANY ((ARRAY['HOT'::character varying, 'WARM'::character varying, 'COLD'::character varying])::text[]))),
    CONSTRAINT leads_ai_score_check CHECK (((ai_score >= (0)::numeric) AND (ai_score <= (100)::numeric))),
    CONSTRAINT leads_lead_status_check CHECK (((lead_status)::text = ANY ((ARRAY['NEW'::character varying, 'CONTACTED'::character varying, 'TEST_DRIVEN'::character varying, 'NEGOTIATING'::character varying, 'WON'::character varying, 'LOST'::character varying])::text[])))
);


--
-- Name: registration_expenses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.registration_expenses (
    registration_id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_id uuid NOT NULL,
    registration_tax_fee numeric(15,2) DEFAULT 0.00 NOT NULL,
    plate_fee numeric(15,2) DEFAULT 0.00 NOT NULL,
    inspection_fee numeric(15,2) DEFAULT 0.00 NOT NULL,
    road_maintenance_fee numeric(15,2) DEFAULT 0.00 NOT NULL,
    civil_insurance_fee numeric(15,2) DEFAULT 0.00 NOT NULL,
    service_charge numeric(15,2) DEFAULT 0.00 NOT NULL,
    status character varying(20) NOT NULL,
    CONSTRAINT registration_expenses_civil_insurance_fee_check CHECK ((civil_insurance_fee >= (0)::numeric)),
    CONSTRAINT registration_expenses_inspection_fee_check CHECK ((inspection_fee >= (0)::numeric)),
    CONSTRAINT registration_expenses_plate_fee_check CHECK ((plate_fee >= (0)::numeric)),
    CONSTRAINT registration_expenses_registration_tax_fee_check CHECK ((registration_tax_fee >= (0)::numeric)),
    CONSTRAINT registration_expenses_road_maintenance_fee_check CHECK ((road_maintenance_fee >= (0)::numeric)),
    CONSTRAINT registration_expenses_service_charge_check CHECK ((service_charge >= (0)::numeric)),
    CONSTRAINT registration_expenses_status_check CHECK (((status)::text = ANY ((ARRAY['ADVANCED'::character varying, 'SUBMITTED'::character varying, 'SETTLED'::character varying])::text[])))
);


--
-- Name: sales_contract_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_contract_items (
    item_id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_id uuid NOT NULL,
    item_type character varying(20) NOT NULL,
    item_code character varying(64) NOT NULL,
    item_name character varying(128) NOT NULL,
    quantity integer DEFAULT 1 NOT NULL,
    unit_price numeric(15,2) NOT NULL,
    total_amount numeric(15,2) NOT NULL,
    CONSTRAINT sales_contract_items_item_type_check CHECK (((item_type)::text = ANY ((ARRAY['ACCESSORY'::character varying, 'INSURANCE'::character varying, 'EXTENDED_WARRANTY'::character varying])::text[]))),
    CONSTRAINT sales_contract_items_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT sales_contract_items_total_amount_check CHECK ((total_amount >= (0)::numeric)),
    CONSTRAINT sales_contract_items_unit_price_check CHECK ((unit_price >= (0)::numeric))
);


--
-- Name: sales_contracts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_contracts (
    contract_id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_number character varying(32) NOT NULL,
    customer_id uuid NOT NULL,
    vin character varying(17) NOT NULL,
    sales_staff_id uuid NOT NULL,
    total_price numeric(15,2) NOT NULL,
    paid_amount numeric(15,2) DEFAULT 0 NOT NULL,
    contract_status character varying(20) NOT NULL,
    created_at timestamp(3) without time zone DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text) NOT NULL,
    vehicle_price numeric(15,2) DEFAULT 0.00 NOT NULL,
    accessory_total numeric(15,2) DEFAULT 0.00 NOT NULL,
    service_fee_total numeric(15,2) DEFAULT 0.00 NOT NULL,
    on_behalf_total numeric(15,2) DEFAULT 0.00 NOT NULL,
    payment_method character varying(20) DEFAULT 'CASH'::character varying NOT NULL,
    CONSTRAINT ck_sales_contracts_payment_method CHECK (((payment_method)::text = ANY ((ARRAY['CASH'::character varying, 'BANK_INSTALLMENT'::character varying])::text[]))),
    CONSTRAINT sales_contracts_contract_status_check CHECK (((contract_status)::text = ANY ((ARRAY['DRAFT'::character varying, 'DEPOSITED'::character varying, 'DISBURSED'::character varying, 'FULLY_PAID'::character varying, 'CANCELLED'::character varying])::text[])))
);


--
-- Name: sales_quotations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_quotations (
    quotation_id uuid DEFAULT gen_random_uuid() NOT NULL,
    lead_id uuid NOT NULL,
    variant_id integer NOT NULL,
    sales_staff_id uuid NOT NULL,
    base_price numeric(15,2) NOT NULL,
    discount_amount numeric(15,2) DEFAULT 0 NOT NULL,
    registration_fee_estimated numeric(15,2) DEFAULT 0 NOT NULL,
    insurance_estimated numeric(15,2) DEFAULT 0 NOT NULL,
    total_amount numeric(15,2) NOT NULL,
    requires_manager_approval boolean DEFAULT false NOT NULL,
    approval_status character varying(16) DEFAULT 'DRAFT'::character varying NOT NULL,
    CONSTRAINT sales_quotations_approval_status_check CHECK (((approval_status)::text = ANY ((ARRAY['DRAFT'::character varying, 'PENDING'::character varying, 'APPROVED'::character varying, 'REJECTED'::character varying])::text[])))
);


--
-- Name: test_drive_appointments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.test_drive_appointments (
    appointment_id uuid DEFAULT gen_random_uuid() NOT NULL,
    lead_id uuid NOT NULL,
    customer_id uuid NOT NULL,
    vehicle_inventory_id character varying(17) NOT NULL,
    sales_staff_id uuid NOT NULL,
    appointment_date timestamp(3) without time zone NOT NULL,
    license_image_url character varying(1000) NOT NULL,
    status character varying(16) NOT NULL,
    feedback_notes character varying(1000),
    CONSTRAINT test_drive_appointments_status_check CHECK (((status)::text = ANY ((ARRAY['SCHEDULED'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying])::text[])))
);


--
-- Name: vehicle_handovers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vehicle_handovers (
    handover_id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_id uuid NOT NULL,
    vin character varying(17) NOT NULL,
    sales_staff_id uuid NOT NULL,
    handover_date timestamp(3) without time zone NOT NULL,
    odometer_reading integer NOT NULL,
    checklist_result text NOT NULL,
    customer_signature_url character varying(1000) NOT NULL,
    status character varying(16) NOT NULL,
    CONSTRAINT vehicle_handovers_odometer_reading_check CHECK ((odometer_reading >= 0)),
    CONSTRAINT vehicle_handovers_status_check CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'COMPLETED'::character varying])::text[])))
);


--
-- Name: vin_reservations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vin_reservations (
    reservation_id uuid DEFAULT gen_random_uuid() NOT NULL,
    vin character varying(17) NOT NULL,
    lead_id uuid NOT NULL,
    sales_staff_id uuid NOT NULL,
    approved_by_manager_id uuid,
    deposit_id uuid,
    hold_type character varying(24) NOT NULL,
    status character varying(20) NOT NULL,
    expires_at timestamp(3) without time zone NOT NULL,
    created_at timestamp(3) without time zone DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text) NOT NULL,
    CONSTRAINT vin_reservations_hold_type_check CHECK (((hold_type)::text = ANY ((ARRAY['PRE_ORDER_INCOMING'::character varying, 'STOCK_HOLD'::character varying])::text[]))),
    CONSTRAINT vin_reservations_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING_DEPOSIT'::character varying, 'LOCKED'::character varying, 'EXPIRED'::character varying, 'CANCELLED'::character varying, 'CONVERTED_CONTRACT'::character varying])::text[])))
);


--
-- Name: bank_loan_dossiers bank_loan_dossiers_contract_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_loan_dossiers
    ADD CONSTRAINT bank_loan_dossiers_contract_id_key UNIQUE (contract_id);


--
-- Name: bank_loan_dossiers bank_loan_dossiers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_loan_dossiers
    ADD CONSTRAINT bank_loan_dossiers_pkey PRIMARY KEY (loan_id);


--
-- Name: customers customers_identity_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_identity_number_key UNIQUE (identity_number);


--
-- Name: customers customers_phone_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_phone_key UNIQUE (phone);


--
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (customer_id);


--
-- Name: customers customers_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_user_id_key UNIQUE (user_id);


--
-- Name: leads leads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_pkey PRIMARY KEY (lead_id);


--
-- Name: registration_expenses registration_expenses_contract_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_expenses
    ADD CONSTRAINT registration_expenses_contract_id_key UNIQUE (contract_id);


--
-- Name: registration_expenses registration_expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_expenses
    ADD CONSTRAINT registration_expenses_pkey PRIMARY KEY (registration_id);


--
-- Name: sales_contract_items sales_contract_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_contract_items
    ADD CONSTRAINT sales_contract_items_pkey PRIMARY KEY (item_id);


--
-- Name: sales_contracts sales_contracts_contract_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_contracts
    ADD CONSTRAINT sales_contracts_contract_number_key UNIQUE (contract_number);


--
-- Name: sales_contracts sales_contracts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_contracts
    ADD CONSTRAINT sales_contracts_pkey PRIMARY KEY (contract_id);


--
-- Name: sales_contracts sales_contracts_vin_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_contracts
    ADD CONSTRAINT sales_contracts_vin_key UNIQUE (vin);


--
-- Name: sales_quotations sales_quotations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_quotations
    ADD CONSTRAINT sales_quotations_pkey PRIMARY KEY (quotation_id);


--
-- Name: test_drive_appointments test_drive_appointments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.test_drive_appointments
    ADD CONSTRAINT test_drive_appointments_pkey PRIMARY KEY (appointment_id);


--
-- Name: vehicle_handovers vehicle_handovers_contract_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicle_handovers
    ADD CONSTRAINT vehicle_handovers_contract_id_key UNIQUE (contract_id);


--
-- Name: vehicle_handovers vehicle_handovers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicle_handovers
    ADD CONSTRAINT vehicle_handovers_pkey PRIMARY KEY (handover_id);


--
-- Name: vin_reservations vin_reservations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vin_reservations
    ADD CONSTRAINT vin_reservations_pkey PRIMARY KEY (reservation_id);


--
-- Name: ix_sales_contract_items_contract_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_sales_contract_items_contract_id ON public.sales_contract_items USING btree (contract_id);


--
-- Name: bank_loan_dossiers fk_bank_loan_dossiers_contract; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_loan_dossiers
    ADD CONSTRAINT fk_bank_loan_dossiers_contract FOREIGN KEY (contract_id) REFERENCES public.sales_contracts(contract_id) ON DELETE RESTRICT;


--
-- Name: registration_expenses fk_registration_expenses_contract; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_expenses
    ADD CONSTRAINT fk_registration_expenses_contract FOREIGN KEY (contract_id) REFERENCES public.sales_contracts(contract_id) ON DELETE RESTRICT;


--
-- Name: sales_contract_items fk_sales_contract_items_contract; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_contract_items
    ADD CONSTRAINT fk_sales_contract_items_contract FOREIGN KEY (contract_id) REFERENCES public.sales_contracts(contract_id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict 0pruUadoMfT6KccOYmYvOmDrHYNyuCh7LTTrGyWEBMQTfThfElea7KfdCTil99S
