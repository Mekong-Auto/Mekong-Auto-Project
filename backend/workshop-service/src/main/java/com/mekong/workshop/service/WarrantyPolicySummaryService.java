package com.mekong.workshop.service;

import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.WarrantyPolicy;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import com.mekong.workshop.util.VehicleModelCodes;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class WarrantyPolicySummaryService {
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final CustomerVehicleRepository vehicleRepository;
    private final WarrantyPolicyRepository policyRepository;

    public WarrantyPolicySummaryService(CustomerVehicleRepository vehicleRepository,
                                        WarrantyPolicyRepository policyRepository) {
        this.vehicleRepository = vehicleRepository;
        this.policyRepository = policyRepository;
    }

    public WarrantyPolicyResponseDTO forVin(String vin) {
        CustomerVehicle vehicle = vehicleRepository.findById(vin).orElse(null);
        if (vehicle == null) {
            return null;
        }
        return forVehicle(vehicle);
    }

    public WarrantyPolicyResponseDTO forVehicle(CustomerVehicle vehicle) {
        return vehicle == null ? null : summarize(vehicle, findPolicy(vehicle.getModelCode()));
    }

    public Map<String, WarrantyPolicyResponseDTO> forVins(Collection<String> vins) {
        if (vins == null || vins.isEmpty()) {
            return Map.of();
        }
        Map<String, WarrantyPolicy> policiesByModel = policyRepository.findByActiveTrueOrderByModelCodeAsc()
                .stream()
                .filter(policy -> VehicleModelCodes.normalize(policy.getModelCode()) != null)
                .collect(Collectors.toMap(
                        policy -> VehicleModelCodes.normalize(policy.getModelCode()),
                        Function.identity(),
                        (first, ignored) -> first));
        List<CustomerVehicle> vehicles = vehicleRepository.findByVinIn(vins.stream().distinct().toList());
        return vehicles.stream().collect(Collectors.toMap(
                CustomerVehicle::getVin,
                vehicle -> {
                    String normalizedModel = VehicleModelCodes.normalize(vehicle.getModelCode());
                    return summarize(vehicle, normalizedModel == null ? null
                            : policiesByModel.get(normalizedModel));
                }));
    }

    public static WarrantyPolicyResponseDTO summarize(CustomerVehicle vehicle, WarrantyPolicy policy) {
        LocalDate today = LocalDate.now(VIETNAM_ZONE);
        LocalDate endDate = policy == null
                ? vehicle.getWarrantyEndDate()
                : vehicle.getDeliveredAt() == null ? null
                        : vehicle.getDeliveredAt().plusMonths(policy.getWarrantyMonths());
        Integer kmLimit = policy == null ? vehicle.getWarrantyKmLimit() : policy.getWarrantyKmLimit();
        Integer currentMileage = vehicle.getCurrentMileage();
        boolean dateEligible = endDate != null && !endDate.isBefore(today);
        boolean mileageEligible = kmLimit == null
                || (currentMileage != null && currentMileage <= kmLimit);
        Integer kmRemaining = kmLimit == null || currentMileage == null
                ? null : Math.max(0, kmLimit - currentMileage);
        String reason;
        if (endDate == null) {
            reason = "WARRANTY_NOT_CONFIGURED";
        } else if (!dateEligible) {
            reason = "WARRANTY_EXPIRED";
        } else if (kmLimit != null && currentMileage == null) {
            reason = "CURRENT_MILEAGE_UNAVAILABLE";
        } else if (!mileageEligible) {
            reason = "WARRANTY_KM_EXCEEDED";
        } else {
            reason = "ELIGIBLE";
        }
        return new WarrantyPolicyResponseDTO(dateEligible && mileageEligible,
                endDate, kmLimit, currentMileage, kmRemaining, reason);
    }

    private WarrantyPolicy findPolicy(String modelCode) {
        String normalized = VehicleModelCodes.normalize(modelCode);
        return normalized == null ? null
                : policyRepository.findByModelCodeIgnoreCaseAndActiveTrue(normalized).orElse(null);
    }
}
