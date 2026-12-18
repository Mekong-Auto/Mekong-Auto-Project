package com.mekong.workshop.service;

import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyPolicy;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class WarrantyClaimServiceTest {

    private final WarrantyClaimRepository claimRepository = mock(WarrantyClaimRepository.class);
    private final CustomerVehicleRepository vehicleRepository = mock(CustomerVehicleRepository.class);
    private final WarrantyPolicyRepository policyRepository = mock(WarrantyPolicyRepository.class);
    private final WarrantyPolicySummaryService policySummary =
            new WarrantyPolicySummaryService(vehicleRepository, policyRepository);
    private final WarrantyClaimService service =
            new WarrantyClaimService(claimRepository, vehicleRepository, policySummary);

    @Test
    void customerCanCreateClaimForTheirVehicle() {
        UUID customerId = UUID.randomUUID();
        WarrantyClaim claim = claim();
        claim.setId(123L);
        claim.setStatus("APPROVED");
        claim.setJobCardId(UUID.randomUUID());
        claim.setStatusUpdatedBy("client-supplied-actor");
        claim.setStatusUpdatedAt(java.time.LocalDateTime.now());
        claim.setStatusReason("client-supplied-audit");
        when(vehicleRepository.findById(claim.getVin())).thenReturn(Optional.of(vehicle(customerId)));
        when(claimRepository.save(claim)).thenReturn(claim);

        WarrantyClaim created = service.create(claim, customerId);

        assertEquals("SUBMITTED", created.getStatus());
        assertNull(created.getId());
        assertNull(created.getJobCardId());
        assertNull(created.getStatusUpdatedBy());
        assertNull(created.getStatusUpdatedAt());
        assertNull(created.getStatusReason());
        verify(claimRepository).save(claim);
    }

    @Test
    void customerCannotCreateClaimForAnotherCustomersVehicle() {
        WarrantyClaim claim = claim();
        when(vehicleRepository.findById(claim.getVin())).thenReturn(Optional.of(vehicle(UUID.randomUUID())));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> service.create(claim, UUID.randomUUID()));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
        assertEquals("VEHICLE_NOT_FOUND", ((BusinessException) exception).getCode());
        verify(claimRepository, never()).save(any());
    }

    @Test
    void customerCannotFilterClaimsByAnotherCustomersVin() {
        String otherVin = "RL4BZ3CDX00000002";
        when(vehicleRepository.findById(otherVin)).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> service.getVisibleClaims(otherVin, UUID.randomUUID()));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
        verifyNoInteractions(claimRepository);
    }

    @Test
    void customerClaimListIsLimitedToTheirVehicles() {
        UUID customerId = UUID.randomUUID();
        CustomerVehicle vehicle = vehicle(customerId);
        when(vehicleRepository.findByCustomerId(customerId)).thenReturn(List.of(vehicle));
        when(claimRepository.findByVinIn(List.of(vehicle.getVin()))).thenReturn(List.of(claim()));

        List<WarrantyClaim> claims = service.getVisibleClaims(null, customerId);

        assertEquals(1, claims.size());
        verify(claimRepository).findByVinIn(List.of(vehicle.getVin()));
        verify(claimRepository, never()).findAll();
    }

    @Test
    void expiredWarrantyReturnsCodedUnprocessableError() {
        UUID customerId = UUID.randomUUID();
        WarrantyClaim claim = claim();
        CustomerVehicle vehicle = vehicle(customerId);
        vehicle.setWarrantyEndDate(LocalDate.now().minusDays(1));
        when(vehicleRepository.findById(claim.getVin())).thenReturn(Optional.of(vehicle));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.create(claim, customerId));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatusCode());
        assertEquals("WARRANTY_EXPIRED", exception.getCode());
        verify(claimRepository, never()).save(any());
    }

    @Test
    void activeModelPolicyOverridesVehicleWarrantyFallbackForClaimEligibility() {
        UUID customerId = UUID.randomUUID();
        WarrantyClaim claim = claim();
        CustomerVehicle vehicle = vehicle(customerId);
        vehicle.setModelCode("MODEL-X");
        vehicle.setDeliveredAt(LocalDate.now().minusMonths(6));
        vehicle.setWarrantyEndDate(LocalDate.now().minusDays(1));
        vehicle.setCurrentMileage(12000);
        WarrantyPolicy policy = new WarrantyPolicy();
        policy.setModelCode("MODEL-X");
        policy.setWarrantyMonths(24);
        policy.setWarrantyKmLimit(50000);
        when(vehicleRepository.findById(claim.getVin())).thenReturn(Optional.of(vehicle));
        when(policyRepository.findByModelCodeIgnoreCaseAndActiveTrue("MODEL-X"))
                .thenReturn(Optional.of(policy));
        when(claimRepository.save(claim)).thenReturn(claim);

        assertEquals("SUBMITTED", service.create(claim, customerId).getStatus());
        verify(claimRepository).save(claim);
    }

    @Test
    void invalidClaimVinReturnsCodedBadRequest() {
        WarrantyClaim claim = claim();
        claim.setVin("I2345678901234567");

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.create(claim, UUID.randomUUID()));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertEquals("INVALID_VIN_FORMAT", exception.getCode());
        verifyNoInteractions(vehicleRepository, claimRepository);
    }

    @Test
    void serviceAdvisorCannotApproveClaim() {
        WarrantyClaim pending = claim();
        pending.setId(123L);
        pending.setStatus("PENDING_APPROVAL");
        when(claimRepository.findByIdForUpdate(123L)).thenReturn(Optional.of(pending));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.updateStatus(123L, "APPROVED", null, authentication("SERVICE_ADVISOR")));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatus());
        assertEquals("WARRANTY_CLAIM_DECISION_FORBIDDEN", exception.getCode());
        verify(claimRepository, never()).save(any());
    }

    @Test
    void warrantySpecialistCanApprovePendingClaimAndStatusChangeIsAudited() {
        WarrantyClaim pending = claim();
        pending.setId(123L);
        pending.setStatus("PENDING_APPROVAL");
        when(claimRepository.findByIdForUpdate(123L)).thenReturn(Optional.of(pending));
        when(claimRepository.save(pending)).thenReturn(pending);

        WarrantyClaim approved = service.updateStatus(
                123L, " approved ", null, authentication("WARRANTY_SPECIALIST"));

        assertEquals("APPROVED", approved.getStatus());
        assertEquals("warranty.user", approved.getStatusUpdatedBy());
        assertNotNull(approved.getStatusUpdatedAt());
        verify(claimRepository).save(pending);
    }

    @Test
    void managementRolesCanApprovePendingClaims() {
        long claimId = 200L;
        for (String role : List.of(
                "WARRANTY_SPECIALIST", "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM")) {
            WarrantyClaim pending = claim();
            pending.setId(claimId);
            pending.setStatus("PENDING_APPROVAL");
            when(claimRepository.findByIdForUpdate(claimId)).thenReturn(Optional.of(pending));
            when(claimRepository.save(pending)).thenReturn(pending);

            WarrantyClaim approved = service.updateStatus(
                    claimId, "APPROVED", null, authentication(role));

            assertEquals("APPROVED", approved.getStatus());
            verify(claimRepository).save(pending);
            claimId++;
        }
    }

    @Test
    void decisionRoleIsHonoredWhenAuthenticationHasMultipleRoles() {
        WarrantyClaim pending = claim();
        pending.setId(300L);
        pending.setStatus("PENDING_APPROVAL");
        when(claimRepository.findByIdForUpdate(300L)).thenReturn(Optional.of(pending));
        when(claimRepository.save(pending)).thenReturn(pending);

        WarrantyClaim approved = service.updateStatus(
                300L, "APPROVED", null, authentication("SERVICE_ADVISOR", "GENERAL_MANAGER"));

        assertEquals("APPROVED", approved.getStatus());
        verify(claimRepository).save(pending);
    }

    @Test
    void rejectionRequiresReasonAndInvalidTransitionsAreRejected() {
        WarrantyClaim pending = claim();
        pending.setId(123L);
        pending.setStatus("PENDING_APPROVAL");
        when(claimRepository.findByIdForUpdate(123L)).thenReturn(Optional.of(pending));
        var specialist = authentication("WARRANTY_SPECIALIST");

        BusinessException missingReason = assertThrows(BusinessException.class,
                () -> service.updateStatus(123L, "REJECTED", " ", specialist));
        assertEquals("WARRANTY_CLAIM_REJECTION_REASON_REQUIRED", missingReason.getCode());

        BusinessException invalidTransition = assertThrows(BusinessException.class,
                () -> service.updateStatus(123L, "OPEN", null, specialist));
        assertEquals("WARRANTY_CLAIM_INVALID_TRANSITION", invalidTransition.getCode());
        verify(claimRepository, never()).save(any());
    }

    @Test
    void legacyPaidClaimCanCloseAndApprovedClaimCanEnterPaid() {
        WarrantyClaim approved = claim();
        approved.setId(401L);
        approved.setStatus("APPROVED");
        when(claimRepository.findByIdForUpdate(401L)).thenReturn(Optional.of(approved));
        when(claimRepository.save(approved)).thenReturn(approved);

        WarrantyClaim markedPaid = service.updateStatus(
                401L, "PAID", null, authentication("WARRANTY_SPECIALIST"));
        assertEquals("PAID", markedPaid.getStatus());
        assertNotNull(markedPaid.getPaidAt());
        assertEquals(ZoneOffset.ofHours(7), markedPaid.getPaidAt().getOffset());

        WarrantyClaim paid = claim();
        paid.setId(402L);
        paid.setStatus("PAID");
        when(claimRepository.findByIdForUpdate(402L)).thenReturn(Optional.of(paid));
        when(claimRepository.save(paid)).thenReturn(paid);

        assertEquals("CLOSED", service.updateStatus(
                402L, "CLOSED", null, authentication("WARRANTY_SPECIALIST")).getStatus());
    }

    @Test
    void visibleClaimResponsesExposeOemSettlementAndHandleLegacyPaidRows() {
        WarrantyClaim settled = claim();
        settled.setId(501L);
        settled.setStatus("PAID");
        settled.setOemRef("OEM-CLAIM-501");
        settled.setApprovedAmount(new BigDecimal("4500000.00"));
        settled.setPaidAt(OffsetDateTime.parse("2026-12-18T10:00:00+07:00"));
        WarrantyClaim legacyPaid = claim();
        legacyPaid.setId(502L);
        legacyPaid.setStatus("PAID");
        when(claimRepository.findAll()).thenReturn(List.of(settled, legacyPaid));
        when(vehicleRepository.findByVinIn(anyList())).thenReturn(List.of());

        List<com.mekong.workshop.dto.WarrantyClaimResponseDTO> responses =
                service.getVisibleClaimResponses(null, null);

        assertEquals("OEM-CLAIM-501", responses.get(0).oemRef());
        assertEquals(new BigDecimal("4500000.00"), responses.get(0).approvedAmount());
        assertEquals(settled.getPaidAt(), responses.get(0).paidAt());
        assertNull(responses.get(1).oemRef());
        assertNull(responses.get(1).approvedAmount());
        assertNull(responses.get(1).paidAt());
    }

    @Test
    void serviceAdvisorCannotMarkWarrantyClaimPaid() {
        WarrantyClaim approved = claim();
        approved.setId(403L);
        approved.setStatus("APPROVED");
        when(claimRepository.findByIdForUpdate(403L)).thenReturn(Optional.of(approved));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.updateStatus(403L, "PAID", null, authentication("SERVICE_ADVISOR")));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatus());
        assertEquals("WARRANTY_CLAIM_DECISION_FORBIDDEN", exception.getCode());
        verify(claimRepository, never()).save(any());
    }

    private WarrantyClaim claim() {
        WarrantyClaim claim = new WarrantyClaim();
        claim.setVin("RL4BZ3CDX00000001");
        claim.setIssueDescription("Test issue");
        return claim;
    }

    private CustomerVehicle vehicle(UUID customerId) {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin("RL4BZ3CDX00000001");
        vehicle.setCustomerId(customerId);
        vehicle.setWarrantyEndDate(LocalDate.now().plusMonths(1));
        return vehicle;
    }

    private UsernamePasswordAuthenticationToken authentication(String... roles) {
        return new UsernamePasswordAuthenticationToken("warranty.user", "password",
                java.util.Arrays.stream(roles)
                        .map(role -> new SimpleGrantedAuthority("ROLE_" + role))
                        .toList());
    }
}
