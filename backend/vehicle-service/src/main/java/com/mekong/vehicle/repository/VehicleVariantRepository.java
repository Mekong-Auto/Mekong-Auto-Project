package com.mekong.vehicle.repository;

import com.mekong.vehicle.entity.VehicleVariant;
import com.mekong.vehicle.service.VehicleCatalogQueryService.CatalogVariantSummary;
import com.mekong.vehicle.service.VehicleCatalogQueryService.VariantDetail;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VehicleVariantRepository extends JpaRepository<VehicleVariant, Integer> {
    List<VehicleVariant> findByModelIdAndActiveTrueOrderByVariantNameAscIdAsc(Integer modelId);

    @Query("""
            select new com.mekong.vehicle.service.VehicleCatalogQueryService$CatalogVariantSummary(
                v.id, v.modelId, v.variantName, v.listedPrice)
            from VehicleVariant v
            join VehicleModel m on m.id = v.modelId
            where v.modelId = :modelId and v.active = true and m.active = true
            order by v.variantName asc, v.id asc
            """)
    List<CatalogVariantSummary> findActiveCatalogByModelId(@Param("modelId") Integer modelId);

    @Query("""
            select new com.mekong.vehicle.service.VehicleCatalogQueryService$VariantDetail(
                v.id, v.modelId, v.variantName, m.modelName, m.modelCode, v.listedPrice)
            from VehicleVariant v
            join VehicleModel m on m.id = v.modelId
            where v.id = :variantId
            """)
    Optional<VariantDetail> findHistoricalLookupById(@Param("variantId") Integer variantId);
}
