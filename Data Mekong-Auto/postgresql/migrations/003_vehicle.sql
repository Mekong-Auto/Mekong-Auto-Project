CREATE TABLE IF NOT EXISTS public.vehicle_shipments (
    shipment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_code VARCHAR(32) NOT NULL UNIQUE,
    carrier_name VARCHAR(64) NOT NULL,
    expected_arrival_date DATE NOT NULL,
    actual_arrival_date DATE NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('IN_TRANSIT', 'ARRIVED', 'UNLOADED'))
);

ALTER TABLE public.vehicle_inventory
    ADD COLUMN IF NOT EXISTS shipment_id UUID NULL;

ALTER TABLE public.vehicle_inventory
    DROP CONSTRAINT IF EXISTS FK_vehicle_inventory_shipment;

ALTER TABLE public.vehicle_inventory
    ADD CONSTRAINT FK_vehicle_inventory_shipment
    FOREIGN KEY (shipment_id) REFERENCES public.vehicle_shipments(shipment_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS IX_vehicle_inventory_shipment_id
    ON public.vehicle_inventory(shipment_id);

CREATE TABLE IF NOT EXISTS public.pdi_inspections (
    pdi_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vin VARCHAR(17) NOT NULL,
    pdi_type VARCHAR(20) NOT NULL CHECK (pdi_type IN ('INBOUND_PDI', 'PRE_DELIVERY_PDI')),
    inspector_id UUID NOT NULL,
    overall_result VARCHAR(10) NOT NULL CHECK (overall_result IN ('PASSED', 'FAILED')),
    checklist_data JSONB NOT NULL,
    notes TEXT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT FK_pdi_inspections_vehicle
        FOREIGN KEY (vin) REFERENCES public.vehicle_inventory(vin) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS IX_pdi_inspections_vin
    ON public.pdi_inspections(vin);
