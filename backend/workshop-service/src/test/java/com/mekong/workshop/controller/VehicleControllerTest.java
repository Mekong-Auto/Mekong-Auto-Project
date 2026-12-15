package com.mekong.workshop.controller;

import com.mekong.workshop.dto.VehicleProfileDTO;
import com.mekong.workshop.dto.VehicleServiceHistoryDTO;
import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.service.VehicleService;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;
import java.util.UUID;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class VehicleControllerTest {

    private static final String VIN = "RL4BZ3CDX00000001";
    private final VehicleService vehicleService = mock(VehicleService.class);
    private final VehicleController controller = new VehicleController(vehicleService);

    @Test
    void forwardsAuthenticatedCustomerIdToVehicleProfileLookup() {
        UUID customerId = UUID.randomUUID();
        VehicleProfileDTO expected = new VehicleProfileDTO(
                VIN, "Toyota", "Vios", null, "51A-TEST01", (short) 2026,
                null, 15000, null, null);
        when(vehicleService.getVehicle(VIN, customerId)).thenReturn(expected);

        VehicleProfileDTO actual = controller.getVehicle(VIN, customerAuthentication(customerId));

        assertSame(expected, actual);
        verify(vehicleService).getVehicle(VIN, customerId);
    }

    @Test
    void forwardsAuthenticatedCustomerIdToServiceHistoryLookup() {
        UUID customerId = UUID.randomUUID();
        List<VehicleServiceHistoryDTO> expected = List.of();
        when(vehicleService.getServiceHistory(VIN, customerId)).thenReturn(expected);

        List<VehicleServiceHistoryDTO> actual =
                controller.getServiceHistory(VIN, customerAuthentication(customerId));

        assertSame(expected, actual);
        verify(vehicleService).getServiceHistory(VIN, customerId);
    }

    @Test
    void forwardsAuthenticatedCustomerIdToWarrantyPolicyLookup() {
        UUID customerId = UUID.randomUUID();
        WarrantyPolicyResponseDTO expected = new WarrantyPolicyResponseDTO(
                true, LocalDate.of(2027, 12, 31), 100000, 25000, 75000, "ELIGIBLE");
        when(vehicleService.getWarrantyPolicy(VIN, customerId)).thenReturn(expected);

        WarrantyPolicyResponseDTO actual =
                controller.getWarrantyPolicy(VIN, customerAuthentication(customerId));

        assertSame(expected, actual);
        verify(vehicleService).getWarrantyPolicy(VIN, customerId);
    }

    private UsernamePasswordAuthenticationToken customerAuthentication(UUID customerId) {
        return new UsernamePasswordAuthenticationToken(
                "customer",
                "password",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
    }
}
