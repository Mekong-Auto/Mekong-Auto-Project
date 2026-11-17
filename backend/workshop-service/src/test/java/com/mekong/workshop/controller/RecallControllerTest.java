package com.mekong.workshop.controller;

import com.mekong.workshop.dto.RecallCheckResponse;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.service.RecallService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RecallControllerTest {

    private final RecallService recallService = mock(RecallService.class);
    private final CustomerVehicleRepository customerVehicleRepository = mock(CustomerVehicleRepository.class);
    private final RecallController controller = new RecallController(recallService, customerVehicleRepository);

    @Test
    void customerCanCheckRecallForTheirVehicle() {
        UUID customerId = UUID.randomUUID();
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin("RL4BZ3CDX00000001");
        vehicle.setCustomerId(customerId);
        RecallCheckResponse expected = new RecallCheckResponse("RL4BZ3CDX00000001", true, List.of());
        when(customerVehicleRepository.findById("RL4BZ3CDX00000001")).thenReturn(Optional.of(vehicle));
        when(recallService.checkByVin("RL4BZ3CDX00000001")).thenReturn(expected);

        RecallCheckResponse actual = controller.checkByVin(
                "RL4BZ3CDX00000001", customerAuthentication(customerId));

        assertEquals(expected, actual);
        verify(recallService).checkByVin("RL4BZ3CDX00000001");
    }

    @Test
    void customerCannotCheckAnotherCustomersVehicle() {
        UUID customerId = UUID.randomUUID();
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin("RL4BZ3CDX00000001");
        vehicle.setCustomerId(UUID.randomUUID());
        when(customerVehicleRepository.findById("RL4BZ3CDX00000001")).thenReturn(Optional.of(vehicle));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.checkByVin("RL4BZ3CDX00000001", customerAuthentication(customerId)));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
        verify(recallService, never()).checkByVin("RL4BZ3CDX00000001");
    }

    @Test
    void advisorCanCheckVinWithoutCustomerOwnershipLookup() {
        var advisor = new UsernamePasswordAuthenticationToken(
                "advisor", "password", List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));
        when(recallService.checkByVin("RL4BZ3CDX00000001"))
                .thenReturn(new RecallCheckResponse("RL4BZ3CDX00000001", false, List.of()));

        assertDoesNotThrow(() -> controller.checkByVin("RL4BZ3CDX00000001", advisor));

        verify(customerVehicleRepository, never()).findById("RL4BZ3CDX00000001");
    }

    @Test
    void invalidVinIsRejectedBeforeCustomerLookup() {
        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.checkByVin("bad", customerAuthentication(UUID.randomUUID())));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        verify(customerVehicleRepository, never()).findById("BAD");
    }

    private UsernamePasswordAuthenticationToken customerAuthentication(UUID customerId) {
        return new UsernamePasswordAuthenticationToken(
                "customer",
                "password",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
    }
}
