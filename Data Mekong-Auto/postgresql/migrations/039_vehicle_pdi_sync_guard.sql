-- Proposed migration for mekong_vehicle (not applied to running DB).
-- Guards vehicle_inventory.pdi_status against out-of-order pdi_inspections inserts/updates.
-- Compatible with both fresh DB (02_vehicle.sql) and existing DBs passing check_vehicle_existing.

CREATE OR REPLACE FUNCTION public.fn_sync_vehicle_pdi_status()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE public.vehicle_inventory
       SET pdi_status = NEW.result,
           pdi_checked_by = NEW.inspected_by,
           pdi_checked_at = NEW.inspected_at
     WHERE vin = NEW.vin
       AND (pdi_checked_at IS NULL OR NEW.inspected_at >= pdi_checked_at);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_vehicle_pdi_status ON public.pdi_inspections;
CREATE TRIGGER trg_sync_vehicle_pdi_status
    AFTER INSERT OR UPDATE ON public.pdi_inspections
    FOR EACH ROW EXECUTE FUNCTION public.fn_sync_vehicle_pdi_status();
