package com.mekong.workshop.service;

import com.mekong.workshop.dto.PartsBackorderRequest;
import com.mekong.workshop.dto.PartsBackorderResponse;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BackorderServiceTest {

    @Test
    void delegatesCreateAndListToPartsClient() {
        PartsClient partsClient = mock(PartsClient.class);
        BackorderService service = new BackorderService(partsClient);
        UUID jobCardId = UUID.randomUUID();
        PartsBackorderRequest request = new PartsBackorderRequest(List.of(), null, null, null, null);
        PartsBackorderResponse expected = mock(PartsBackorderResponse.class);
        when(partsClient.createBackorder(jobCardId, request)).thenReturn(expected);
        when(partsClient.getBackorders(jobCardId)).thenReturn(List.of(expected));

        assertSame(expected, service.create(jobCardId, request));
        assertSame(expected, service.getByJobCard(jobCardId).get(0));
        verify(partsClient).createBackorder(jobCardId, request);
        verify(partsClient).getBackorders(jobCardId);
    }
}
