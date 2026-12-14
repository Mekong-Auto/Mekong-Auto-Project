package com.mekong.workshop.service;

import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.WarrantyPolicy;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.ZoneId;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WarrantyPolicySummaryServiceTest {

    @Test
    void returnsEligibilityAndRemainingMileageForAnInPolicyVehicle() {
        CustomerVehicle vehicle = vehicle(LocalDate.of(2099, 12, 31), 42000);
        WarrantyPolicy policy = new WarrantyPolicy();
        policy.setWarrantyMonths(24);
        policy.setWarrantyKmLimit(50000);
        vehicle.setDeliveredAt(LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusMonths(12));

        WarrantyPolicyResponseDTO summary = WarrantyPolicySummaryService.summarize(vehicle, policy);

        assertTrue(summary.eligible());
        assertEquals(vehicle.getDeliveredAt().plusMonths(24), summary.endDate());
        assertEquals(50000, summary.kmLimit());
        assertEquals(42000, summary.currentMileage());
        assertEquals(8000, summary.kmRemaining());
        assertEquals("ELIGIBLE", summary.reason());
    }

    @Test
    void reportsOverMileageSeparatelyFromDateEligibility() {
        CustomerVehicle vehicle = vehicle(LocalDate.of(2099, 12, 31), 50001);

        WarrantyPolicyResponseDTO summary = WarrantyPolicySummaryService.summarize(vehicle, null);

        assertFalse(summary.eligible());
        assertEquals("WARRANTY_KM_EXCEEDED", summary.reason());
        assertEquals(0, summary.kmRemaining());
    }

    private CustomerVehicle vehicle(LocalDate warrantyEndDate, Integer currentMileage) {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin("RL4BZ3CDX00000001");
        vehicle.setWarrantyEndDate(warrantyEndDate);
        vehicle.setWarrantyKmLimit(50000);
        vehicle.setCurrentMileage(currentMileage);
        return vehicle;
    }
}
