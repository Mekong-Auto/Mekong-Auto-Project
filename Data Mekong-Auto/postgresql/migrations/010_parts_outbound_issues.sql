-- Migration 010: Bảng ghi nhận các lần xuất kho phụ tùng thực tế cho Lệnh sửa chữa (Part Outbound Issues)
-- Phân hệ: Spare Parts Backend Service (Mekong Auto 3S)
-- Mục đích: Quản lý phiếu xuất kho thực tế, hỗ trợ xuất một phần nhiều lần và đảm bảo tính Idempotent bền vững theo requestId

CREATE TABLE IF NOT EXISTS public.part_outbound_issues (
    issue_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL,
    job_card_id UUID NOT NULL,
    quotation_id UUID NOT NULL,
    quotation_version INT NOT NULL CHECK (quotation_version > 0),
    reservation_id UUID NOT NULL,
    total_quantity_issued INT NOT NULL CHECK (total_quantity_issued > 0),
    notes VARCHAR(255) NULL,
    performed_by UUID NULL,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
    CONSTRAINT UQ_part_outbound_issues_request UNIQUE (request_id),
    CONSTRAINT FK_part_outbound_issues_reservation
        FOREIGN KEY (reservation_id) REFERENCES public.part_reservations(reservation_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS IX_part_outbound_issues_job_card
    ON public.part_outbound_issues(job_card_id, created_at DESC);

CREATE INDEX IF NOT EXISTS IX_part_outbound_issues_reservation
    ON public.part_outbound_issues(reservation_id);

CREATE TABLE IF NOT EXISTS public.part_outbound_issue_items (
    issue_item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL,
    reservation_item_id UUID NOT NULL,
    part_id UUID NOT NULL,
    part_number VARCHAR(64) NOT NULL,
    quantity_issued INT NOT NULL CHECK (quantity_issued > 0),
    unit_cost DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
    CONSTRAINT FK_part_outbound_issue_items_issue
        FOREIGN KEY (issue_id) REFERENCES public.part_outbound_issues(issue_id) ON DELETE CASCADE,
    CONSTRAINT FK_part_outbound_issue_items_part
        FOREIGN KEY (part_id) REFERENCES public.parts(part_id) ON DELETE RESTRICT,
    CONSTRAINT UQ_part_outbound_issue_items_part
        UNIQUE (issue_id, part_id)
);

CREATE INDEX IF NOT EXISTS IX_part_outbound_issue_items_issue
    ON public.part_outbound_issue_items(issue_id);

CREATE INDEX IF NOT EXISTS IX_part_outbound_issue_items_part
    ON public.part_outbound_issue_items(part_id);
