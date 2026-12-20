ALTER TABLE public.customer_vehicles
    ADD COLUMN IF NOT EXISTS warranty_end_date DATE NULL,
    ADD COLUMN IF NOT EXISTS insurance_expired_date DATE NULL,
    ADD COLUMN IF NOT EXISTS last_service_date TIMESTAMPTZ NULL;

ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS service_type VARCHAR(24) NOT NULL DEFAULT 'GENERAL_REPAIR';

ALTER TABLE public.job_cards
    DROP CONSTRAINT IF EXISTS CK_job_cards_service_type;

ALTER TABLE public.job_cards
    ADD CONSTRAINT CK_job_cards_service_type
    CHECK (service_type IN ('PERIODIC_MAINTENANCE', 'GENERAL_REPAIR', 'BODY_PAINT', 'RECALL_SERVICE', 'WARRANTY_CLAIM', 'INSPECTION_PACKAGE'));

ALTER TABLE public.job_cards
    ALTER COLUMN service_type DROP DEFAULT;

CREATE TABLE IF NOT EXISTS public.maintenance_packages (
    package_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model_id INT NOT NULL,
    mileage_milestone INT NOT NULL CHECK (mileage_milestone > 0),
    package_name VARCHAR(64) NOT NULL,
    description TEXT NULL,
    estimated_labor_hours DECIMAL(4,2) NOT NULL DEFAULT 1.0 CHECK (estimated_labor_hours >= 0)
);

CREATE INDEX IF NOT EXISTS IX_maintenance_packages_model_mileage
    ON public.maintenance_packages(model_id, mileage_milestone);

CREATE TABLE IF NOT EXISTS public.maintenance_package_items (
    package_item_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    package_id INT NOT NULL,
    item_type VARCHAR(16) NOT NULL CHECK (item_type IN ('PART', 'LABOR')),
    part_number VARCHAR(64) NULL,
    task_name VARCHAR(128) NOT NULL,
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    CONSTRAINT FK_maintenance_package_items_package
        FOREIGN KEY (package_id) REFERENCES public.maintenance_packages(package_id) ON DELETE CASCADE,
    CONSTRAINT CK_maintenance_package_items_part
        CHECK ((item_type = 'PART' AND part_number IS NOT NULL) OR (item_type = 'LABOR' AND part_number IS NULL))
);
