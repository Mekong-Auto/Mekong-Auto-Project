package com.mekong.vehicle.repository;

import com.mekong.vehicle.entity.VehicleInventory;
import com.mekong.vehicle.service.VehicleCatalogQueryService.InventoryItemSummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.VinDisplaySummary;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VehicleInventoryRepository extends JpaRepository<VehicleInventory, String> {
    boolean existsByEngineNumber(String engineNumber);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from VehicleInventory v where v.vin = :vin")
    Optional<VehicleInventory> lockByVin(@Param("vin") String vin);

    @Query("""
            select new com.mekong.vehicle.service.VehicleCatalogQueryService$InventoryItemSummary(
                i.vin, v.modelId, m.modelName, i.variantId, v.variantName,
                i.color, i.status, i.pdiStatus, i.location)
            from VehicleInventory i
            join VehicleVariant v on v.id = i.variantId
            join VehicleModel m on m.id = v.modelId
            order by m.modelName asc, v.variantName asc, i.vin asc
            """)
    List<InventoryItemSummary> findAllInventorySummaries();

    @Query("""
            select new com.mekong.vehicle.service.VehicleCatalogQueryService$VinDisplaySummary(
                i.vin, v.modelId, m.modelCode, m.modelName, i.variantId, v.variantName)
            from VehicleInventory i
            join VehicleVariant v on v.id = i.variantId
            join VehicleModel m on m.id = v.modelId
            where i.vin in :vins
            """)
    List<VinDisplaySummary> findDisplayByVins(@Param("vins") Collection<String> vins);
}
