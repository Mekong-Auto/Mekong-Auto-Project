package com.mekong.workshop.service;

import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.util.VehicleModelCodes;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;

@Service
public class ServiceOperationService {
    private final ServiceOperationRepository repository;

    public ServiceOperationService(ServiceOperationRepository repository) {
        this.repository = repository;
    }

    public List<ServiceOperation> list(String model, String category) {
        String normalizedModel = VehicleModelCodes.normalize(model);
        String normalizedCategory = normalize(category);
        if (normalizedModel == null) {
            return normalizedCategory == null
                    ? repository.findActiveGenericOperations()
                    : repository.findActiveGenericOperationsByCategory(normalizedCategory);
        }
        return normalizedCategory == null
                ? repository.findActiveOperationsForModel(normalizedModel)
                : repository.findActiveOperationsForModelAndCategory(normalizedModel, normalizedCategory);
    }

    private String normalize(String value) {
        return value == null || value.isBlank()
                ? null : value.trim().toUpperCase(Locale.ROOT);
    }
}
