package com.mekong.vehicle.controller;

import com.mekong.vehicle.dto.VehicleApiResponse;
import com.mekong.vehicle.dto.VehicleModelResponse;
import com.mekong.vehicle.repository.VehicleModelRepository;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/vehicles/models")
public class VehicleModelController {
    private final VehicleModelRepository models;

    public VehicleModelController(VehicleModelRepository models) {
        this.models = models;
    }

    @GetMapping
    public VehicleApiResponse<List<VehicleModelResponse>> listActiveModels() {
        List<VehicleModelResponse> result = models.findAllByActiveTrueOrderByModelNameAsc().stream()
                .map(model -> new VehicleModelResponse(model.getModelId(), model.getModelCode(),
                        model.getModelName(), model.getSegment(), model.getManufacturer()))
                .toList();
        return new VehicleApiResponse<>(result, null, null);
    }
}
