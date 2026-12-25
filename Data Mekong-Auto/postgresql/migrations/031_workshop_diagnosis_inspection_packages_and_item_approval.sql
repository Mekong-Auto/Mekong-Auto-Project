ALTER TABLE public.receptions
    ADD COLUMN IF NOT EXISTS preliminary_symptoms TEXT NULL,
    ADD COLUMN IF NOT EXISTS preliminary_findings TEXT NULL,
    ADD COLUMN IF NOT EXISTS preliminary_checks TEXT[] NULL,
    ADD COLUMN IF NOT EXISTS diagnosed_by VARCHAR(128) NULL,
    ADD COLUMN IF NOT EXISTS diagnosed_at TIMESTAMP(3) WITHOUT TIME ZONE NULL;

ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS resolution VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    ADD COLUMN IF NOT EXISTS inspection_package_code VARCHAR(32) NULL,
    ADD COLUMN IF NOT EXISTS inspection_system_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS inspection_fee_quoted NUMERIC(15,2) NULL,
    ADD COLUMN IF NOT EXISTS inspection_fee_payable NUMERIC(15,2) NULL,
    ADD COLUMN IF NOT EXISTS inspection_fee_collected_at TIMESTAMP(3) WITHOUT TIME ZONE NULL;

ALTER TABLE public.job_cards
    DROP CONSTRAINT IF EXISTS job_cards_status_check,
    DROP CONSTRAINT IF EXISTS ck_job_cards_resolution;

ALTER TABLE public.job_cards
    ADD CONSTRAINT job_cards_status_check
        CHECK (status IN ('DRAFT','INTAKE','INSPECTING','QUOTED','CUSTOMER_APPROVED','IN_PROGRESS',
                          'WAITING_PARTS','QC_PENDING','QC_PASSED','PAYMENT_PENDING',
                          'INSPECTION_COMPLETED','COMPLETED','CLOSED','CANCELLED')),
    ADD CONSTRAINT ck_job_cards_resolution
        CHECK (resolution IN ('PENDING','INSPECTION_ONLY','REPAIR'));

ALTER TABLE public.service_quotations
    ADD COLUMN IF NOT EXISTS total_inspection_fee NUMERIC(15,2) NOT NULL DEFAULT 0;

ALTER TABLE public.service_request_items
    ADD COLUMN IF NOT EXISTS approval_origin VARCHAR(24) NOT NULL DEFAULT 'RECEPTION_ADDON';

ALTER TABLE public.service_request_items
    DROP CONSTRAINT IF EXISTS service_request_items_approval_status_check,
    DROP CONSTRAINT IF EXISTS ck_service_request_items_approval_status,
    DROP CONSTRAINT IF EXISTS ck_service_request_items_approval_origin;

UPDATE public.service_request_items
SET approval_origin = 'IN_PACKAGE',
    approval_status = 'NOT_REQUIRED',
    repair_authorized = FALSE,
    approval_reason = COALESCE(approval_reason, 'Hạng mục thuộc gói đã được khách xác nhận.'),
    approved_by = COALESCE(approved_by, 'PACKAGE_BOOKING'),
    approved_at = COALESCE(approved_at, CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')
WHERE item_type = 'MAINTENANCE_PACKAGE';

ALTER TABLE public.service_request_items
    ADD CONSTRAINT ck_service_request_items_approval_status
        CHECK (approval_status IN ('ACCEPTED','REJECTED','PENDING_APPROVAL','CANCELLED','NOT_REQUIRED')),
    ADD CONSTRAINT ck_service_request_items_approval_origin
        CHECK (approval_origin IN ('IN_PACKAGE','RECEPTION_ADDON','INSPECTION_FINDING','EXTRA_WORK'));

ALTER TABLE public.job_tasks
    ADD COLUMN IF NOT EXISTS approval_origin VARCHAR(24) NOT NULL DEFAULT 'RECEPTION_ADDON',
    ADD COLUMN IF NOT EXISTS source_report_item_id UUID NULL,
    ADD COLUMN IF NOT EXISTS approval_reason VARCHAR(1000) NULL,
    ADD COLUMN IF NOT EXISTS decided_by VARCHAR(128) NULL,
    ADD COLUMN IF NOT EXISTS decided_at TIMESTAMP(3) WITHOUT TIME ZONE NULL,
    ADD COLUMN IF NOT EXISTS decision_source VARCHAR(32) NULL;

UPDATE public.job_tasks task
SET approval_origin = 'IN_PACKAGE',
    approval_status = 'NOT_REQUIRED'
FROM public.service_request_items item
WHERE task.source_request_item_id = item.id
  AND item.item_type = 'MAINTENANCE_PACKAGE'
  AND task.status <> 'CANCELLED';

ALTER TABLE public.job_tasks
    DROP CONSTRAINT IF EXISTS ck_job_tasks_source_type,
    DROP CONSTRAINT IF EXISTS ck_job_tasks_approval_origin,
    DROP CONSTRAINT IF EXISTS ck_job_tasks_decision_source;

ALTER TABLE public.job_tasks
    ADD CONSTRAINT ck_job_tasks_source_type
        CHECK (source_type IN ('RECEPTION_REQUEST','DIAGNOSIS_FINDING','ADVISOR_ADDED','INSPECTION_PACKAGE')),
    ADD CONSTRAINT ck_job_tasks_approval_origin
        CHECK (approval_origin IN ('IN_PACKAGE','RECEPTION_ADDON','INSPECTION_FINDING','EXTRA_WORK')),
    ADD CONSTRAINT ck_job_tasks_decision_source
        CHECK (decision_source IS NULL OR decision_source IN ('CUSTOMER_PORTAL','STAFF_ON_BEHALF'));

CREATE UNIQUE INDEX IF NOT EXISTS ux_job_tasks_source_report_item
    ON public.job_tasks (source_report_item_id)
    WHERE source_report_item_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.inspection_groups (
    code VARCHAR(32) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    summary VARCHAR(500) NOT NULL,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    sort_order INTEGER NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.inspection_packages (
    code VARCHAR(32) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    summary VARCHAR(1000) NOT NULL,
    selection_mode VARCHAR(16) NOT NULL
        CHECK (selection_mode IN ('ALL','SELECT')),
    min_systems INTEGER NOT NULL CHECK (min_systems > 0),
    included_systems INTEGER NOT NULL CHECK (included_systems >= 0),
    base_price NUMERIC(15,2) NOT NULL CHECK (base_price >= 0),
    extra_system_price NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (extra_system_price >= 0),
    repair_discount_percent NUMERIC(5,2) NOT NULL CHECK (repair_discount_percent BETWEEN 0 AND 100),
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    active_from DATE NULL,
    active_to DATE NULL,
    CHECK (active_to IS NULL OR active_from IS NULL OR active_to >= active_from)
);

CREATE INDEX IF NOT EXISTS ix_inspection_groups_active_order
    ON public.inspection_groups (active, sort_order, code);

CREATE INDEX IF NOT EXISTS ix_inspection_packages_active_period
    ON public.inspection_packages (active, active_from, active_to, code);

INSERT INTO public.inspection_groups (code, name, summary, items, sort_order)
VALUES
    ('ENGINE', 'Động cơ & truyền động', 'Tình trạng nổ máy, rò rỉ, tiếng kêu, hộp số.',
     '["Mức dầu máy & hiện tượng rò rỉ","Tiếng kêu/rung bất thường khi nổ máy","Màu khói, khí thải","Hộp số, côn, cầu","Đai dẫn động, bơm nước","Hệ thống nhiên liệu/cao áp"]'::jsonb, 10),
    ('BRAKE', 'Phanh', 'Độ mòn, rò rỉ dầu phanh, hiệu quả phanh.',
     '["Độ dày má phanh, tình trạng đĩa phanh","Dầu phanh & rò rỉ","Phanh tay, trợ lực phanh","Đèn báo/cảm biến phanh","Thử phanh khi xe chạy"]'::jsonb, 20),
    ('STEERING', 'Lái & gầm', 'Thước lái, giảm xóc, rotuyn, cao su gầm.',
     '["Vô lăng, thước lái, độ rơ","Giảm xóc, lò xo, rotuyn","Càng A, cao su gầm","Tiếng kêu khi vào số/qua đường xấu"]'::jsonb, 30),
    ('ELECTRICAL', 'Điện & điện tử', 'Ắc quy, sạc, đèn, cảm biến, lỗi OBD.',
     '["Ắc quy, máy phát, đề","Đèn, còi, xi nhan","Hệ thống sạc & đèn cảnh báo taplo","Điều khiển trung tâm, cảm biến","Đọc lỗi OBD (theo gói)"]'::jsonb, 40),
    ('AC', 'Điều hoà & làm mát', 'Độ lạnh, áp suất ga, dàn nóng/lạnh.',
     '["Độ lạnh & áp suất ga","Dàn nóng/dàn lạnh, rò rỉ","Quạt gió, lọc gió điều hoà","Tiếng kêu, mùi trong khoang"]'::jsonb, 50),
    ('TIRES', 'Lốp & bánh', 'Độ mòn, áp suất, cân bằng, bánh dự phòng.',
     '["Độ mòn, vết nứt, tuổi lốp","Áp suất lốp","Cân bằng, đảo lốp","Bánh dự phòng & dụng cụ"]'::jsonb, 60),
    ('BODY', 'Thân vỏ & nội thất', 'Trầy xước, kính, cửa, nội thất, dây an toàn.',
     '["Trầy xước, móp, tình trạng sơn","Kính, gương, cửa, khoá","Dây an toàn, ghế, nội thất","Cần gạt mưa, rửa kính"]'::jsonb, 70),
    ('FLUIDS', 'Dầu & dung dịch', 'Mức dầu, nước làm mát, dung dịch rửa kính.',
     '["Dầu máy, dầu hộp số","Nước làm mát, nước rửa kính","Dầu phanh, dầu trợ lực","Mức & hiện tượng rò rỉ"]'::jsonb, 80),
    ('OPERATION', 'Vận hành & chạy thử', 'Tiếng động, rung lắc và biểu hiện bất thường khi xe chạy.',
     '["Chạy thử ở tốc độ thấp/trung bình","Tiếng động, rung khi tăng tốc, phanh, đánh lái","Cảm giác lái, độ ổn định thân xe","Đối chiếu với triệu chứng khách khai"]'::jsonb, 90)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.inspection_packages
    (code, name, summary, selection_mode, min_systems, included_systems, base_price,
     extra_system_price, repair_discount_percent, duration_minutes)
VALUES
    ('GENERAL', 'Tổng quát', 'Kiểm tra toàn xe bằng quan sát và đo cơ bản, không đọc lỗi sâu.',
     'ALL', 9, 9, 300000, 0, 100, 60),
    ('TOPIC', 'Chuyên đề', 'Kiểm tra sâu các hệ thống khách chọn; từ hệ thống thứ ba tính phụ phí.',
     'SELECT', 1, 2, 600000, 50000, 50, 90),
    ('ADVANCED', 'Chuyên sâu', 'Kiểm tra chuyên sâu các hệ thống khách chọn; từ hệ thống thứ tư tính phụ phí.',
     'SELECT', 1, 3, 1000000, 100000, 30, 120)
ON CONFLICT (code) DO NOTHING;
