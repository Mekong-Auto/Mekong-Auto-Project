-- =============================================================================
-- Sales v1 -> v2 Explicit, Idempotent Upgrade Script (mekong_sales)
-- Separate from Data Mekong-Auto/postgresql/migrations/ automatic bootstrap.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- Shared catalog verification helper used BOTH for replay detection and post-upgrade verification.
CREATE OR REPLACE FUNCTION pg_temp.fn_verify_sales_v2_catalog()
RETURNS TEXT AS $verify$
DECLARE
    v_issues TEXT := '';
    v_tmp TEXT;
BEGIN
    -- 1. Tables, columns, types, nullability, defaults, generated expressions
    WITH expected_cols(tbl, col, typ, not_null, gen_expr, exp_default) AS (
        VALUES
            ('customers','customer_id','uuid',true,'','gen_random_uuid()'),
            ('customers','user_id','uuid',false,'',''),
            ('customers','sales_staff_id','uuid',false,'',''),
            ('customers','identity_number','character varying(32)',false,'',''),
            ('customers','full_name','character varying(160)',true,'',''),
            ('customers','phone','character varying(20)',true,'',''),
            ('customers','email','character varying(128)',false,'',''),
            ('customers','address','text',false,'',''),
            ('customers','preferred_contact_method','character varying(16)',true,'','''PHONE''::character varying'),
            ('customers','consent_marketing','boolean',true,'','false'),
            ('customers','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('customers','updated_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('leads','lead_id','uuid',true,'','gen_random_uuid()'),
            ('leads','lead_code','character varying(40)',false,'',''),
            ('leads','customer_id','uuid',false,'',''),
            ('leads','assigned_sales_staff_id','uuid',false,'',''),
            ('leads','contact_full_name','character varying(160)',false,'',''),
            ('leads','contact_phone','character varying(20)',false,'',''),
            ('leads','contact_email','character varying(128)',false,'',''),
            ('leads','contact_address','character varying(500)',false,'',''),
            ('leads','source','character varying(32)',true,'',''),
            ('leads','interested_model_id','integer',true,'',''),
            ('leads','budget_min','numeric(15,2)',false,'',''),
            ('leads','budget_max','numeric(15,2)',false,'',''),
            ('leads','lead_status','character varying(24)',true,'','''NEW''::character varying'),
            ('leads','priority','character varying(16)',true,'','''NORMAL''::character varying'),
            ('leads','ai_score','numeric(5,2)',true,'','0'),
            ('leads','ai_classification','character varying(8)',true,'','''COLD''::character varying'),
            ('leads','last_contact_date','timestamp with time zone',false,'',''),
            ('leads','next_follow_up_date','timestamp with time zone',false,'',''),
            ('leads','customer_converted_at','timestamp with time zone',false,'',''),
            ('leads','customer_converted_by','uuid',false,'',''),
            ('leads','lost_reason','character varying(500)',false,'',''),
            ('leads','created_by','uuid',false,'',''),
            ('leads','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('leads','updated_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('lead_assignments','assignment_id','uuid',true,'','gen_random_uuid()'),
            ('lead_assignments','lead_id','uuid',true,'',''),
            ('lead_assignments','from_sales_staff_id','uuid',false,'',''),
            ('lead_assignments','to_sales_staff_id','uuid',true,'',''),
            ('lead_assignments','assigned_by_manager_id','uuid',true,'',''),
            ('lead_assignments','reason','character varying(500)',false,'',''),
            ('lead_assignments','assigned_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('lead_activities','activity_id','uuid',true,'','gen_random_uuid()'),
            ('lead_activities','lead_id','uuid',true,'',''),
            ('lead_activities','activity_type','character varying(24)',true,'',''),
            ('lead_activities','activity_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('lead_activities','summary','character varying(300)',true,'',''),
            ('lead_activities','details','text',false,'',''),
            ('lead_activities','outcome','character varying(300)',false,'',''),
            ('lead_activities','next_follow_up_date','timestamp with time zone',false,'',''),
            ('lead_activities','created_by','uuid',true,'',''),
            ('lead_activities','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('test_drive_appointments','appointment_id','uuid',true,'','gen_random_uuid()'),
            ('test_drive_appointments','lead_id','uuid',true,'',''),
            ('test_drive_appointments','customer_id','uuid',false,'',''),
            ('test_drive_appointments','vehicle_inventory_id','character varying(17)',true,'',''),
            ('test_drive_appointments','sales_staff_id','uuid',true,'',''),
            ('test_drive_appointments','appointment_date','timestamp with time zone',true,'',''),
            ('test_drive_appointments','end_at','timestamp with time zone',false,'',''),
            ('test_drive_appointments','license_image_url','text',true,'',''),
            ('test_drive_appointments','status','character varying(16)',true,'','''SCHEDULED''::character varying'),
            ('test_drive_appointments','feedback_notes','text',false,'',''),
            ('test_drive_appointments','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('promotions','promotion_id','uuid',true,'','gen_random_uuid()'),
            ('promotions','promotion_code','character varying(50)',true,'',''),
            ('promotions','promotion_name','character varying(160)',true,'',''),
            ('promotions','description','text',false,'',''),
            ('promotions','discount_type','character varying(16)',true,'',''),
            ('promotions','discount_value','numeric(15,2)',true,'',''),
            ('promotions','start_at','timestamp with time zone',true,'',''),
            ('promotions','end_at','timestamp with time zone',true,'',''),
            ('promotions','terms','jsonb',false,'',''),
            ('promotions','status','character varying(16)',true,'','''ACTIVE''::character varying'),
            ('promotions','created_by','uuid',true,'',''),
            ('promotions','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('sales_quotations','quotation_id','uuid',true,'','gen_random_uuid()'),
            ('sales_quotations','quotation_code','character varying(50)',false,'',''),
            ('sales_quotations','version_no','integer',true,'','1'),
            ('sales_quotations','lead_id','uuid',true,'',''),
            ('sales_quotations','variant_id','integer',true,'',''),
            ('sales_quotations','sales_staff_id','uuid',true,'',''),
            ('sales_quotations','base_price','numeric(15,2)',true,'',''),
            ('sales_quotations','discount_amount','numeric(15,2)',true,'','0'),
            ('sales_quotations','accessories_amount','numeric(15,2)',true,'','0.00'),
            ('sales_quotations','registration_fee_estimated','numeric(15,2)',true,'','0'),
            ('sales_quotations','insurance_estimated','numeric(15,2)',true,'','0'),
            ('sales_quotations','total_amount','numeric(15,2)',true,'',''),
            ('sales_quotations','requires_manager_approval','boolean',true,'','false'),
            ('sales_quotations','approval_status','character varying(16)',true,'','''DRAFT''::character varying'),
            ('sales_quotations','approved_by_manager_id','uuid',false,'',''),
            ('sales_quotations','approved_at','timestamp with time zone',false,'',''),
            ('sales_quotations','rejection_reason','character varying(500)',false,'',''),
            ('sales_quotations','valid_until','timestamp with time zone',false,'',''),
            ('sales_quotations','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('sales_quotations','updated_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('sales_quotations','promotion_id','uuid',false,'',''),
            ('sales_quotations','promotion_code_snapshot','character varying(50)',false,'',''),
            ('sales_quotations','promotion_discount_amount','numeric(15,2)',true,'','0.00'),
            ('sales_quotations','promotion_applied_at','timestamp with time zone',false,'',''),
            ('sales_quotations','promotion_snapshot','jsonb',false,'',''),

            ('vin_reservations','reservation_id','uuid',true,'','gen_random_uuid()'),
            ('vin_reservations','vin','character varying(17)',true,'',''),
            ('vin_reservations','lead_id','uuid',true,'',''),
            ('vin_reservations','quotation_id','uuid',false,'',''),
            ('vin_reservations','sales_staff_id','uuid',true,'',''),
            ('vin_reservations','approved_by_manager_id','uuid',false,'',''),
            ('vin_reservations','deposit_id','uuid',false,'',''),
            ('vin_reservations','hold_type','character varying(24)',true,'',''),
            ('vin_reservations','status','character varying(20)',true,'','''PENDING_DEPOSIT''::character varying'),
            ('vin_reservations','expires_at','timestamp with time zone',true,'',''),
            ('vin_reservations','release_reason','character varying(500)',false,'',''),
            ('vin_reservations','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('vin_reservations','updated_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('sales_contracts','contract_id','uuid',true,'','gen_random_uuid()'),
            ('sales_contracts','contract_number','character varying(32)',true,'',''),
            ('sales_contracts','lead_id','uuid',true,'',''),
            ('sales_contracts','quotation_id','uuid',false,'',''),
            ('sales_contracts','reservation_id','uuid',false,'',''),
            ('sales_contracts','customer_id','uuid',true,'',''),
            ('sales_contracts','vin','character varying(17)',true,'',''),
            ('sales_contracts','sales_staff_id','uuid',true,'',''),
            ('sales_contracts','total_price','numeric(15,2)',true,'',''),
            ('sales_contracts','paid_amount','numeric(15,2)',true,'','0'),
            ('sales_contracts','payment_method_expected','character varying(20)',true,'','''BANK_TRANSFER''::character varying'),
            ('sales_contracts','contract_status','character varying(20)',true,'','''DRAFT''::character varying'),
            ('sales_contracts','pdi_passed_snapshot','boolean',true,'','false'),
            ('sales_contracts','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('sales_contracts','signed_at','timestamp with time zone',false,'',''),
            ('sales_contracts','updated_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('sales_contract_items','item_id','uuid',true,'','gen_random_uuid()'),
            ('sales_contract_items','contract_id','uuid',true,'',''),
            ('sales_contract_items','item_type','character varying(24)',true,'',''),
            ('sales_contract_items','item_name','character varying(200)',true,'',''),
            ('sales_contract_items','promotion_id','uuid',false,'',''),
            ('sales_contract_items','quantity','integer',true,'','1'),
            ('sales_contract_items','unit_price','numeric(15,2)',true,'','0.00'),
            ('sales_contract_items','discount_amount','numeric(15,2)',true,'','0.00'),
            ('sales_contract_items','line_total','numeric(15,2)',true,'','0.00'),

            ('registration_expenses','expense_id','uuid',true,'','gen_random_uuid()'),
            ('registration_expenses','contract_id','uuid',true,'',''),
            ('registration_expenses','case_code','character varying(50)',true,'',''),
            ('registration_expenses','tax_fee_estimated','numeric(15,2)',true,'','0.00'),
            ('registration_expenses','plate_fee_estimated','numeric(15,2)',true,'','0.00'),
            ('registration_expenses','inspection_fee_estimated','numeric(15,2)',true,'','0.00'),
            ('registration_expenses','service_fee','numeric(15,2)',true,'','0.00'),
            ('registration_expenses','total_collected','numeric(15,2)',true,'','0.00'),
            ('registration_expenses','total_actual_spent','numeric(15,2)',false,'',''),
            ('registration_expenses','refund_or_supplement_amount','numeric(15,2)',false,'s','(COALESCE(total_collected, (0)::numeric) - COALESCE(total_actual_spent, (0)::numeric))'),
            ('registration_expenses','assigned_staff_id','uuid',false,'',''),
            ('registration_expenses','license_plate_issued','character varying(20)',false,'',''),
            ('registration_expenses','status','character varying(20)',true,'','''PREPARING''::character varying'),
            ('registration_expenses','notes','text',false,'',''),
            ('registration_expenses','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('registration_expenses','updated_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('bank_loan_dossiers','dossier_id','uuid',true,'','gen_random_uuid()'),
            ('bank_loan_dossiers','contract_id','uuid',true,'',''),
            ('bank_loan_dossiers','bank_name','character varying(160)',true,'',''),
            ('bank_loan_dossiers','application_reference','character varying(120)',false,'',''),
            ('bank_loan_dossiers','loan_amount_requested','numeric(15,2)',true,'',''),
            ('bank_loan_dossiers','loan_amount_approved','numeric(15,2)',false,'',''),
            ('bank_loan_dossiers','interest_rate_annual','numeric(5,2)',false,'',''),
            ('bank_loan_dossiers','loan_term_months','integer',false,'',''),
            ('bank_loan_dossiers','status','character varying(20)',true,'','''PREPARING''::character varying'),
            ('bank_loan_dossiers','guarantee_letter_url','text',false,'',''),
            ('bank_loan_dossiers','disbursed_at','timestamp with time zone',false,'',''),
            ('bank_loan_dossiers','updated_by','uuid',true,'',''),
            ('bank_loan_dossiers','notes','text',false,'',''),
            ('bank_loan_dossiers','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('bank_loan_dossiers','updated_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),

            ('vehicle_handovers','handover_id','uuid',true,'','gen_random_uuid()'),
            ('vehicle_handovers','contract_id','uuid',true,'',''),
            ('vehicle_handovers','vin','character varying(17)',true,'',''),
            ('vehicle_handovers','sales_staff_id','uuid',true,'',''),
            ('vehicle_handovers','handover_date','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('vehicle_handovers','odometer_reading','integer',true,'','0'),
            ('vehicle_handovers','checklist_result','jsonb',true,'','''{}''::jsonb'),
            ('vehicle_handovers','customer_signature_url','text',true,'',''),
            ('vehicle_handovers','status','character varying(16)',true,'','''DRAFT''::character varying'),
            ('vehicle_handovers','created_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP'),
            ('vehicle_handovers','updated_at','timestamp with time zone',true,'','CURRENT_TIMESTAMP')
    ),
    actual_cols AS (
        SELECT c.relname AS tbl,
               a.attname AS col,
               format_type(a.atttypid, a.atttypmod) AS typ,
               a.attnotnull AS not_null,
               a.attgenerated::text AS gen_expr,
               COALESCE(pg_get_expr(d.adbin, d.adrelid), '') AS def_expr
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid
        LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND a.attnum > 0
          AND NOT a.attisdropped
    )
    SELECT string_agg(
               format('%s.%s(got type=%s,nn=%s,gen=%s,def=%s)', e.tbl, e.col, a.typ, a.not_null, a.gen_expr, a.def_expr),
               '; ' ORDER BY e.tbl, e.col
           )
    INTO v_tmp
    FROM expected_cols e
    LEFT JOIN actual_cols a ON a.tbl = e.tbl AND a.col = e.col
    WHERE a.col IS NULL
       OR a.typ <> e.typ
       OR a.not_null <> e.not_null
       OR COALESCE(a.gen_expr, '') <> e.gen_expr
       OR replace(replace(a.def_expr, '0.00', '0'), '::numeric', '') <> replace(replace(e.exp_default, '0.00', '0'), '::numeric', '');
    IF v_tmp IS NOT NULL THEN
        v_issues := v_issues || 'COLS[' || v_tmp || '] ';
    END IF;

    -- 2. Primary keys (13), FKs, UNIQUEs, and key CHECK constraints (all convalidated=true)
    WITH exp_pks(tbl) AS (
        VALUES ('customers'),('leads'),('lead_assignments'),('lead_activities'),('test_drive_appointments'),
               ('promotions'),('sales_quotations'),('vin_reservations'),('sales_contracts'),
               ('sales_contract_items'),('registration_expenses'),('bank_loan_dossiers'),('vehicle_handovers')
    )
    SELECT string_agg(e.tbl, ', ' ORDER BY e.tbl) INTO v_tmp
    FROM exp_pks e
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_constraint con
        JOIN pg_class c ON c.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = e.tbl AND con.contype = 'p' AND con.convalidated
    );
    IF v_tmp IS NOT NULL THEN v_issues := v_issues || 'PKS[' || v_tmp || '] '; END IF;

    WITH exp_fks(tbl, src_cols, ref_tbl, ref_cols, del_type) AS (
        VALUES
            ('leads', ARRAY['customer_id'], 'customers', ARRAY['customer_id'], 'n'),
            ('lead_assignments', ARRAY['lead_id'], 'leads', ARRAY['lead_id'], 'c'),
            ('lead_activities', ARRAY['lead_id'], 'leads', ARRAY['lead_id'], 'c'),
            ('test_drive_appointments', ARRAY['lead_id'], 'leads', ARRAY['lead_id'], 'r'),
            ('test_drive_appointments', ARRAY['customer_id'], 'customers', ARRAY['customer_id'], 'r'),
            ('sales_quotations', ARRAY['lead_id'], 'leads', ARRAY['lead_id'], 'r'),
            ('sales_quotations', ARRAY['promotion_id'], 'promotions', ARRAY['promotion_id'], 'n'),
            ('vin_reservations', ARRAY['lead_id'], 'leads', ARRAY['lead_id'], 'r'),
            ('vin_reservations', ARRAY['quotation_id'], 'sales_quotations', ARRAY['quotation_id'], 'n'),
            ('sales_contracts', ARRAY['lead_id'], 'leads', ARRAY['lead_id'], 'r'),
            ('sales_contracts', ARRAY['quotation_id'], 'sales_quotations', ARRAY['quotation_id'], 'r'),
            ('sales_contracts', ARRAY['reservation_id'], 'vin_reservations', ARRAY['reservation_id'], 'r'),
            ('sales_contracts', ARRAY['customer_id'], 'customers', ARRAY['customer_id'], 'r'),
            ('sales_contract_items', ARRAY['contract_id'], 'sales_contracts', ARRAY['contract_id'], 'c'),
            ('sales_contract_items', ARRAY['promotion_id'], 'promotions', ARRAY['promotion_id'], 'n'),
            ('registration_expenses', ARRAY['contract_id'], 'sales_contracts', ARRAY['contract_id'], 'r'),
            ('bank_loan_dossiers', ARRAY['contract_id'], 'sales_contracts', ARRAY['contract_id'], 'r'),
            ('vehicle_handovers', ARRAY['contract_id'], 'sales_contracts', ARRAY['contract_id'], 'r')
    )
    SELECT string_agg(e.tbl || '(' || array_to_string(e.src_cols, ',') || ')->' || e.ref_tbl, ', ' ORDER BY e.tbl) INTO v_tmp
    FROM exp_fks e
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_constraint con
        JOIN pg_class c ON c.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_class rc ON rc.oid = con.confrelid
        JOIN pg_namespace rn ON rn.oid = rc.relnamespace
        WHERE n.nspname = 'public' AND c.relname = e.tbl
          AND rn.nspname = 'public' AND rc.relname = e.ref_tbl
          AND con.contype = 'f' AND con.confdeltype = e.del_type AND con.confupdtype = 'a' AND con.convalidated
          AND (SELECT array_agg(a.attname::text ORDER BY k.ord)
               FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum) = e.src_cols
          AND (SELECT array_agg(a.attname::text ORDER BY k.ord)
               FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = k.attnum) = e.ref_cols
    );
    IF v_tmp IS NOT NULL THEN v_issues := v_issues || 'FKS[' || v_tmp || '] '; END IF;

    WITH exp_uniqs(tbl, col) AS (
        VALUES ('customers','user_id'),('customers','identity_number'),('customers','phone'),
               ('leads','lead_code'),('promotions','promotion_code'),
               ('sales_contracts','contract_number'),('sales_contracts','vin'),
               ('registration_expenses','case_code'),('vehicle_handovers','contract_id')
    )
    SELECT string_agg(e.tbl || '.' || e.col, ', ' ORDER BY e.tbl, e.col) INTO v_tmp
    FROM exp_uniqs e
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_constraint con
        JOIN pg_class c ON c.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = con.conkey[1]
        WHERE n.nspname = 'public' AND c.relname = e.tbl AND a.attname = e.col
          AND con.contype = 'u' AND array_length(con.conkey,1) = 1 AND con.convalidated
    );
    IF v_tmp IS NOT NULL THEN v_issues := v_issues || 'UNIQS[' || v_tmp || '] '; END IF;

    -- Exact canonical pg_get_constraintdef(con.oid, true) verification (no LIKE keyword checks)
    WITH exp_chks(tbl, cname, exact_def) AS (
        VALUES
            ('leads','leads_source_check',
             'CHECK (source::text = ANY (ARRAY[''WEB_PORTAL''::character varying, ''SHOWROOM_DIRECT''::character varying, ''HOTLINE''::character varying, ''FACEBOOK''::character varying, ''EVENT''::character varying, ''SHOWROOM''::character varying, ''WEBSITE''::character varying, ''PHONE''::character varying, ''REFERRAL''::character varying, ''OTHER''::character varying]::text[]))'),
            ('test_drive_appointments','test_drive_appointments_vehicle_inventory_id_check',
             'CHECK (vehicle_inventory_id::text ~ ''^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$''::text)'),
            ('vin_reservations','vin_reservations_vin_check',
             'CHECK (vin::text ~ ''^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$''::text)'),
            ('vin_reservations','chk_locked_requires_deposit',
             'CHECK (status::text <> ''LOCKED''::text OR deposit_id IS NOT NULL)'),
            ('sales_contracts','sales_contracts_vin_check',
             'CHECK (vin::text ~ ''^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$''::text)'),
            ('sales_contracts','chk_contract_fully_paid_amount',
             'CHECK (contract_status::text <> ''FULLY_PAID''::text OR paid_amount >= total_price)'),
            ('sales_quotations','chk_no_self_approval_quotation',
             'CHECK (approved_by_manager_id IS NULL OR approved_by_manager_id <> sales_staff_id)'),
            ('sales_quotations','chk_sales_quotations_promo_snapshot_consistency',
             $chk$CHECK (COALESCE(promotion_snapshot IS NULL AND promotion_id IS NULL AND promotion_code_snapshot IS NULL AND promotion_applied_at IS NULL AND promotion_discount_amount = 0.00 OR promotion_snapshot IS NOT NULL AND jsonb_typeof(promotion_snapshot) = 'object'::text AND promotion_code_snapshot IS NOT NULL AND length(btrim(promotion_code_snapshot::text)) >= 1 AND length(btrim(promotion_code_snapshot::text)) <= 50 AND promotion_applied_at IS NOT NULL AND promotion_discount_amount = discount_amount AND promotion_discount_amount <= base_price AND jsonb_typeof(promotion_snapshot -> 'schemaVersion'::text) = 'number'::text AND (promotion_snapshot ->> 'schemaVersion'::text) = '1'::text AND jsonb_typeof(promotion_snapshot -> 'promotionId'::text) = 'string'::text AND (promotion_snapshot ->> 'promotionId'::text) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'::text AND (promotion_id IS NULL OR promotion_id = ((promotion_snapshot ->> 'promotionId'::text)::uuid)) AND jsonb_typeof(promotion_snapshot -> 'promotionCode'::text) = 'string'::text AND (promotion_snapshot ->> 'promotionCode'::text) = promotion_code_snapshot::text AND jsonb_typeof(promotion_snapshot -> 'promotionName'::text) = 'string'::text AND length(btrim(promotion_snapshot ->> 'promotionName'::text)) >= 1 AND length(btrim(promotion_snapshot ->> 'promotionName'::text)) <= 160 AND jsonb_typeof(promotion_snapshot -> 'discountType'::text) = 'string'::text AND ((promotion_snapshot ->> 'discountType'::text) = ANY (ARRAY['AMOUNT'::text, 'PERCENT'::text])) AND jsonb_typeof(promotion_snapshot -> 'discountValue'::text) = 'number'::text AND jsonb_typeof(promotion_snapshot -> 'termsApplied'::text) = 'object'::text AND jsonb_typeof(promotion_snapshot -> 'variantId'::text) = 'number'::text AND (promotion_snapshot ->> 'variantId'::text) ~ '^[1-9][0-9]*$'::text AND ((promotion_snapshot ->> 'variantId'::text)::integer) = variant_id AND jsonb_typeof(promotion_snapshot -> 'modelCode'::text) = 'string'::text AND length(btrim(promotion_snapshot ->> 'modelCode'::text)) > 0 AND jsonb_typeof(promotion_snapshot -> 'basePrice'::text) = 'number'::text AND ((promotion_snapshot ->> 'basePrice'::text))::numeric(15,2) = base_price AND ((promotion_snapshot ->> 'basePrice'::text)::numeric) = base_price AND jsonb_typeof(promotion_snapshot -> 'discountAmount'::text) = 'number'::text AND ((promotion_snapshot ->> 'discountAmount'::text))::numeric(15,2) = promotion_discount_amount AND ((promotion_snapshot ->> 'discountAmount'::text)::numeric) = promotion_discount_amount AND jsonb_typeof(promotion_snapshot -> 'appliedAt'::text) = 'string'::text AND length(btrim(promotion_snapshot ->> 'appliedAt'::text)) > 0, false))$chk$),
            ('sales_contract_items','sales_contract_items_item_type_check',
             'CHECK (item_type::text = ANY (ARRAY[''VEHICLE''::character varying, ''ACCESSORY''::character varying, ''INSURANCE''::character varying, ''PROMOTION''::character varying, ''OTHER''::character varying]::text[]))'),
            ('registration_expenses','registration_expenses_status_check',
             'CHECK (status::text = ANY (ARRAY[''NOT_STARTED''::character varying, ''PREPARING''::character varying, ''SUBMITTED''::character varying, ''PROCESSING''::character varying, ''COMPLETED''::character varying, ''SETTLED''::character varying, ''CANCELLED''::character varying]::text[]))'),
            ('bank_loan_dossiers','bank_loan_dossiers_status_check',
             'CHECK (status::text = ANY (ARRAY[''NOT_STARTED''::character varying, ''PREPARING''::character varying, ''SUBMITTED''::character varying, ''UNDER_REVIEW''::character varying, ''APPROVED''::character varying, ''REJECTED''::character varying, ''DISBURSED''::character varying, ''CANCELLED''::character varying]::text[]))'),
            ('bank_loan_dossiers','bank_loan_dossiers_loan_amount_requested_check',
             'CHECK (loan_amount_requested > 0::numeric)'),
            ('vehicle_handovers','vehicle_handovers_vin_check',
             'CHECK (vin::text ~ ''^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$''::text)')
    )
    SELECT string_agg(e.tbl || '.' || e.cname, ', ' ORDER BY e.tbl, e.cname) INTO v_tmp
    FROM exp_chks e
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_constraint con
        JOIN pg_class c ON c.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = e.tbl
          AND con.contype = 'c' AND con.convalidated
          AND pg_get_constraintdef(con.oid, true) = e.exact_def
    );
    IF v_tmp IS NOT NULL THEN v_issues := v_issues || 'CHECKS[' || v_tmp || '] '; END IF;

    -- 3. Indexes (exact table, ordered columns, DESC flag, uniqueness, exact predicate, valid & ready)
    WITH exp_idx(iname, tbl, cols, desc_col2, is_uniq, exact_pred) AS (
        VALUES
            ('idx_customers_phone','customers',ARRAY['phone'],false,false,''),
            ('idx_customers_full_name','customers',ARRAY['full_name'],false,false,''),
            ('idx_customers_sales_staff_id','customers',ARRAY['sales_staff_id'],false,false,''),
            ('idx_leads_staff_status','leads',ARRAY['assigned_sales_staff_id','lead_status'],false,false,''),
            ('idx_leads_ai_class','leads',ARRAY['ai_classification','ai_score'],true,false,''),
            ('idx_leads_followup','leads',ARRAY['next_follow_up_date','lead_status'],false,false,''),
            ('idx_lead_assignments_lead_time','lead_assignments',ARRAY['lead_id','assigned_at'],true,false,''),
            ('idx_lead_activities_lead_time','lead_activities',ARRAY['lead_id','activity_at'],true,false,''),
            ('idx_test_drive_schedule','test_drive_appointments',ARRAY['vehicle_inventory_id','appointment_date','status'],false,false,''),
            ('idx_test_drive_lead','test_drive_appointments',ARRAY['lead_id'],false,false,''),
            ('idx_promotions_active','promotions',ARRAY['status','start_at','end_at'],false,false,''),
            ('idx_quotations_lead_status','sales_quotations',ARRAY['lead_id','approval_status'],false,false,''),
            ('idx_sales_quotations_promotion_id','sales_quotations',ARRAY['promotion_id'],false,false,'(promotion_id IS NOT NULL)'),
            ('uq_vin_reservations_active_vin','vin_reservations',ARRAY['vin'],false,true,'((status)::text = ANY ((ARRAY[''PENDING_DEPOSIT''::character varying, ''LOCKED''::character varying])::text[]))'),
            ('idx_vin_reservations_expiry','vin_reservations',ARRAY['status','expires_at'],false,false,''),
            ('idx_sales_contracts_customer','sales_contracts',ARRAY['customer_id'],false,false,''),
            ('idx_sales_contracts_staff_status','sales_contracts',ARRAY['sales_staff_id','contract_status'],false,false,''),
            ('idx_contract_items_contract','sales_contract_items',ARRAY['contract_id'],false,false,''),
            ('idx_registration_expenses_contract','registration_expenses',ARRAY['contract_id','status'],false,false,''),
            ('idx_bank_loan_contract_status','bank_loan_dossiers',ARRAY['contract_id','status'],false,false,''),
            ('idx_vehicle_handovers_vin','vehicle_handovers',ARRAY['vin'],false,false,'')
    )
    SELECT string_agg(e.iname, ', ' ORDER BY e.iname) INTO v_tmp
    FROM exp_idx e
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_index i
        JOIN pg_class ic ON ic.oid = i.indexrelid
        JOIN pg_class tc ON tc.oid = i.indrelid
        JOIN pg_namespace n ON n.oid = ic.relnamespace
        JOIN pg_am am ON am.oid = ic.relam
        WHERE n.nspname = 'public' AND ic.relname = e.iname AND tc.relname = e.tbl
          AND am.amname = 'btree'
          AND i.indisvalid AND i.indisready AND i.indisunique = e.is_uniq
          AND i.indnkeyatts = array_length(e.cols, 1)
          AND (SELECT array_agg(a.attname::text ORDER BY k.ord)
               FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
               WHERE k.ord <= i.indnkeyatts) = e.cols
          AND (NOT e.desc_col2 OR ((i.indoption[1] & 1) = 1))
          AND COALESCE(pg_get_expr(i.indpred, i.indrelid), '') = e.exact_pred
    );
    IF v_tmp IS NOT NULL THEN v_issues := v_issues || 'INDEXES[' || v_tmp || '] '; END IF;

    -- 4. Triggers & Functions (timing, event, row-level, enabled='O', and function body)
    -- tgtype bitmask: ROW=1, BEFORE=2, INSERT=4, UPDATE=16 -> BEFORE UPDATE ROW=19; BEFORE INSERT|UPDATE ROW=23
    WITH exp_trgs(tbl, tname, fname, exp_tgtype) AS (
        VALUES
            ('customers','trg_customers_updated_at','fn_set_updated_at',19),
            ('leads','trg_leads_updated_at','fn_set_updated_at',19),
            ('sales_quotations','trg_sales_quotations_updated_at','fn_set_updated_at',19),
            ('vin_reservations','trg_vin_reservations_updated_at','fn_set_updated_at',19),
            ('sales_contracts','trg_sales_contracts_updated_at','fn_set_updated_at',19),
            ('registration_expenses','trg_registration_expenses_updated_at','fn_set_updated_at',19),
            ('bank_loan_dossiers','trg_bank_loan_dossiers_updated_at','fn_set_updated_at',19),
            ('vehicle_handovers','trg_vehicle_handovers_updated_at','fn_set_updated_at',19),
            ('vehicle_handovers','trg_enforce_handover_gate','fn_enforce_handover_gate',23)
    )
    SELECT string_agg(e.tbl || '.' || e.tname, ', ' ORDER BY e.tbl, e.tname) INTO v_tmp
    FROM exp_trgs e
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_proc p ON p.oid = t.tgfoid
        JOIN pg_namespace pn ON pn.oid = p.pronamespace
        WHERE n.nspname = 'public' AND c.relname = e.tbl
          AND t.tgname = e.tname AND NOT t.tgisinternal AND t.tgenabled = 'O'
          AND (t.tgtype & 31) = e.exp_tgtype
          AND pn.nspname = 'public' AND p.proname = e.fname
          AND p.prorettype = 'trigger'::regtype
          AND (
              (e.fname = 'fn_set_updated_at'
               AND p.prosrc ~* 'NEW\.updated_at\s*=\s*CURRENT_TIMESTAMP'
               AND p.prosrc ~* 'RETURN\s+NEW')
              OR
              (e.fname = 'fn_enforce_handover_gate'
               AND p.prosrc ~* 'FROM\s+(public\.)?sales_contracts'
               AND p.prosrc ~* 'NEW\.vin\s*<>\s*v_contract_vin'
               AND p.prosrc ~* 'v_contract_status\s*<>\s*''FULLY_PAID''\s+OR\s+v_paid_amount\s*<\s*v_total_price'
               AND p.prosrc ~* 'NEW\.status\s*=\s*''COMPLETED''\s+AND\s+v_pdi_passed\s+IS\s+DISTINCT\s+FROM\s+TRUE'
               AND p.prosrc ~* 'RAISE\s+EXCEPTION')
          )
    );
    IF v_tmp IS NOT NULL THEN v_issues := v_issues || 'TRIGGERS[' || v_tmp || '] '; END IF;

    RETURN NULLIF(btrim(v_issues), '');
END;
$verify$ LANGUAGE plpgsql;

DO $upgrade$
DECLARE
    v_v2_issues TEXT;
    v_v1_tables_present INT;
    v_v2_only_tables_present INT;
    v_v1_cols_present INT;
    v_v2_only_cols_present INT;
    v_cnt BIGINT;
    v_bad TEXT;

    v_global_tz TEXT := NULL;
    v_tz_customers_created TEXT := 'UTC';
    v_tz_leads_last TEXT := 'UTC';
    v_tz_leads_next TEXT := 'UTC';
    v_tz_leads_created TEXT := 'UTC';
    v_tz_leads_updated TEXT := 'UTC';
    v_tz_td_appt TEXT := 'UTC';
    v_tz_res_exp TEXT := 'UTC';
    v_tz_res_created TEXT := 'UTC';
    v_tz_sc_created TEXT := 'UTC';
    v_tz_vh_handover TEXT := 'UTC';

    v_has_input_opts BOOLEAN := (to_regclass('migration_input.upgrade_options') IS NOT NULL);
    v_has_input_col_tz BOOLEAN := (to_regclass('migration_input.timestamp_column_tz') IS NOT NULL);
    v_has_input_cust BOOLEAN := (to_regclass('migration_input.customer_owner_mapping') IS NOT NULL);
    v_has_input_conv BOOLEAN := (to_regclass('migration_input.lead_conversion_mapping') IS NOT NULL);
    v_has_input_contract BOOLEAN := (to_regclass('migration_input.contract_mapping') IS NOT NULL);
    v_has_input_item BOOLEAN := (to_regclass('migration_input.contract_item_type_mapping') IS NOT NULL);
    v_has_input_reg BOOLEAN := (to_regclass('migration_input.registration_expense_mapping') IS NOT NULL);
    v_has_input_loan BOOLEAN := (to_regclass('migration_input.bank_loan_mapping') IS NOT NULL);
    v_diff_cnt BIGINT;
BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'SALES-V1-TO-V2: wrong database %, expected mekong_sales', current_database();
    END IF;

    -- =========================================================================
    -- 1. Replay check using shared catalog verifier
    -- =========================================================================
    v_v2_issues := pg_temp.fn_verify_sales_v2_catalog();
    IF v_v2_issues IS NULL THEN
        RAISE NOTICE 'SALES-V1-TO-V2: Full v2 catalog verified (13 tables, columns/defaults/generated, constraints, indexes, triggers); skipping upgrade.';
        RETURN;
    END IF;

    -- =========================================================================
    -- 2. Verify pure v1 schema (reject mixed or partial schemas)
    -- =========================================================================
    SELECT COUNT(*) INTO v_v1_tables_present
    FROM unnest(ARRAY[
        'customers','leads','test_drive_appointments','sales_quotations','vin_reservations',
        'sales_contracts','sales_contract_items','registration_expenses','bank_loan_dossiers','vehicle_handovers'
    ]) AS t(tbl)
    WHERE to_regclass('public.' || t.tbl) IS NOT NULL;

    SELECT COUNT(*) INTO v_v2_only_tables_present
    FROM unnest(ARRAY['lead_assignments','lead_activities','promotions']) AS t(tbl)
    WHERE to_regclass('public.' || t.tbl) IS NOT NULL;

    SELECT COUNT(*) INTO v_v1_cols_present
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (
          (table_name = 'bank_loan_dossiers' AND column_name IN ('loan_id','loan_amount','approval_status','disbursement_reference'))
          OR (table_name = 'registration_expenses' AND column_name IN ('registration_id','registration_tax_fee','plate_fee','inspection_fee','road_maintenance_fee','civil_insurance_fee','service_charge'))
          OR (table_name = 'sales_contract_items' AND column_name IN ('item_code','total_amount'))
          OR (table_name = 'sales_contracts' AND column_name IN ('vehicle_price','accessory_total','service_fee_total','on_behalf_total','payment_method'))
      );

    SELECT COUNT(*) INTO v_v2_only_cols_present
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (
          (table_name = 'customers' AND column_name IN ('sales_staff_id','preferred_contact_method','consent_marketing','updated_at'))
          OR (table_name = 'leads' AND column_name IN ('lead_code','contact_full_name','contact_phone','contact_email','contact_address','customer_converted_at','customer_converted_by'))
          OR (table_name = 'test_drive_appointments' AND column_name IN ('end_at','created_at'))
          OR (table_name = 'sales_quotations' AND column_name IN ('promotion_id','promotion_snapshot','accessories_amount','updated_at'))
          OR (table_name = 'vin_reservations' AND column_name IN ('quotation_id','release_reason','updated_at'))
          OR (table_name = 'sales_contracts' AND column_name IN ('lead_id','quotation_id','reservation_id','payment_method_expected','pdi_passed_snapshot','signed_at','updated_at'))
          OR (table_name = 'sales_contract_items' AND column_name IN ('promotion_id','discount_amount','line_total'))
          OR (table_name = 'registration_expenses' AND column_name IN ('expense_id','case_code','total_collected','refund_or_supplement_amount','updated_at'))
          OR (table_name = 'bank_loan_dossiers' AND column_name IN ('dossier_id','loan_amount_requested','status','updated_by','updated_at'))
          OR (table_name = 'vehicle_handovers' AND column_name IN ('created_at','updated_at'))
      );

    IF v_v1_tables_present <> 10 OR v_v2_only_tables_present <> 0
       OR v_v1_cols_present <> 18 OR v_v2_only_cols_present <> 0 THEN
        RAISE EXCEPTION 'SALES-V1-TO-V2: Mixed or incompatible schema rejected before DDL (v1_tables=%/10, v2_only_tables=%/0, v1_cols=%/18, v2_only_cols=%/0; catalog_issues=%)',
            v_v1_tables_present, v_v2_only_tables_present, v_v1_cols_present, v_v2_only_cols_present, v_v2_issues;
    END IF;

    -- =========================================================================
    -- 3. Deterministic locking of all source & mapping tables BEFORE checks/archive
    -- =========================================================================
    LOCK TABLE public.bank_loan_dossiers IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE public.customers IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE public.leads IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE public.registration_expenses IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE public.sales_contract_items IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE public.sales_contracts IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE public.sales_quotations IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE public.test_drive_appointments IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE public.vehicle_handovers IN ACCESS EXCLUSIVE MODE;
    LOCK TABLE public.vin_reservations IN ACCESS EXCLUSIVE MODE;

    IF v_has_input_loan THEN LOCK TABLE migration_input.bank_loan_mapping IN SHARE MODE; END IF;
    IF v_has_input_item THEN LOCK TABLE migration_input.contract_item_type_mapping IN SHARE MODE; END IF;
    IF v_has_input_contract THEN LOCK TABLE migration_input.contract_mapping IN SHARE MODE; END IF;
    IF v_has_input_cust THEN LOCK TABLE migration_input.customer_owner_mapping IN SHARE MODE; END IF;
    IF v_has_input_conv THEN LOCK TABLE migration_input.lead_conversion_mapping IN SHARE MODE; END IF;
    IF v_has_input_reg THEN LOCK TABLE migration_input.registration_expense_mapping IN SHARE MODE; END IF;
    IF v_has_input_col_tz THEN LOCK TABLE migration_input.timestamp_column_tz IN SHARE MODE; END IF;
    IF v_has_input_opts THEN LOCK TABLE migration_input.upgrade_options IN SHARE MODE; END IF;

    -- =========================================================================
    -- 4. Explicit timezone validation (no silent UTC fallback when timestamps exist)
    -- =========================================================================
    IF v_has_input_opts THEN
        SELECT NULLIF(btrim(o.v1_timestamp_tz), '') INTO v_global_tz
        FROM migration_input.upgrade_options o WHERE o.singleton_id = 1;
        IF v_global_tz IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = v_global_tz) THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: Invalid v1_timestamp_tz [%] in migration_input.upgrade_options', v_global_tz;
        END IF;
    END IF;

    IF v_has_input_col_tz THEN
        EXECUTE $sql$
            SELECT string_agg(t.table_name || '.' || t.column_name || '=' || t.source_tz, ', ' ORDER BY t.table_name, t.column_name)
            FROM migration_input.timestamp_column_tz t
            WHERE NOT EXISTS (SELECT 1 FROM pg_timezone_names p WHERE p.name = t.source_tz)
        $sql$ INTO v_bad;
        IF v_bad IS NOT NULL THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: Invalid source_tz in migration_input.timestamp_column_tz: %', v_bad;
        END IF;
    END IF;

    -- Resolve per-column timezone; abort if non-null legacy timestamps exist without explicit TZ
    DECLARE
        v_col_tz TEXT;
        v_has_rows BOOLEAN;
        rec_ts RECORD;
    BEGIN
        FOR rec_ts IN
            SELECT * FROM (VALUES
                ('customers','created_at'),
                ('leads','last_contact_date'),
                ('leads','next_follow_up_date'),
                ('leads','created_at'),
                ('leads','updated_at'),
                ('test_drive_appointments','appointment_date'),
                ('vin_reservations','expires_at'),
                ('vin_reservations','created_at'),
                ('sales_contracts','created_at'),
                ('vehicle_handovers','handover_date')
            ) AS x(tbl, col)
        LOOP
            v_col_tz := NULL;
            IF v_has_input_col_tz THEN
                EXECUTE 'SELECT source_tz FROM migration_input.timestamp_column_tz WHERE table_name = $1 AND column_name = $2'
                    INTO v_col_tz USING rec_ts.tbl, rec_ts.col;
            END IF;
            v_col_tz := COALESCE(v_col_tz, v_global_tz);

            EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE %I IS NOT NULL)', rec_ts.tbl, rec_ts.col) INTO v_has_rows;
            IF v_has_rows AND v_col_tz IS NULL THEN
                RAISE EXCEPTION 'SALES-V1-TO-V2: Legacy timestamps exist in public.%.% but no explicit timezone was provided in migration_input.timestamp_column_tz or migration_input.upgrade_options',
                    rec_ts.tbl, rec_ts.col;
            END IF;
            v_col_tz := COALESCE(v_col_tz, 'UTC');

            IF rec_ts.tbl = 'customers' AND rec_ts.col = 'created_at' THEN v_tz_customers_created := v_col_tz;
            ELSIF rec_ts.tbl = 'leads' AND rec_ts.col = 'last_contact_date' THEN v_tz_leads_last := v_col_tz;
            ELSIF rec_ts.tbl = 'leads' AND rec_ts.col = 'next_follow_up_date' THEN v_tz_leads_next := v_col_tz;
            ELSIF rec_ts.tbl = 'leads' AND rec_ts.col = 'created_at' THEN v_tz_leads_created := v_col_tz;
            ELSIF rec_ts.tbl = 'leads' AND rec_ts.col = 'updated_at' THEN v_tz_leads_updated := v_col_tz;
            ELSIF rec_ts.tbl = 'test_drive_appointments' AND rec_ts.col = 'appointment_date' THEN v_tz_td_appt := v_col_tz;
            ELSIF rec_ts.tbl = 'vin_reservations' AND rec_ts.col = 'expires_at' THEN v_tz_res_exp := v_col_tz;
            ELSIF rec_ts.tbl = 'vin_reservations' AND rec_ts.col = 'created_at' THEN v_tz_res_created := v_col_tz;
            ELSIF rec_ts.tbl = 'sales_contracts' AND rec_ts.col = 'created_at' THEN v_tz_sc_created := v_col_tz;
            ELSIF rec_ts.tbl = 'vehicle_handovers' AND rec_ts.col = 'handover_date' THEN v_tz_vh_handover := v_col_tz;
            END IF;
        END LOOP;
    END;

    -- =========================================================================
    -- 5. Pre-flight data & consistency validation (BEFORE archive/DDL)
    -- =========================================================================
    SELECT string_agg(l.lead_id::text, ', ' ORDER BY l.lead_id) INTO v_bad
    FROM public.leads l
    WHERE l.source NOT IN ('WEB_PORTAL','SHOWROOM_DIRECT','HOTLINE','FACEBOOK','EVENT','SHOWROOM','WEBSITE','PHONE','REFERRAL','OTHER');
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'SALES-V1-TO-V2: Invalid leads.source for lead_id(s): %', v_bad;
    END IF;

    SELECT string_agg(l.lead_id::text, ', ' ORDER BY l.lead_id) INTO v_bad
    FROM public.leads l
    WHERE l.customer_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.customers c WHERE c.customer_id = l.customer_id);
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'SALES-V1-TO-V2: Orphan leads.customer_id on lead_id(s): %', v_bad;
    END IF;

    SELECT string_agg(t.appointment_id::text, ', ' ORDER BY t.appointment_id) INTO v_bad
    FROM public.test_drive_appointments t
    WHERE NOT EXISTS (SELECT 1 FROM public.leads l WHERE l.lead_id = t.lead_id)
       OR (t.customer_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.customers c WHERE c.customer_id = t.customer_id))
       OR t.vehicle_inventory_id !~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$';
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'SALES-V1-TO-V2: Invalid test_drive_appointments FK or VIN on appointment_id(s): %', v_bad;
    END IF;

    SELECT string_agg(q.quotation_id::text, ', ' ORDER BY q.quotation_id) INTO v_bad
    FROM public.sales_quotations q
    WHERE NOT EXISTS (SELECT 1 FROM public.leads l WHERE l.lead_id = q.lead_id)
       OR q.base_price < 0 OR q.discount_amount < 0 OR q.registration_fee_estimated < 0
       OR q.insurance_estimated < 0 OR q.total_amount < 0;
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'SALES-V1-TO-V2: Invalid sales_quotations FK or negative amount on quotation_id(s): %', v_bad;
    END IF;

    SELECT string_agg(r.reservation_id::text, ', ' ORDER BY r.reservation_id) INTO v_bad
    FROM public.vin_reservations r
    WHERE NOT EXISTS (SELECT 1 FROM public.leads l WHERE l.lead_id = r.lead_id)
       OR r.vin !~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'
       OR (r.status = 'LOCKED' AND r.deposit_id IS NULL);
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'SALES-V1-TO-V2: Invalid vin_reservations FK/VIN/LOCKED deposit_id on reservation_id(s): %', v_bad;
    END IF;

    SELECT string_agg(r.vin, ', ' ORDER BY r.vin) INTO v_bad
    FROM (
        SELECT vin FROM public.vin_reservations
        WHERE status IN ('PENDING_DEPOSIT', 'LOCKED')
        GROUP BY vin HAVING COUNT(*) > 1
    ) r;
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'SALES-V1-TO-V2: Duplicate active vin_reservations for VIN(s): %', v_bad;
    END IF;

    -- Validate sales_contracts + full Customer-Lead-Quotation-Reservation-VIN consistency
    SELECT COUNT(*) INTO v_cnt FROM public.sales_contracts;
    IF v_cnt > 0 THEN
        IF NOT v_has_input_contract THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: sales_contracts has % row(s) but migration_input.contract_mapping does not exist', v_cnt;
        END IF;

        EXECUTE $sql$
            SELECT string_agg(sc.contract_id::text, ', ' ORDER BY sc.contract_id)
            FROM public.sales_contracts sc
            LEFT JOIN migration_input.contract_mapping cm ON cm.contract_id = sc.contract_id
            LEFT JOIN public.leads l ON l.lead_id = cm.lead_id
            LEFT JOIN public.sales_quotations q ON q.quotation_id = cm.quotation_id
            LEFT JOIN public.vin_reservations r ON r.reservation_id = cm.reservation_id
            WHERE cm.contract_id IS NULL
               OR NOT EXISTS (SELECT 1 FROM public.customers c WHERE c.customer_id = sc.customer_id)
               OR sc.vin !~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'
               OR sc.total_price < 0 OR sc.paid_amount < 0
               OR (sc.contract_status = 'FULLY_PAID' AND sc.paid_amount < sc.total_price)
               OR l.lead_id IS NULL
               OR (l.customer_id IS NOT NULL AND l.customer_id <> sc.customer_id)
               OR (cm.quotation_id IS NOT NULL AND (q.quotation_id IS NULL OR q.lead_id <> cm.lead_id))
               OR (cm.reservation_id IS NOT NULL AND (r.reservation_id IS NULL OR r.lead_id <> cm.lead_id OR r.vin <> sc.vin))
               OR cm.payment_method_expected NOT IN ('CASH','BANK_TRANSFER','FINANCING','OTHER')
               OR (sc.payment_method = 'CASH' AND cm.payment_method_expected <> 'CASH')
        $sql$ INTO v_bad;
        IF v_bad IS NOT NULL THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: Missing or inconsistent contract_mapping (Customer/Lead/Quotation/Reservation/VIN) for contract_id(s): %', v_bad;
        END IF;
    END IF;

    -- Validate sales_contract_items
    SELECT COUNT(*) INTO v_cnt
    FROM public.sales_contract_items
    WHERE item_type NOT IN ('VEHICLE','ACCESSORY','INSURANCE','PROMOTION','OTHER');
    IF v_cnt > 0 THEN
        IF NOT v_has_input_item THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: sales_contract_items has % row(s) with non-v2 item_type but migration_input.contract_item_type_mapping does not exist', v_cnt;
        END IF;

        EXECUTE $sql$
            SELECT string_agg(sci.item_id::text, ', ' ORDER BY sci.item_id)
            FROM public.sales_contract_items sci
            LEFT JOIN migration_input.contract_item_type_mapping im ON im.item_id = sci.item_id
            WHERE sci.item_type NOT IN ('VEHICLE','ACCESSORY','INSURANCE','PROMOTION','OTHER')
              AND (im.item_id IS NULL OR im.item_type_v2 NOT IN ('VEHICLE','ACCESSORY','INSURANCE','PROMOTION','OTHER'))
        $sql$ INTO v_bad;
        IF v_bad IS NOT NULL THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: Missing or invalid contract_item_type_mapping for item_id(s): %', v_bad;
        END IF;
    END IF;

    -- Validate registration_expenses
    SELECT COUNT(*) INTO v_cnt FROM public.registration_expenses;
    IF v_cnt > 0 THEN
        IF NOT v_has_input_reg THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: registration_expenses has % row(s) but migration_input.registration_expense_mapping does not exist', v_cnt;
        END IF;

        EXECUTE $sql$
            SELECT string_agg(re.registration_id::text, ', ' ORDER BY re.registration_id)
            FROM public.registration_expenses re
            LEFT JOIN migration_input.registration_expense_mapping rm ON rm.expense_id = re.registration_id
            WHERE rm.expense_id IS NULL
               OR btrim(rm.case_code) = ''
               OR length(rm.case_code) > 50
               OR rm.total_collected < 0
               OR (rm.total_actual_spent IS NOT NULL AND rm.total_actual_spent < 0)
               OR rm.status_v2 NOT IN ('NOT_STARTED','PREPARING','SUBMITTED','PROCESSING','COMPLETED','SETTLED','CANCELLED')
               OR (re.status IN ('SUBMITTED','SETTLED') AND rm.status_v2 <> re.status)
        $sql$ INTO v_bad;
        IF v_bad IS NOT NULL THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: Missing or invalid registration_expense_mapping for registration_id(s): %', v_bad;
        END IF;
    END IF;

    -- Validate bank_loan_dossiers
    SELECT COUNT(*) INTO v_cnt FROM public.bank_loan_dossiers;
    IF v_cnt > 0 THEN
        IF NOT v_has_input_loan THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: bank_loan_dossiers has % row(s) but migration_input.bank_loan_mapping does not exist', v_cnt;
        END IF;

        EXECUTE $sql$
            SELECT string_agg(bld.loan_id::text, ', ' ORDER BY bld.loan_id)
            FROM public.bank_loan_dossiers bld
            LEFT JOIN migration_input.bank_loan_mapping bm ON bm.dossier_id = bld.loan_id
            WHERE bld.loan_amount <= 0
               OR bm.dossier_id IS NULL
               OR bm.updated_by IS NULL
               OR bm.status_v2 NOT IN ('NOT_STARTED','PREPARING','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','DISBURSED','CANCELLED')
               OR (bld.approval_status IN ('SUBMITTED','REJECTED','DISBURSED') AND bm.status_v2 <> bld.approval_status)
               OR (bm.loan_amount_approved IS NOT NULL AND bm.loan_amount_approved < 0)
               OR (bm.loan_term_months IS NOT NULL AND bm.loan_term_months <= 0)
        $sql$ INTO v_bad;
        IF v_bad IS NOT NULL THEN
            RAISE EXCEPTION 'SALES-V1-TO-V2: Missing or invalid bank_loan_mapping / loan_amount <= 0 for loan_id(s): %', v_bad;
        END IF;
    END IF;

    -- Validate vehicle_handovers
    SELECT COUNT(*) INTO v_cnt FROM public.vehicle_handovers;
    IF v_cnt > 0 THEN
        FOR v_bad IN
            SELECT vh.handover_id::text
            FROM public.vehicle_handovers vh
            LEFT JOIN public.sales_contracts sc ON sc.contract_id = vh.contract_id
            WHERE sc.contract_id IS NULL
               OR vh.vin !~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'
               OR vh.vin <> sc.vin
        LOOP
            RAISE EXCEPTION 'SALES-V1-TO-V2: Invalid vehicle_handovers FK/VIN on handover_id %', v_bad;
        END LOOP;

        DECLARE
            rec_vh RECORD;
            v_parsed JSONB;
        BEGIN
            FOR rec_vh IN SELECT handover_id, checklist_result FROM public.vehicle_handovers LOOP
                BEGIN
                    v_parsed := rec_vh.checklist_result::jsonb;
                EXCEPTION WHEN OTHERS THEN
                    RAISE EXCEPTION 'SALES-V1-TO-V2: Invalid JSON in vehicle_handovers.checklist_result for handover_id %', rec_vh.handover_id;
                END;
            END LOOP;
        END;

        IF v_has_input_contract THEN
            EXECUTE $sql$
                SELECT string_agg(vh.handover_id::text, ', ' ORDER BY vh.handover_id)
                FROM public.vehicle_handovers vh
                JOIN public.sales_contracts sc ON sc.contract_id = vh.contract_id
                JOIN migration_input.contract_mapping cm ON cm.contract_id = sc.contract_id
                WHERE vh.status = 'COMPLETED'
                  AND (sc.contract_status <> 'FULLY_PAID' OR sc.paid_amount < sc.total_price OR cm.pdi_passed_snapshot IS DISTINCT FROM TRUE)
            $sql$ INTO v_bad;
            IF v_bad IS NOT NULL THEN
                RAISE EXCEPTION 'SALES-V1-TO-V2: COMPLETED handover fails v2 handover gate (requires FULLY_PAID + pdi_passed_snapshot=TRUE) on handover_id(s): %', v_bad;
            END IF;
        END IF;
    END IF;

    -- =========================================================================
    -- 6. Archive legacy v1 columns (verify existing archive exactness or insert & verify)
    -- =========================================================================
    CREATE SCHEMA IF NOT EXISTS legacy_v1_archive;

    IF to_regclass('legacy_v1_archive.sales_contracts_v1') IS NULL THEN
        CREATE TABLE legacy_v1_archive.sales_contracts_v1 (
            contract_id UUID PRIMARY KEY,
            vehicle_price NUMERIC(15,2) NOT NULL,
            accessory_total NUMERIC(15,2) NOT NULL,
            service_fee_total NUMERIC(15,2) NOT NULL,
            on_behalf_total NUMERIC(15,2) NOT NULL,
            payment_method_v1 VARCHAR(20) NOT NULL,
            archived_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO legacy_v1_archive.sales_contracts_v1 (contract_id, vehicle_price, accessory_total, service_fee_total, on_behalf_total, payment_method_v1)
        SELECT contract_id, vehicle_price, accessory_total, service_fee_total, on_behalf_total, payment_method
        FROM public.sales_contracts;
    END IF;

    IF to_regclass('legacy_v1_archive.sales_contract_items_v1') IS NULL THEN
        CREATE TABLE legacy_v1_archive.sales_contract_items_v1 (
            item_id UUID PRIMARY KEY,
            contract_id UUID NOT NULL,
            item_code VARCHAR(64) NOT NULL,
            item_type_v1 VARCHAR(20) NOT NULL,
            total_amount_v1 NUMERIC(15,2) NOT NULL,
            archived_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO legacy_v1_archive.sales_contract_items_v1 (item_id, contract_id, item_code, item_type_v1, total_amount_v1)
        SELECT item_id, contract_id, item_code, item_type, total_amount
        FROM public.sales_contract_items;
    END IF;

    IF to_regclass('legacy_v1_archive.registration_expenses_v1') IS NULL THEN
        CREATE TABLE legacy_v1_archive.registration_expenses_v1 (
            expense_id UUID PRIMARY KEY,
            contract_id UUID NOT NULL,
            registration_tax_fee NUMERIC(15,2) NOT NULL,
            plate_fee NUMERIC(15,2) NOT NULL,
            inspection_fee NUMERIC(15,2) NOT NULL,
            road_maintenance_fee NUMERIC(15,2) NOT NULL,
            civil_insurance_fee NUMERIC(15,2) NOT NULL,
            service_charge NUMERIC(15,2) NOT NULL,
            status_v1 VARCHAR(20) NOT NULL,
            archived_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO legacy_v1_archive.registration_expenses_v1 (
            expense_id, contract_id, registration_tax_fee, plate_fee, inspection_fee,
            road_maintenance_fee, civil_insurance_fee, service_charge, status_v1
        )
        SELECT registration_id, contract_id, registration_tax_fee, plate_fee, inspection_fee,
               road_maintenance_fee, civil_insurance_fee, service_charge, status
        FROM public.registration_expenses;
    END IF;

    IF to_regclass('legacy_v1_archive.bank_loan_dossiers_v1') IS NULL THEN
        CREATE TABLE legacy_v1_archive.bank_loan_dossiers_v1 (
            dossier_id UUID PRIMARY KEY,
            contract_id UUID NOT NULL,
            loan_amount_v1 NUMERIC(15,2) NOT NULL,
            approval_status_v1 VARCHAR(20) NOT NULL,
            disbursement_reference VARCHAR(64) NULL,
            archived_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO legacy_v1_archive.bank_loan_dossiers_v1 (dossier_id, contract_id, loan_amount_v1, approval_status_v1, disbursement_reference)
        SELECT loan_id, contract_id, loan_amount, approval_status, disbursement_reference
        FROM public.bank_loan_dossiers;
    END IF;

    -- Symmetric exactness check BEFORE dropping any legacy columns
    SELECT COUNT(*) INTO v_diff_cnt FROM (
        (SELECT contract_id, vehicle_price, accessory_total, service_fee_total, on_behalf_total, payment_method FROM public.sales_contracts
         EXCEPT
         SELECT contract_id, vehicle_price, accessory_total, service_fee_total, on_behalf_total, payment_method_v1 FROM legacy_v1_archive.sales_contracts_v1)
        UNION ALL
        (SELECT contract_id, vehicle_price, accessory_total, service_fee_total, on_behalf_total, payment_method_v1 FROM legacy_v1_archive.sales_contracts_v1
         EXCEPT
         SELECT contract_id, vehicle_price, accessory_total, service_fee_total, on_behalf_total, payment_method FROM public.sales_contracts)
    ) d;
    IF v_diff_cnt > 0 THEN RAISE EXCEPTION 'SALES-V1-TO-V2: Archive mismatch on legacy_v1_archive.sales_contracts_v1 (% diff rows)', v_diff_cnt; END IF;

    SELECT COUNT(*) INTO v_diff_cnt FROM (
        (SELECT item_id, contract_id, item_code, item_type, total_amount FROM public.sales_contract_items
         EXCEPT
         SELECT item_id, contract_id, item_code, item_type_v1, total_amount_v1 FROM legacy_v1_archive.sales_contract_items_v1)
        UNION ALL
        (SELECT item_id, contract_id, item_code, item_type_v1, total_amount_v1 FROM legacy_v1_archive.sales_contract_items_v1
         EXCEPT
         SELECT item_id, contract_id, item_code, item_type, total_amount FROM public.sales_contract_items)
    ) d;
    IF v_diff_cnt > 0 THEN RAISE EXCEPTION 'SALES-V1-TO-V2: Archive mismatch on legacy_v1_archive.sales_contract_items_v1 (% diff rows)', v_diff_cnt; END IF;

    SELECT COUNT(*) INTO v_diff_cnt FROM (
        (SELECT registration_id, contract_id, registration_tax_fee, plate_fee, inspection_fee, road_maintenance_fee, civil_insurance_fee, service_charge, status FROM public.registration_expenses
         EXCEPT
         SELECT expense_id, contract_id, registration_tax_fee, plate_fee, inspection_fee, road_maintenance_fee, civil_insurance_fee, service_charge, status_v1 FROM legacy_v1_archive.registration_expenses_v1)
        UNION ALL
        (SELECT expense_id, contract_id, registration_tax_fee, plate_fee, inspection_fee, road_maintenance_fee, civil_insurance_fee, service_charge, status_v1 FROM legacy_v1_archive.registration_expenses_v1
         EXCEPT
         SELECT registration_id, contract_id, registration_tax_fee, plate_fee, inspection_fee, road_maintenance_fee, civil_insurance_fee, service_charge, status FROM public.registration_expenses)
    ) d;
    IF v_diff_cnt > 0 THEN RAISE EXCEPTION 'SALES-V1-TO-V2: Archive mismatch on legacy_v1_archive.registration_expenses_v1 (% diff rows)', v_diff_cnt; END IF;

    SELECT COUNT(*) INTO v_diff_cnt FROM (
        (SELECT loan_id, contract_id, loan_amount, approval_status, disbursement_reference FROM public.bank_loan_dossiers
         EXCEPT
         SELECT dossier_id, contract_id, loan_amount_v1, approval_status_v1, disbursement_reference FROM legacy_v1_archive.bank_loan_dossiers_v1)
        UNION ALL
        (SELECT dossier_id, contract_id, loan_amount_v1, approval_status_v1, disbursement_reference FROM legacy_v1_archive.bank_loan_dossiers_v1
         EXCEPT
         SELECT loan_id, contract_id, loan_amount, approval_status, disbursement_reference FROM public.bank_loan_dossiers)
    ) d;
    IF v_diff_cnt > 0 THEN RAISE EXCEPTION 'SALES-V1-TO-V2: Archive mismatch on legacy_v1_archive.bank_loan_dossiers_v1 (% diff rows)', v_diff_cnt; END IF;

    -- =========================================================================
    -- 7. Shared trigger function & 3 new v2 tables
    -- =========================================================================
    EXECUTE $fn$
        CREATE OR REPLACE FUNCTION public.fn_set_updated_at()
        RETURNS TRIGGER AS $trg$
        BEGIN
            NEW.updated_at = CURRENT_TIMESTAMP;
            RETURN NEW;
        END;
        $trg$ LANGUAGE plpgsql;
    $fn$;

    CREATE TABLE public.lead_assignments (
        assignment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        lead_id UUID NOT NULL REFERENCES public.leads(lead_id) ON DELETE CASCADE,
        from_sales_staff_id UUID NULL,
        to_sales_staff_id UUID NOT NULL,
        assigned_by_manager_id UUID NOT NULL,
        reason VARCHAR(500) NULL,
        assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX idx_lead_assignments_lead_time ON public.lead_assignments(lead_id, assigned_at DESC);

    CREATE TABLE public.lead_activities (
        activity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        lead_id UUID NOT NULL REFERENCES public.leads(lead_id) ON DELETE CASCADE,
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
    CREATE INDEX idx_lead_activities_lead_time ON public.lead_activities(lead_id, activity_at DESC);

    CREATE TABLE public.promotions (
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
    CREATE INDEX idx_promotions_active ON public.promotions(status, start_at, end_at);

    -- =========================================================================
    -- 8. Upgrade existing 10 tables in dependency order
    -- =========================================================================
    EXECUTE format($ddl$
        ALTER TABLE public.customers
            ADD COLUMN sales_staff_id UUID NULL,
            ALTER COLUMN full_name TYPE VARCHAR(160),
            ALTER COLUMN address TYPE TEXT,
            ADD COLUMN preferred_contact_method VARCHAR(16) NOT NULL DEFAULT 'PHONE'
                CHECK (preferred_contact_method IN ('PHONE', 'EMAIL', 'SMS', 'OTHER')),
            ADD COLUMN consent_marketing BOOLEAN NOT NULL DEFAULT FALSE,
            ALTER COLUMN created_at DROP DEFAULT,
            ALTER COLUMN created_at TYPE TIMESTAMPTZ USING (created_at AT TIME ZONE %L),
            ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP,
            ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    $ddl$, v_tz_customers_created);
    UPDATE public.customers SET updated_at = created_at;
    IF v_has_input_cust THEN
        EXECUTE 'UPDATE public.customers c SET sales_staff_id = m.sales_staff_id FROM migration_input.customer_owner_mapping m WHERE m.customer_id = c.customer_id';
    END IF;
    CREATE INDEX idx_customers_phone ON public.customers(phone);
    CREATE INDEX idx_customers_full_name ON public.customers(full_name);
    CREATE INDEX idx_customers_sales_staff_id ON public.customers(sales_staff_id);
    CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

    EXECUTE format($ddl$
        ALTER TABLE public.leads
            ADD COLUMN lead_code VARCHAR(40) UNIQUE NULL,
            ALTER COLUMN assigned_sales_staff_id DROP NOT NULL,
            ADD COLUMN contact_full_name VARCHAR(160) NULL,
            ADD COLUMN contact_phone VARCHAR(20) NULL,
            ADD COLUMN contact_email VARCHAR(128) NULL,
            ADD COLUMN contact_address VARCHAR(500) NULL,
            ADD COLUMN budget_min NUMERIC(15,2) NULL CHECK (budget_min IS NULL OR budget_min >= 0),
            ADD COLUMN budget_max NUMERIC(15,2) NULL CHECK (budget_max IS NULL OR budget_min IS NULL OR budget_max >= budget_min),
            ADD COLUMN priority VARCHAR(16) NOT NULL DEFAULT 'NORMAL'
                CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
            ALTER COLUMN lead_status SET DEFAULT 'NEW',
            ALTER COLUMN ai_classification SET DEFAULT 'COLD',
            ALTER COLUMN last_contact_date TYPE TIMESTAMPTZ USING (last_contact_date AT TIME ZONE %L),
            ALTER COLUMN next_follow_up_date TYPE TIMESTAMPTZ USING (next_follow_up_date AT TIME ZONE %L),
            ADD COLUMN customer_converted_at TIMESTAMPTZ NULL,
            ADD COLUMN customer_converted_by UUID NULL,
            ADD COLUMN lost_reason VARCHAR(500) NULL,
            ADD COLUMN created_by UUID NULL,
            ALTER COLUMN created_at DROP DEFAULT,
            ALTER COLUMN created_at TYPE TIMESTAMPTZ USING (created_at AT TIME ZONE %L),
            ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP,
            ALTER COLUMN updated_at DROP DEFAULT,
            ALTER COLUMN updated_at TYPE TIMESTAMPTZ USING (updated_at AT TIME ZONE %L),
            ALTER COLUMN updated_at SET DEFAULT CURRENT_TIMESTAMP,
            ADD CONSTRAINT leads_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(customer_id) ON DELETE SET NULL,
            ADD CONSTRAINT leads_source_check CHECK (source IN ('WEB_PORTAL', 'SHOWROOM_DIRECT', 'HOTLINE', 'FACEBOOK', 'EVENT', 'SHOWROOM', 'WEBSITE', 'PHONE', 'REFERRAL', 'OTHER'))
    $ddl$, v_tz_leads_last, v_tz_leads_next, v_tz_leads_created, v_tz_leads_updated);
    IF v_has_input_conv THEN
        EXECUTE 'UPDATE public.leads l SET customer_converted_at = m.customer_converted_at, customer_converted_by = m.customer_converted_by FROM migration_input.lead_conversion_mapping m WHERE m.lead_id = l.lead_id';
    END IF;
    CREATE INDEX idx_leads_staff_status ON public.leads(assigned_sales_staff_id, lead_status);
    CREATE INDEX idx_leads_ai_class ON public.leads(ai_classification, ai_score DESC);
    CREATE INDEX idx_leads_followup ON public.leads(next_follow_up_date, lead_status);
    CREATE TRIGGER trg_leads_updated_at BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

    EXECUTE format($ddl$
        ALTER TABLE public.test_drive_appointments
            ALTER COLUMN customer_id DROP NOT NULL,
            ALTER COLUMN appointment_date TYPE TIMESTAMPTZ USING (appointment_date AT TIME ZONE %L),
            ADD COLUMN end_at TIMESTAMPTZ NULL,
            ALTER COLUMN license_image_url TYPE TEXT,
            ALTER COLUMN feedback_notes TYPE TEXT,
            ALTER COLUMN status SET DEFAULT 'SCHEDULED',
            ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            ADD CONSTRAINT test_drive_appointments_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(lead_id) ON DELETE RESTRICT,
            ADD CONSTRAINT test_drive_appointments_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(customer_id) ON DELETE RESTRICT,
            ADD CONSTRAINT test_drive_appointments_vehicle_inventory_id_check CHECK (vehicle_inventory_id ~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'),
            ADD CONSTRAINT chk_test_drive_time CHECK (end_at IS NULL OR end_at > appointment_date)
    $ddl$, v_tz_td_appt);
    CREATE INDEX idx_test_drive_schedule ON public.test_drive_appointments(vehicle_inventory_id, appointment_date, status);
    CREATE INDEX idx_test_drive_lead ON public.test_drive_appointments(lead_id);

    ALTER TABLE public.sales_quotations
        ADD COLUMN quotation_code VARCHAR(50) NULL,
        ADD COLUMN version_no INT NOT NULL DEFAULT 1 CHECK (version_no >= 1),
        ADD COLUMN accessories_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (accessories_amount >= 0),
        ADD COLUMN approved_by_manager_id UUID NULL,
        ADD COLUMN approved_at TIMESTAMPTZ NULL,
        ADD COLUMN rejection_reason VARCHAR(500) NULL,
        ADD COLUMN valid_until TIMESTAMPTZ NULL,
        ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        ADD COLUMN promotion_id UUID NULL,
        ADD COLUMN promotion_code_snapshot VARCHAR(50) NULL,
        ADD COLUMN promotion_discount_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
        ADD COLUMN promotion_applied_at TIMESTAMPTZ NULL,
        ADD COLUMN promotion_snapshot JSONB NULL,
        ADD CONSTRAINT sales_quotations_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(lead_id) ON DELETE RESTRICT,
        ADD CONSTRAINT sales_quotations_base_price_check CHECK (base_price >= 0),
        ADD CONSTRAINT sales_quotations_discount_amount_check CHECK (discount_amount >= 0),
        ADD CONSTRAINT sales_quotations_registration_fee_estimated_check CHECK (registration_fee_estimated >= 0),
        ADD CONSTRAINT sales_quotations_insurance_estimated_check CHECK (insurance_estimated >= 0),
        ADD CONSTRAINT sales_quotations_total_amount_check CHECK (total_amount >= 0),
        ADD CONSTRAINT chk_no_self_approval_quotation CHECK (approved_by_manager_id IS NULL OR approved_by_manager_id <> sales_staff_id),
        ADD CONSTRAINT fk_sales_quotations_promotion FOREIGN KEY (promotion_id) REFERENCES public.promotions(promotion_id) ON DELETE SET NULL,
        ADD CONSTRAINT chk_sales_quotations_promo_discount_non_negative CHECK (promotion_discount_amount >= 0),
        ADD CONSTRAINT chk_sales_quotations_promo_discount_le_total CHECK (promotion_discount_amount <= discount_amount),
        ADD CONSTRAINT chk_sales_quotations_promo_discount_le_base CHECK (promotion_discount_amount <= base_price),
        ADD CONSTRAINT chk_sales_quotations_promo_snapshot_consistency CHECK (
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
        );
    CREATE INDEX idx_quotations_lead_status ON public.sales_quotations(lead_id, approval_status);
    CREATE INDEX idx_sales_quotations_promotion_id ON public.sales_quotations(promotion_id) WHERE promotion_id IS NOT NULL;
    CREATE TRIGGER trg_sales_quotations_updated_at BEFORE UPDATE ON public.sales_quotations FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

    EXECUTE format($ddl$
        ALTER TABLE public.vin_reservations
            ADD COLUMN quotation_id UUID NULL REFERENCES public.sales_quotations(quotation_id) ON DELETE SET NULL,
            ALTER COLUMN expires_at TYPE TIMESTAMPTZ USING (expires_at AT TIME ZONE %L),
            ADD COLUMN release_reason VARCHAR(500) NULL,
            ALTER COLUMN created_at DROP DEFAULT,
            ALTER COLUMN created_at TYPE TIMESTAMPTZ USING (created_at AT TIME ZONE %L),
            ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP,
            ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            ALTER COLUMN status SET DEFAULT 'PENDING_DEPOSIT',
            ADD CONSTRAINT vin_reservations_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(lead_id) ON DELETE RESTRICT,
            ADD CONSTRAINT vin_reservations_vin_check CHECK (vin ~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'),
            ADD CONSTRAINT chk_locked_requires_deposit CHECK (status <> 'LOCKED' OR deposit_id IS NOT NULL)
    $ddl$, v_tz_res_exp, v_tz_res_created);
    UPDATE public.vin_reservations SET updated_at = created_at;
    CREATE UNIQUE INDEX uq_vin_reservations_active_vin ON public.vin_reservations(vin) WHERE status IN ('PENDING_DEPOSIT', 'LOCKED');
    CREATE INDEX idx_vin_reservations_expiry ON public.vin_reservations(status, expires_at);
    CREATE TRIGGER trg_vin_reservations_updated_at BEFORE UPDATE ON public.vin_reservations FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

    ALTER TABLE public.sales_contracts
        ADD COLUMN lead_id UUID NULL,
        ADD COLUMN quotation_id UUID NULL,
        ADD COLUMN reservation_id UUID NULL,
        ADD COLUMN payment_method_expected VARCHAR(20) NOT NULL DEFAULT 'BANK_TRANSFER',
        ADD COLUMN pdi_passed_snapshot BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN signed_at TIMESTAMPTZ NULL,
        ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

    EXECUTE format($ddl$
        ALTER TABLE public.sales_contracts
            ALTER COLUMN created_at DROP DEFAULT,
            ALTER COLUMN created_at TYPE TIMESTAMPTZ USING (created_at AT TIME ZONE %L),
            ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP
    $ddl$, v_tz_sc_created);

    UPDATE public.sales_contracts SET updated_at = created_at;

    IF v_has_input_contract THEN
        EXECUTE $sql$
            UPDATE public.sales_contracts sc
            SET lead_id = cm.lead_id,
                quotation_id = cm.quotation_id,
                reservation_id = cm.reservation_id,
                payment_method_expected = cm.payment_method_expected,
                pdi_passed_snapshot = cm.pdi_passed_snapshot,
                signed_at = cm.signed_at
            FROM migration_input.contract_mapping cm
            WHERE cm.contract_id = sc.contract_id
        $sql$;
    END IF;

    ALTER TABLE public.sales_contracts
        DROP CONSTRAINT IF EXISTS ck_sales_contracts_payment_method,
        DROP COLUMN vehicle_price,
        DROP COLUMN accessory_total,
        DROP COLUMN service_fee_total,
        DROP COLUMN on_behalf_total,
        DROP COLUMN payment_method,
        ALTER COLUMN lead_id SET NOT NULL,
        ALTER COLUMN contract_status SET DEFAULT 'DRAFT',
        ADD CONSTRAINT sales_contracts_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(lead_id) ON DELETE RESTRICT,
        ADD CONSTRAINT sales_contracts_quotation_id_fkey FOREIGN KEY (quotation_id) REFERENCES public.sales_quotations(quotation_id) ON DELETE RESTRICT,
        ADD CONSTRAINT sales_contracts_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES public.vin_reservations(reservation_id) ON DELETE RESTRICT,
        ADD CONSTRAINT sales_contracts_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(customer_id) ON DELETE RESTRICT,
        ADD CONSTRAINT sales_contracts_vin_check CHECK (vin ~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$'),
        ADD CONSTRAINT sales_contracts_total_price_check CHECK (total_price >= 0),
        ADD CONSTRAINT sales_contracts_paid_amount_check CHECK (paid_amount >= 0),
        ADD CONSTRAINT sales_contracts_payment_method_expected_check CHECK (payment_method_expected IN ('CASH', 'BANK_TRANSFER', 'FINANCING', 'OTHER')),
        ADD CONSTRAINT chk_contract_fully_paid_amount CHECK (contract_status <> 'FULLY_PAID' OR paid_amount >= total_price);

    CREATE INDEX idx_sales_contracts_customer ON public.sales_contracts(customer_id);
    CREATE INDEX idx_sales_contracts_staff_status ON public.sales_contracts(sales_staff_id, contract_status);
    CREATE TRIGGER trg_sales_contracts_updated_at BEFORE UPDATE ON public.sales_contracts FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

    ALTER TABLE public.sales_contract_items
        DROP CONSTRAINT IF EXISTS sales_contract_items_item_type_check,
        ALTER COLUMN item_type TYPE VARCHAR(24),
        ALTER COLUMN item_name TYPE VARCHAR(200),
        ADD COLUMN promotion_id UUID NULL REFERENCES public.promotions(promotion_id) ON DELETE SET NULL,
        ADD COLUMN discount_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0);

    ALTER TABLE public.sales_contract_items RENAME COLUMN total_amount TO line_total;
    ALTER TABLE public.sales_contract_items
        ALTER COLUMN unit_price SET DEFAULT 0.00,
        ALTER COLUMN line_total SET DEFAULT 0.00;

    IF v_has_input_item THEN
        EXECUTE $sql$
            UPDATE public.sales_contract_items sci
            SET item_type = im.item_type_v2
            FROM migration_input.contract_item_type_mapping im
            WHERE im.item_id = sci.item_id
        $sql$;
    END IF;

    ALTER TABLE public.sales_contract_items
        DROP COLUMN item_code,
        ADD CONSTRAINT sales_contract_items_item_type_check CHECK (item_type IN ('VEHICLE', 'ACCESSORY', 'INSURANCE', 'PROMOTION', 'OTHER'));

    ALTER INDEX public.ix_sales_contract_items_contract_id RENAME TO idx_contract_items_contract;

    ALTER TABLE public.registration_expenses RENAME COLUMN registration_id TO expense_id;
    ALTER TABLE public.registration_expenses RENAME COLUMN registration_tax_fee TO tax_fee_estimated;
    ALTER TABLE public.registration_expenses RENAME COLUMN plate_fee TO plate_fee_estimated;
    ALTER TABLE public.registration_expenses RENAME COLUMN inspection_fee TO inspection_fee_estimated;
    ALTER TABLE public.registration_expenses RENAME COLUMN service_charge TO service_fee;

    ALTER TABLE public.registration_expenses
        DROP CONSTRAINT IF EXISTS registration_expenses_status_check,
        ADD COLUMN case_code VARCHAR(50) NULL,
        ADD COLUMN total_collected NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (total_collected >= 0),
        ADD COLUMN total_actual_spent NUMERIC(15,2) NULL CHECK (total_actual_spent IS NULL OR total_actual_spent >= 0),
        ADD COLUMN refund_or_supplement_amount NUMERIC(15,2) GENERATED ALWAYS AS (COALESCE(total_collected, 0) - COALESCE(total_actual_spent, 0)) STORED,
        ADD COLUMN assigned_staff_id UUID NULL,
        ADD COLUMN license_plate_issued VARCHAR(20) NULL,
        ADD COLUMN notes TEXT NULL,
        ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

    IF v_has_input_reg THEN
        EXECUTE $sql$
            UPDATE public.registration_expenses re
            SET case_code = rm.case_code,
                total_collected = rm.total_collected,
                total_actual_spent = rm.total_actual_spent,
                status = rm.status_v2,
                assigned_staff_id = rm.assigned_staff_id,
                license_plate_issued = rm.license_plate_issued,
                notes = rm.notes
            FROM migration_input.registration_expense_mapping rm
            WHERE rm.expense_id = re.expense_id
        $sql$;
    END IF;

    ALTER TABLE public.registration_expenses
        DROP COLUMN road_maintenance_fee,
        DROP COLUMN civil_insurance_fee,
        ALTER COLUMN case_code SET NOT NULL,
        ALTER COLUMN status SET DEFAULT 'PREPARING',
        ADD CONSTRAINT registration_expenses_case_code_key UNIQUE (case_code),
        ADD CONSTRAINT registration_expenses_status_check CHECK (status IN ('NOT_STARTED', 'PREPARING', 'SUBMITTED', 'PROCESSING', 'COMPLETED', 'SETTLED', 'CANCELLED'));

    CREATE INDEX idx_registration_expenses_contract ON public.registration_expenses(contract_id, status);
    CREATE TRIGGER trg_registration_expenses_updated_at BEFORE UPDATE ON public.registration_expenses FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

    ALTER TABLE public.bank_loan_dossiers RENAME COLUMN loan_id TO dossier_id;
    ALTER TABLE public.bank_loan_dossiers RENAME COLUMN loan_amount TO loan_amount_requested;
    ALTER TABLE public.bank_loan_dossiers RENAME COLUMN approval_status TO status;

    ALTER TABLE public.bank_loan_dossiers
        DROP CONSTRAINT IF EXISTS bank_loan_dossiers_approval_status_check,
        DROP CONSTRAINT IF EXISTS bank_loan_dossiers_loan_amount_check,
        ALTER COLUMN bank_name TYPE VARCHAR(160),
        ADD COLUMN application_reference VARCHAR(120) NULL,
        ADD COLUMN loan_amount_approved NUMERIC(15,2) NULL CHECK (loan_amount_approved IS NULL OR loan_amount_approved >= 0),
        ADD COLUMN interest_rate_annual NUMERIC(5,2) NULL,
        ADD COLUMN loan_term_months INT NULL CHECK (loan_term_months IS NULL OR loan_term_months > 0),
        ADD COLUMN guarantee_letter_url TEXT NULL,
        ADD COLUMN updated_by UUID NULL,
        ADD COLUMN notes TEXT NULL,
        ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

    IF v_has_input_loan THEN
        EXECUTE $sql$
            UPDATE public.bank_loan_dossiers bld
            SET updated_by = bm.updated_by,
                status = bm.status_v2,
                application_reference = bm.application_reference,
                loan_amount_approved = bm.loan_amount_approved,
                interest_rate_annual = bm.interest_rate_annual,
                loan_term_months = bm.loan_term_months,
                guarantee_letter_url = bm.guarantee_letter_url,
                notes = bm.notes
            FROM migration_input.bank_loan_mapping bm
            WHERE bm.dossier_id = bld.dossier_id
        $sql$;
    END IF;

    ALTER TABLE public.bank_loan_dossiers
        DROP COLUMN disbursement_reference,
        ALTER COLUMN updated_by SET NOT NULL,
        ALTER COLUMN status SET DEFAULT 'PREPARING',
        ADD CONSTRAINT bank_loan_dossiers_loan_amount_requested_check CHECK (loan_amount_requested > 0),
        ADD CONSTRAINT bank_loan_dossiers_status_check CHECK (status IN ('NOT_STARTED', 'PREPARING', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'DISBURSED', 'CANCELLED'));

    CREATE INDEX idx_bank_loan_contract_status ON public.bank_loan_dossiers(contract_id, status);
    CREATE TRIGGER trg_bank_loan_dossiers_updated_at BEFORE UPDATE ON public.bank_loan_dossiers FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

    EXECUTE format($ddl$
        ALTER TABLE public.vehicle_handovers
            ALTER COLUMN handover_date TYPE TIMESTAMPTZ USING (handover_date AT TIME ZONE %L),
            ALTER COLUMN handover_date SET DEFAULT CURRENT_TIMESTAMP,
            ALTER COLUMN odometer_reading SET DEFAULT 0,
            ALTER COLUMN checklist_result TYPE JSONB USING (checklist_result::jsonb),
            ALTER COLUMN checklist_result SET DEFAULT '{}'::jsonb,
            ALTER COLUMN customer_signature_url TYPE TEXT,
            ALTER COLUMN status SET DEFAULT 'DRAFT',
            ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            ADD CONSTRAINT vehicle_handovers_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.sales_contracts(contract_id) ON DELETE RESTRICT,
            ADD CONSTRAINT vehicle_handovers_vin_check CHECK (vin ~ '^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$')
    $ddl$, v_tz_vh_handover);

    CREATE INDEX idx_vehicle_handovers_vin ON public.vehicle_handovers(vin);
    CREATE TRIGGER trg_vehicle_handovers_updated_at BEFORE UPDATE ON public.vehicle_handovers FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

    EXECUTE $fn$
        CREATE OR REPLACE FUNCTION public.fn_enforce_handover_gate()
        RETURNS TRIGGER AS $trg$
        DECLARE
            v_contract_status VARCHAR(20);
            v_paid_amount NUMERIC(15,2);
            v_total_price NUMERIC(15,2);
            v_pdi_passed BOOLEAN;
            v_contract_vin VARCHAR(17);
        BEGIN
            SELECT contract_status, paid_amount, total_price, pdi_passed_snapshot, vin
              INTO v_contract_status, v_paid_amount, v_total_price, v_pdi_passed, v_contract_vin
              FROM public.sales_contracts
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

            IF NEW.status = 'COMPLETED' AND v_pdi_passed IS DISTINCT FROM TRUE THEN
                RAISE EXCEPTION 'Chốt chặn bàn giao: Xe (VIN: %) chưa hoàn tất kiểm tra kỹ thuật PDI (pdi_status = PASSED)', NEW.vin;
            END IF;

            RETURN NEW;
        END;
        $trg$ LANGUAGE plpgsql;
    $fn$;

    CREATE TRIGGER trg_enforce_handover_gate
        BEFORE INSERT OR UPDATE ON public.vehicle_handovers
        FOR EACH ROW EXECUTE FUNCTION public.fn_enforce_handover_gate();

    -- =========================================================================
    -- 9. Post-upgrade verification using shared catalog verifier
    -- =========================================================================
    v_v2_issues := pg_temp.fn_verify_sales_v2_catalog();
    IF v_v2_issues IS NOT NULL THEN
        RAISE EXCEPTION 'SALES-V1-TO-V2: Post-upgrade catalog verification failed: %', v_v2_issues;
    END IF;

    RAISE NOTICE 'SALES-V1-TO-V2: Upgrade completed and verified cleanly (contracts_tz=%, handover_tz=%, td_tz=%).',
        v_tz_sc_created, v_tz_vh_handover, v_tz_td_appt;
END
$upgrade$;

COMMIT;
