package com.mekong.sales.client;

import java.util.Optional;

public interface VehicleClient {
    Optional<VehicleInfo> findByVin(String vin);
    Optional<VehicleVariantInfo> findVariantById(int variantId);
}
