package com.mekong.workshop.service;

import com.mekong.workshop.dto.WarrantyClaimOemSubmissionRequest;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import org.springframework.http.HttpMethod;

class WarrantyClaimOemServiceTest {
    private static final long CLAIM_ID = 77L;
    private static final String BASE_URL = "http://oem.test";

    private final WarrantyClaimRepository claims = mock(WarrantyClaimRepository.class);
    private final CustomerVehicleRepository vehicles = mock(CustomerVehicleRepository.class);
    private final WarrantyPolicyRepository policies = mock(WarrantyPolicyRepository.class);
    private final WarrantyClaimService service = new WarrantyClaimService(
            claims, vehicles, new WarrantyPolicySummaryService(vehicles, policies));
    private MockRestServiceServer server;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        server = MockRestServiceServer.bindTo(builder).build();
        service.setWorkshopOemRestClient(builder.build());
    }

    @AfterEach
    void verifyRequests() {
        server.verify();
    }

    @Test
    void submitsClaimAndPersistsOemApproval() {
        WarrantyClaim claim = claim("SUBMITTED");
        server.expect(requestTo(BASE_URL + "/api/v1/oem/warranty-claims"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().json("""
                        {"vin":"RL4BZ3CDX00000001","issueDescription":"Engine concern",
                         "claimedAmount":4500000,"notes":"Inspection complete"}
                        """))
                .andRespond(withSuccess("""
                        {"claimId":"OEM-CLAIM-1","status":"APPROVED",
                         "approvedAmount":4500000,"message":"Approved by OEM"}
                        """, MediaType.APPLICATION_JSON));
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(claim));
        when(claims.save(claim)).thenReturn(claim);

        WarrantyClaim result = service.submitToOem(CLAIM_ID,
                new WarrantyClaimOemSubmissionRequest(new BigDecimal("4500000"), "Inspection complete"),
                authentication());

        assertEquals("APPROVED", result.getStatus());
        assertEquals("OEM-CLAIM-1", result.getOemRef());
        assertEquals(new BigDecimal("4500000"), result.getApprovedAmount());
        assertNotNull(result.getOemSubmittedAt());
        assertEquals("Approved by OEM", result.getStatusReason());
        verify(claims).save(claim);
    }

    @Test
    void storesOemRejectionWithoutTreatingItAsTransportFailure() {
        WarrantyClaim claim = claim("OPEN");
        server.expect(requestTo(BASE_URL + "/api/v1/oem/warranty-claims"))
                .andRespond(withSuccess("""
                        {"claimId":"OEM-CLAIM-REJECT","status":"REJECTED",
                         "approvedAmount":0,"message":"Not covered"}
                        """, MediaType.APPLICATION_JSON));
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(claim));
        when(claims.save(claim)).thenReturn(claim);

        assertEquals("REJECTED", service.submitToOem(
                CLAIM_ID, null, authentication()).getStatus());
        assertEquals(BigDecimal.ZERO, claim.getApprovedAmount());
    }

    @Test
    void duplicateSubmissionIsRejectedBeforeCallingOem() {
        WarrantyClaim claim = claim("APPROVED");
        claim.setOemRef("OEM-CLAIM-ALREADY-SENT");
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(claim));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.submitToOem(CLAIM_ID, null, authentication()));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("WARRANTY_CLAIM_ALREADY_SUBMITTED_TO_OEM", exception.getCode());
        verify(claims, never()).save(any());
    }

    @Test
    void oemServerErrorFailsClosed() {
        WarrantyClaim downClaim = claim("SUBMITTED");
        server.expect(requestTo(BASE_URL + "/api/v1/oem/warranty-claims"))
                .andRespond(withServerError());
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(downClaim));

        BusinessException down = assertThrows(BusinessException.class,
                () -> service.submitToOem(CLAIM_ID, null, authentication()));
        assertEquals(HttpStatus.BAD_GATEWAY, down.getStatus());
        assertEquals("SUBMITTED", downClaim.getStatus());
        assertNull(downClaim.getOemRef());
        verify(claims, never()).save(any());
    }

    @Test
    void malformedSubmissionResponseFailsClosed() {
        WarrantyClaim malformedClaim = claim("PENDING_APPROVAL");
        server.expect(requestTo(BASE_URL + "/api/v1/oem/warranty-claims"))
                .andRespond(withSuccess("{invalid", MediaType.APPLICATION_JSON));
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(malformedClaim));

        BusinessException malformed = assertThrows(BusinessException.class,
                () -> service.submitToOem(CLAIM_ID, null, authentication()));
        assertEquals(HttpStatus.BAD_GATEWAY, malformed.getStatus());
        assertEquals("PENDING_APPROVAL", malformedClaim.getStatus());
        assertNull(malformedClaim.getOemSubmittedAt());
        verify(claims, never()).save(any());
    }

    @Test
    void paysApprovedOemClaimAndPersistsOffsetTimestampAndPayoutReference() {
        WarrantyClaim claim = claim("APPROVED");
        claim.setOemRef("OEM-CLAIM-9");
        String paidAt = "2026-12-18T10:00:00+07:00";
        server.expect(requestTo(BASE_URL + "/api/v1/oem/warranty-claims/OEM-CLAIM-9/payout"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("""
                        {"claimId":"OEM-CLAIM-9","status":"PAID",
                         "payoutRef":"PAY-OEM-2026-1200","paidAt":"%s","message":"Paid"}
                        """.formatted(paidAt), MediaType.APPLICATION_JSON));
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(claim));
        when(claims.save(claim)).thenReturn(claim);

        WarrantyClaim result = service.payoutFromOem(CLAIM_ID, authentication());

        assertEquals("PAID", result.getStatus());
        assertEquals(OffsetDateTime.parse(paidAt), result.getPaidAt());
        assertTrue(result.getStatusReason().contains("PAY-OEM-2026-1200"));
        assertTrue(result.getStatusReason().contains("Paid"));
        verify(claims).save(claim);
    }

    @Test
    void payoutRequiresApprovedClaimAndOemReference() {
        WarrantyClaim notApproved = claim("PENDING_APPROVAL");
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(notApproved));
        BusinessException invalidState = assertThrows(BusinessException.class,
                () -> service.payoutFromOem(CLAIM_ID, authentication()));
        assertEquals("WARRANTY_CLAIM_INVALID_TRANSITION", invalidState.getCode());

        WarrantyClaim missingRef = claim("APPROVED");
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(missingRef));
        BusinessException notSubmitted = assertThrows(BusinessException.class,
                () -> service.payoutFromOem(CLAIM_ID, authentication()));
        assertEquals("WARRANTY_CLAIM_NOT_SUBMITTED_TO_OEM", notSubmitted.getCode());
        verify(claims, never()).save(any());
    }

    @Test
    void invalidPayoutResponseDoesNotChangeClaim() {
        WarrantyClaim claim = claim("APPROVED");
        claim.setOemRef("OEM-CLAIM-10");
        server.expect(requestTo(BASE_URL + "/api/v1/oem/warranty-claims/OEM-CLAIM-10/payout"))
                .andRespond(withSuccess("""
                        {"claimId":"OEM-CLAIM-10","status":"PAID",
                         "payoutRef":"PAY-1","paidAt":"not-a-time"}
                        """, MediaType.APPLICATION_JSON));
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(claim));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.payoutFromOem(CLAIM_ID, authentication()));

        assertEquals(HttpStatus.BAD_GATEWAY, exception.getStatus());
        assertEquals("APPROVED", claim.getStatus());
        assertNull(claim.getPaidAt());
        verify(claims, never()).save(any());
    }

    @Test
    void payoutOemServerErrorDoesNotChangeClaim() {
        WarrantyClaim claim = claim("APPROVED");
        claim.setOemRef("OEM-CLAIM-11");
        server.expect(requestTo(BASE_URL + "/api/v1/oem/warranty-claims/OEM-CLAIM-11/payout"))
                .andRespond(withServerError());
        when(claims.findByIdForUpdate(CLAIM_ID)).thenReturn(Optional.of(claim));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.payoutFromOem(CLAIM_ID, authentication()));

        assertEquals(HttpStatus.BAD_GATEWAY, exception.getStatus());
        assertEquals("APPROVED", claim.getStatus());
        assertNull(claim.getPaidAt());
        verify(claims, never()).save(any());
    }

    private WarrantyClaim claim(String status) {
        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(CLAIM_ID);
        claim.setVin("RL4BZ3CDX00000001");
        claim.setIssueDescription("Engine concern");
        claim.setStatus(status);
        return claim;
    }

    private UsernamePasswordAuthenticationToken authentication() {
        return new UsernamePasswordAuthenticationToken("warranty.user", "password",
                java.util.List.of(new SimpleGrantedAuthority("ROLE_WARRANTY_SPECIALIST")));
    }
}
