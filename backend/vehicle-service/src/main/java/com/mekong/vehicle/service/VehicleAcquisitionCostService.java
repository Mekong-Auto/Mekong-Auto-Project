package com.mekong.vehicle.service;

import com.mekong.vehicle.exception.VehicleException;
import com.mekong.vehicle.repository.VehicleInventoryRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VehicleAcquisitionCostService {
    private final VehicleInventoryRepository inventory;
    private final JdbcTemplate jdbc;

    public VehicleAcquisitionCostService(VehicleInventoryRepository inventory, JdbcTemplate jdbc) {
        this.inventory = inventory;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public AcquisitionCost find(String rawVin) {
        return load(VehicleInventoryService.normalizeAndValidateVin(rawVin));
    }

    @Transactional
    public AcquisitionCost record(String rawVin, BigDecimal costBeforeVat, String purchaseReference, UUID actorId) {
        String vin = VehicleInventoryService.normalizeAndValidateVin(rawVin);
        inventory.lockByVin(vin).orElseThrow(() -> new VehicleException(404, "VEHICLE_NOT_FOUND", "VIN not found"));
        String reference = purchaseReference.strip();
        jdbc.update("""
                insert into public.vehicle_acquisition_costs (vin, cost_before_vat, purchase_reference, recorded_by)
                values (?, ?, ?, ?) on conflict (vin) do nothing
                """, vin, costBeforeVat, reference, actorId);
        AcquisitionCost saved = load(vin);
        if (saved.costBeforeVat().compareTo(costBeforeVat) != 0 || !saved.purchaseReference().equals(reference)) {
            throw new VehicleException(409, "VEHICLE_ACQUISITION_COST_ALREADY_RECORDED",
                    "An acquisition cost has already been confirmed for this VIN");
        }
        return saved;
    }

    private AcquisitionCost load(String vin) {
        return jdbc.query("""
                select vin, cost_before_vat, purchase_reference, recorded_by, recorded_at
                from public.vehicle_acquisition_costs where vin = ?
                """, (rs, row) -> new AcquisitionCost(rs.getString("vin"), rs.getBigDecimal("cost_before_vat"),
                rs.getString("purchase_reference"), rs.getObject("recorded_by", UUID.class),
                rs.getObject("recorded_at", OffsetDateTime.class)), vin).stream().findFirst().orElseThrow(() ->
                new VehicleException(404, "VEHICLE_ACQUISITION_COST_NOT_FOUND", "Acquisition cost not found"));
    }

    public record AcquisitionCost(String vin, BigDecimal costBeforeVat, String purchaseReference,
                                  UUID recordedBy, OffsetDateTime recordedAt) { }
}
