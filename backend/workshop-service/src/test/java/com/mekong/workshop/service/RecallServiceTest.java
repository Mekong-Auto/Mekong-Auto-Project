package com.mekong.workshop.service;

import com.mekong.workshop.dto.RecallCheckResponse;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import java.util.List;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class RecallServiceTest {

    private MockRestServiceServer mockServer;
    private RecallService recallService;
    private final RecallCampaignRepository campaigns = mock(RecallCampaignRepository.class);
    private final RecallCampaignVinRepository campaignVins = mock(RecallCampaignVinRepository.class);

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://oem.test");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        recallService = new RecallService(builder.build(), campaigns, campaignVins);
    }

    @AfterEach
    void verifyRequests() {
        mockServer.verify();
    }

    @Test
    void matchingVinReturnsCampaignDetails() {
        mockServer.expect(requestTo("http://oem.test/api/v1/oem/recalls"))
                .andRespond(withSuccess(campaignJson(), MediaType.APPLICATION_JSON));

        RecallCheckResponse response = recallService.checkByVin(" rl4bz3cdx00000001 ");

        assertTrue(response.recallFound());
        assertEquals("RL4BZ3CDX00000001", response.vin());
        assertEquals("RC-2026-TAKATA-01", response.campaigns().get(0).campaignId());
        assertEquals("AIRBAG-MODULE-01", response.campaigns().get(0).requiredPartCode());
        assertEquals("NOT_STARTED", response.campaigns().get(0).completionStatus());
    }

    @Test
    void unaffectedVinReturnsNoCampaigns() {
        mockServer.expect(requestTo("http://oem.test/api/v1/oem/recalls"))
                .andRespond(withSuccess(campaignJson(), MediaType.APPLICATION_JSON));

        RecallCheckResponse response = recallService.checkByVin("RL4BZ3CDX00000002");

        assertFalse(response.recallFound());
        assertTrue(response.campaigns().isEmpty());
    }

    @Test
    void invalidVinIsRejectedWithoutCallingOem() {
        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> recallService.checkByVin("bad-vin"));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
    }

    @Test
    void oemFailureIsReportedAsBadGateway() {
        mockServer.expect(requestTo("http://oem.test/api/v1/oem/recalls"))
                .andRespond(withServerError());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> recallService.checkByVin("RL4BZ3CDX00000001"));

        assertEquals(HttpStatus.BAD_GATEWAY, exception.getStatusCode());
    }

    @Test
    void malformedOemResponseIsReportedAsBadGateway() {
        mockServer.expect(requestTo("http://oem.test/api/v1/oem/recalls"))
                .andRespond(withSuccess("""
                        {"campaignId":"RC-1","campaignName":"Campaign","affectedVins":[]}
                        """, MediaType.APPLICATION_JSON));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> recallService.checkByVin("RL4BZ3CDX00000001"));

        assertEquals(HttpStatus.BAD_GATEWAY, exception.getStatusCode());
    }

    @Test
    void internalCampaignReplacesDuplicateOemCampaignCaseInsensitively() {
        UUID campaignId = UUID.randomUUID();
        RecallCampaignEntity internal = new RecallCampaignEntity();
        internal.setId(campaignId);
        internal.setCampaignCode("rc-2026-takata-01");
        internal.setTitle("Internal recall title");
        internal.setRequiredPartCode("INTERNAL-PART");
        internal.setLaborHours(new java.math.BigDecimal("2.00"));
        internal.setStatus("ACTIVE");
        RecallCampaignVin vin = new RecallCampaignVin();
        vin.setCampaignId(campaignId);
        vin.setVin("RL4BZ3CDX00000001");
        vin.setCompletionStatus("IN_PROGRESS");
        when(campaigns.findByStatus("ACTIVE")).thenReturn(List.of(internal));
        when(campaignVins.findByVinAndResolvedFalseAndCampaignIdIn(
                "RL4BZ3CDX00000001", List.of(campaignId))).thenReturn(List.of(vin));
        mockServer.expect(requestTo("http://oem.test/api/v1/oem/recalls"))
                .andRespond(withSuccess(campaignJson(), MediaType.APPLICATION_JSON));

        RecallCheckResponse response = recallService.checkByVin("RL4BZ3CDX00000001");

        assertEquals(1, response.campaigns().size());
        assertEquals("Internal recall title", response.campaigns().get(0).campaignName());
        assertEquals("INTERNAL-PART", response.campaigns().get(0).requiredPartCode());
        assertEquals("IN_PROGRESS", response.campaigns().get(0).completionStatus());
    }

    @Test
    void resolvedInternalRecallExcludesMatchingOemCampaignSoHasRecallIsFalse() {
        UUID activeCampaignId = UUID.randomUUID();
        RecallCampaignEntity activeCampaign = new RecallCampaignEntity();
        activeCampaign.setId(activeCampaignId);
        activeCampaign.setCampaignCode("RC-2026-TAKATA-01");
        activeCampaign.setTitle("Airbag replacement");
        activeCampaign.setStatus("ACTIVE");

        RecallCampaignVin resolvedVin = new RecallCampaignVin();
        resolvedVin.setCampaignId(activeCampaignId);
        resolvedVin.setVin("RL4BZ3CDX00000001");
        resolvedVin.setResolved(true);
        resolvedVin.setCompletionStatus("COMPLETED");

        when(campaigns.findByStatus("ACTIVE")).thenReturn(List.of(activeCampaign));
        when(campaignVins.findByVinAndResolvedFalseAndCampaignIdIn(
                "RL4BZ3CDX00000001", List.of(activeCampaignId))).thenReturn(List.of());
        when(campaignVins.findByVin("RL4BZ3CDX00000001")).thenReturn(List.of(resolvedVin));
        mockServer.expect(requestTo("http://oem.test/api/v1/oem/recalls"))
                .andRespond(withSuccess(campaignJson(), MediaType.APPLICATION_JSON));

        RecallCheckResponse response = recallService.checkByVin("RL4BZ3CDX00000001");

        assertFalse(response.recallFound());
        assertTrue(response.campaigns().isEmpty());
    }

    @Test
    void resolvedClosedInternalCampaignAlsoExcludesMatchingOemCampaign() {
        UUID closedCampaignId = UUID.randomUUID();
        RecallCampaignEntity closedCampaign = new RecallCampaignEntity();
        closedCampaign.setId(closedCampaignId);
        closedCampaign.setCampaignCode("RC-2026-TAKATA-01");
        closedCampaign.setStatus("CLOSED");

        RecallCampaignVin resolvedVin = new RecallCampaignVin();
        resolvedVin.setCampaignId(closedCampaignId);
        resolvedVin.setVin("RL4BZ3CDX00000001");
        resolvedVin.setResolved(true);
        resolvedVin.setCompletionStatus("COMPLETED");

        when(campaigns.findByStatus("ACTIVE")).thenReturn(List.of());
        when(campaignVins.findByVin("RL4BZ3CDX00000001")).thenReturn(List.of(resolvedVin));
        when(campaigns.findAllById(java.util.Set.of(closedCampaignId))).thenReturn(List.of(closedCampaign));
        mockServer.expect(requestTo("http://oem.test/api/v1/oem/recalls"))
                .andRespond(withSuccess(campaignJson(), MediaType.APPLICATION_JSON));

        RecallCheckResponse response = recallService.checkByVin("RL4BZ3CDX00000001");

        assertFalse(response.recallFound());
        assertTrue(response.campaigns().isEmpty());
    }

    private String campaignJson() {
        return """
                {
                  "campaignId": "RC-2026-TAKATA-01",
                  "campaignName": "Airbag replacement",
                  "affectedVins": ["RL4BZ3CDX00000001"],
                  "requiredPartCode": "AIRBAG-MODULE-01",
                  "laborHours": 1.5
                }
                """;
    }
}
