package com.mekong.workshop.service;

import com.mekong.workshop.entity.RecallCampaignEntity;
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

import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;

class RecallCampaignOemSyncTest {
    private static final String BASE_URL = "http://oem.test";
    private final RecallCampaignRepository campaigns = mock(RecallCampaignRepository.class);
    private final RecallCampaignVinRepository campaignVins = mock(RecallCampaignVinRepository.class);
    private final RecallCampaignService service = new RecallCampaignService(campaigns, campaignVins);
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
    void syncCreatesCampaignAndRepeatedSyncAddsNoDuplicateVinsOrResetsCampaignState() {
        String campaignJson = """
                {
                  "campaignId":"RC-SYNC-01",
                  "campaignName":"OEM recall title",
                  "affectedVins":["RL4BZ3CDX00000001","rl4bz3cdx00000002","RL4BZ3CDX00000001"],
                  "requiredPartCode":"OEM-PART-01",
                  "laborHours":1.5
                }
                """;
        server.expect(requestTo(BASE_URL + "/api/v1/oem/recalls"))
                .andRespond(withSuccess(campaignJson, MediaType.APPLICATION_JSON));
        server.expect(requestTo(BASE_URL + "/api/v1/oem/recalls"))
                .andRespond(withSuccess(campaignJson, MediaType.APPLICATION_JSON));

        AtomicReference<RecallCampaignEntity> stored = new AtomicReference<>();
        when(campaigns.findByCampaignCodeIgnoreCase("RC-SYNC-01"))
                .thenAnswer(invocation -> Optional.ofNullable(stored.get()));
        when(campaigns.save(any(RecallCampaignEntity.class))).thenAnswer(invocation -> {
            RecallCampaignEntity campaign = invocation.getArgument(0);
            if (campaign.getId() == null) {
                campaign.setId(UUID.randomUUID());
            }
            stored.set(campaign);
            return campaign;
        });
        when(campaignVins.insertIfAbsent(any(), anyString())).thenReturn(1, 1, 0, 0);
        when(campaignVins.countByCampaignId(any())).thenReturn(2L);

        var first = service.syncOemCampaign();
        assertEquals("ACTIVE", first.campaign().getStatus());
        assertEquals("OEM recall title", first.campaign().getTitle());
        assertEquals("OEM-PART-01", first.campaign().getRequiredPartCode());
        assertEquals(2, first.vinsAdded());
        assertEquals(2, first.totalVins());

        first.campaign().setStatus("PAUSED");
        var replay = service.syncOemCampaign();

        assertSame(first.campaign(), replay.campaign());
        assertEquals("PAUSED", replay.campaign().getStatus());
        assertEquals(0, replay.vinsAdded());
        assertEquals(2, replay.totalVins());
        verify(campaignVins, times(4)).insertIfAbsent(eq(first.campaign().getId()), anyString());
        verify(campaignVins, never()).save(any());
    }

    @Test
    void invalidOemCampaignReturnsBadGatewayWithoutWriting() {
        server.expect(requestTo(BASE_URL + "/api/v1/oem/recalls"))
                .andRespond(withSuccess("""
                        {"campaignId":"RC-BAD","campaignName":"Missing required fields"}
                        """, MediaType.APPLICATION_JSON));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, service::syncOemCampaign);

        assertEquals(HttpStatus.BAD_GATEWAY, exception.getStatusCode());
        verifyNoInteractions(campaigns, campaignVins);
    }

    @Test
    void oemServerErrorReturnsBadGatewayWithoutWriting() {
        server.expect(requestTo(BASE_URL + "/api/v1/oem/recalls"))
                .andRespond(withServerError());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, service::syncOemCampaign);

        assertEquals(HttpStatus.BAD_GATEWAY, exception.getStatusCode());
        verifyNoInteractions(campaigns, campaignVins);
    }
}
