package com.mekong.workshop.controller;

import com.mekong.workshop.dto.ServiceBayAvailabilityDTO;
import com.mekong.workshop.dto.TechnicianAvailabilityDTO;
import com.mekong.workshop.service.ResourceAvailabilityService;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ResourceAvailabilityControllerTest {

    private final ResourceAvailabilityService service = mock(ResourceAvailabilityService.class);
    private final ResourceAvailabilityController controller = new ResourceAvailabilityController(service);

    @Test
    void listsServiceBays() {
        List<ServiceBayAvailabilityDTO> expected =
                List.of(new ServiceBayAvailabilityDTO((short) 1, "B-01", true, "AVAILABLE"));
        when(service.getServiceBays(null)).thenReturn(expected);

        assertSame(expected, controller.getServiceBays(null));
        verify(service).getServiceBays(null);
    }

    @Test
    void listsTechnicians() {
        List<TechnicianAvailabilityDTO> expected =
                List.of(new TechnicianAvailabilityDTO(UUID.randomUUID(), "KTV 1", "TECHNICIAN", "BUSY"));
        when(service.getTechnicians(null)).thenReturn(expected);

        assertSame(expected, controller.getTechnicians(null));
        verify(service).getTechnicians(null);
    }
}
