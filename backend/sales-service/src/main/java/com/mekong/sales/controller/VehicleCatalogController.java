package com.mekong.sales.controller;

import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.VehicleCatalogModelResponse;
import com.mekong.sales.dto.response.VehicleCatalogVariantResponse;
import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sales/vehicle-catalog")
@Profile("dev & !prod & !production & !stage & !staging")
@ConditionalOnProperty(prefix = "sales.vehicle", name = "dev-jdbc-enabled", havingValue = "true")
public class VehicleCatalogController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')";

    private final VehicleClient vehicleClient;

    public VehicleCatalogController(VehicleClient vehicleClient) {
        this.vehicleClient = vehicleClient;
    }

    @GetMapping("/models")
    @PreAuthorize(READ)
    public ApiResponse<List<VehicleCatalogModelResponse>> listModels() {
        return ApiResponse.of(vehicleClient.listModels());
    }

    @GetMapping("/models/{modelId}/variants")
    @PreAuthorize(READ)
    public ApiResponse<List<VehicleCatalogVariantResponse>> listVariants(@PathVariable("modelId") int modelId) {
        return ApiResponse.of(vehicleClient.listVariantsByModelId(modelId));
    }
}
