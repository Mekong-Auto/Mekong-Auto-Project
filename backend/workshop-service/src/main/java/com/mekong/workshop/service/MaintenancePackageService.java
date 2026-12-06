package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.MaintenancePackageRequest;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.MaintenancePackageModelPrice;
import com.mekong.workshop.entity.MaintenancePackageOperation;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.repository.MaintenancePackageOperationRepository;
import com.mekong.workshop.repository.MaintenancePackageModelPriceRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class MaintenancePackageService {
    private final MaintenancePackageRepository repository;
    private final MaintenancePackageOperationRepository packageOperationRepository;
    private final ServiceOperationRepository operationRepository;
    private final MaintenancePackageModelPriceRepository modelPriceRepository;
    private final ObjectMapper objectMapper;

    public MaintenancePackageService(MaintenancePackageRepository repository,
                                     MaintenancePackageOperationRepository packageOperationRepository,
                                     ServiceOperationRepository operationRepository,
                                     MaintenancePackageModelPriceRepository modelPriceRepository,
                                     ObjectMapper objectMapper) {
        this.repository = repository;
        this.packageOperationRepository = packageOperationRepository;
        this.operationRepository = operationRepository;
        this.modelPriceRepository = modelPriceRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public List<MaintenancePackage> list(Integer milestone) {
        return list(milestone, null);
    }

    @Transactional(readOnly = true)
    public List<MaintenancePackage> list(Integer milestone, String model) {
        List<MaintenancePackage> packages = milestone == null
                ? repository.findByActiveTrueOrderByMileageMilestoneAsc()
                : repository.findByActiveTrueAndMileageMilestone(milestone);
        if (packages.isEmpty()) {
            return packages;
        }
        String normalizedModel = normalizeModel(model);

        List<UUID> packageIds = packages.stream().map(MaintenancePackage::getId).toList();
        if (normalizedModel != null) {
            Map<UUID, BigDecimal> modelPrices = new HashMap<>();
            modelPriceRepository.findByMaintenancePackageIdInAndModelCodeIgnoreCase(
                            packageIds, normalizedModel)
                    .forEach(price -> modelPrices.put(price.getMaintenancePackageId(), price.getEstimatedCost()));
            packages.forEach(maintenancePackage -> {
                BigDecimal modelPrice = modelPrices.get(maintenancePackage.getId());
                if (modelPrice != null) {
                    maintenancePackage.setEstimatedCost(modelPrice);
                }
            });
        }

        List<MaintenancePackageOperation> links =
                packageOperationRepository.findByMaintenancePackageIdInOrderBySortOrderAscOperationIdAsc(
                        packageIds);
        if (links.isEmpty()) {
            return packages;
        }

        List<UUID> operationIds = links.stream()
                .map(MaintenancePackageOperation::getOperationId)
                .distinct()
                .toList();
        Map<UUID, ServiceOperation> operationsById = new HashMap<>();
        operationRepository.findAllById(operationIds)
                .forEach(operation -> operationsById.put(operation.getId(), operation));

        Map<UUID, List<ServiceOperation>> operationsByPackage = new HashMap<>();
        for (MaintenancePackageOperation link : links) {
            ServiceOperation operation = operationsById.get(link.getOperationId());
            if (operation == null) {
                throw new IllegalStateException(
                        "Maintenance package operation references a missing service operation");
            }
            if (!isApplicableToModel(operation, normalizedModel)) {
                continue;
            }
            operationsByPackage.computeIfAbsent(link.getMaintenancePackageId(), ignored -> new ArrayList<>())
                    .add(operation);
        }
        packages.forEach(maintenancePackage -> maintenancePackage.setOperations(
                operationsByPackage.getOrDefault(maintenancePackage.getId(), List.of())));
        return packages;
    }

    private boolean isApplicableToModel(ServiceOperation operation, String model) {
        String operationModel = normalizeModel(operation.getModel());
        return operationModel == null || operationModel.equals(model);
    }

    private String normalizeModel(String model) {
        if (model == null || model.isBlank()) {
            return null;
        }
        return model.trim().toUpperCase(java.util.Locale.ROOT);
    }

    public MaintenancePackage create(MaintenancePackageRequest request) {
        if (request == null || request.code() == null || request.code().isBlank()
                || request.name() == null || request.name().isBlank()
                || request.mileageMilestone() == null || request.mileageMilestone() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Package code, name and positive mileage milestone are required");
        }
        MaintenancePackage entity = new MaintenancePackage();
        entity.setCode(request.code().trim());
        entity.setName(request.name().trim());
        entity.setMileageMilestone(request.mileageMilestone());
        entity.setDescription(request.description());
        entity.setEstimatedCost(request.estimatedCost() == null ? BigDecimal.ZERO : request.estimatedCost());
        try {
            entity.setRecommendedItems(objectMapper.writeValueAsString(
                    request.recommendedItems() == null ? List.of() : request.recommendedItems()));
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid recommended items", ex);
        }
        entity.setActive(request.active() == null || request.active());
        entity.setCreatedAt(OffsetDateTime.now());
        return repository.save(entity);
    }
}
