package com.mekong.sales.client;

import com.mekong.sales.dto.response.VehicleCatalogModelResponse;
import com.mekong.sales.dto.response.VehicleCatalogVariantResponse;
import com.mekong.sales.exception.ContractException;
import java.math.BigDecimal;
import java.util.List;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;

public interface VehicleClient {
    Optional<VehicleInfo> findByVin(String vin);
    List<VehicleInventoryInfo> listInventory();
    Optional<VehicleVariantInfo> findVariantById(int variantId);
    List<VehicleCatalogModelResponse> listModels();
    List<VehicleCatalogVariantResponse> listVariantsByModelId(int modelId);
    default Optional<AcquisitionCost> findAcquisitionCost(String vin) {
        throw new ContractException(503, "VEHICLE_SERVICE_UNAVAILABLE");
    }
    default Map<String, VehicleDisplayInfo> findVehicleDisplayByVins(Collection<String> vins) {
        return Map.of();
    }

    record AcquisitionCost(String vin, BigDecimal costBeforeVat, String purchaseReference) { }
}
