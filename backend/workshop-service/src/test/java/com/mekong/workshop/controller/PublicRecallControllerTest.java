package com.mekong.workshop.controller;

import com.mekong.workshop.dto.RecallCheckResponse;
import com.mekong.workshop.service.RecallService;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PublicRecallControllerTest {

    private final RecallService recallService = mock(RecallService.class);
    private final PublicRecallController controller = new PublicRecallController(recallService);

    @Test
    void returnsRecallCampaignInformationWithoutLookingUpVehicleOwner() {
        String vin = "RL4BZ3CDX00000001";
        RecallCheckResponse expected = new RecallCheckResponse(vin, true, List.of());
        when(recallService.checkByVin(vin)).thenReturn(expected);

        RecallCheckResponse actual = controller.checkByVin(vin);

        assertEquals(expected, actual);
        verify(recallService).checkByVin(vin);
    }

    @Test
    void acceptsAll50VinSeedCodes() {
        for (int index = 1; index <= 50; index++) {
            String vin = "RL4BZ3CDX" + String.format("%08d", index);
            RecallCheckResponse expected = new RecallCheckResponse(vin, true, List.of());
            when(recallService.checkByVin(vin)).thenReturn(expected);

            assertEquals(expected, controller.checkByVin(vin));
        }
    }
}
