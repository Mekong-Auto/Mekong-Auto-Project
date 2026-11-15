package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.MaintenancePackageRequest;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class MaintenancePackageService {
    private final MaintenancePackageRepository repository;
    private final ObjectMapper objectMapper;

    public MaintenancePackageService(MaintenancePackageRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public List<MaintenancePackage> list(Integer milestone) {
        return milestone == null ? repository.findByActiveTrueOrderByMileageMilestoneAsc()
                : repository.findByActiveTrueAndMileageMilestone(milestone);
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
