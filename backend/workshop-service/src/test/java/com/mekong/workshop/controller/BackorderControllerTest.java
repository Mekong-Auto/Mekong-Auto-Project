package com.mekong.workshop.controller;

import com.mekong.workshop.dto.PartsBackorderRequest;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.service.BackorderService;
import com.mekong.workshop.service.JobCardService;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verifyNoInteractions;

class BackorderControllerTest {

    @Test
    void delegatesCreateAndList() {
        BackorderService service = mock(BackorderService.class);
        BackorderController controller = new BackorderController(service, mock(JobCardService.class));
        UUID jobCardId = UUID.randomUUID();
        PartsBackorderRequest request = new PartsBackorderRequest(List.of(), null, null, null, null);
        PartsBackorderResponse expected = mock(PartsBackorderResponse.class);
        when(service.create(jobCardId, request)).thenReturn(expected);
        when(service.getByJobCard(jobCardId)).thenReturn(List.of(expected));

        assertSame(expected, controller.create(jobCardId, request));
        assertSame(expected, controller.getByJobCard(jobCardId, staffAuthentication()).get(0));
        verify(service).create(jobCardId, request);
        verify(service).getByJobCard(jobCardId);
    }

    @Test
    void customerBackorderReadRequiresOwnershipOfTheJobCard() {
        BackorderService service = mock(BackorderService.class);
        JobCardService jobCards = mock(JobCardService.class);
        BackorderController controller = new BackorderController(service, jobCards);
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        var authentication = new UsernamePasswordAuthenticationToken("customer", "token", List.of(
                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
        when(jobCards.get(jobCardId, customerId)).thenThrow(
                new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND));

        assertThrows(ResponseStatusException.class, () -> controller.getByJobCard(jobCardId, authentication));

        verify(jobCards).get(jobCardId, customerId);
        verifyNoInteractions(service);
    }

    private UsernamePasswordAuthenticationToken staffAuthentication() {
        return new UsernamePasswordAuthenticationToken("advisor", "token",
                List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));
    }
}
