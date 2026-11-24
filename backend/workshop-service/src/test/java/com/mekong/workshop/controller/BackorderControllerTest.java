package com.mekong.workshop.controller;

import com.mekong.workshop.dto.PartsBackorderRequest;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.service.BackorderService;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BackorderControllerTest {

    @Test
    void delegatesCreateAndList() {
        BackorderService service = mock(BackorderService.class);
        BackorderController controller = new BackorderController(service);
        UUID jobCardId = UUID.randomUUID();
        PartsBackorderRequest request = new PartsBackorderRequest(List.of(), null, null, null, null);
        PartsBackorderResponse expected = mock(PartsBackorderResponse.class);
        when(service.create(jobCardId, request)).thenReturn(expected);
        when(service.getByJobCard(jobCardId)).thenReturn(List.of(expected));

        assertSame(expected, controller.create(jobCardId, request));
        assertSame(expected, controller.getByJobCard(jobCardId).get(0));
        verify(service).create(jobCardId, request);
        verify(service).getByJobCard(jobCardId);
    }
}
