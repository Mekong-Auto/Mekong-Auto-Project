package com.mekong.workshop.controller;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.service.JobTaskService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class JobTaskControllerTest {

    private final JobTaskService jobTaskService = mock(JobTaskService.class);
    private final JobCardService jobCardService = mock(JobCardService.class);
    private final JobTaskController controller = new JobTaskController(jobTaskService, jobCardService);

    @Test
    void customerOwnershipIsCheckedBeforeTasksAreReturned() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);
        jobCard.setCustomerId(customerId);
        when(jobCardService.get(jobCardId, customerId)).thenReturn(jobCard);

        controller.getAll(jobCardId, customerAuthentication(customerId));

        verify(jobCardService).get(jobCardId, customerId);
        verify(jobTaskService).getByJobCard(jobCardId);
    }

    @Test
    void customerCannotReadTasksForAnotherCustomersJobCard() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        when(jobCardService.get(jobCardId, customerId))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found"));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.getAll(jobCardId, customerAuthentication(customerId)));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
        verifyNoInteractions(jobTaskService);
    }

    @Test
    void statusEndpointPassesAuthenticationToTheAuthorizationAwareServiceMethod() {
        UUID jobCardId = UUID.randomUUID();
        UUID taskId = UUID.randomUUID();
        Authentication authentication = new UsernamePasswordAuthenticationToken(
                "tech.staff01", "password",
                List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));
        JobTask updated = new JobTask();
        when(jobTaskService.updateStatus(jobCardId, taskId, "IN_PROGRESS", authentication))
                .thenReturn(updated);

        assertEquals(updated, controller.updateStatus(jobCardId, taskId, "IN_PROGRESS", authentication));

        verify(jobTaskService).updateStatus(jobCardId, taskId, "IN_PROGRESS", authentication);
        verify(jobTaskService, never()).updateStatus(jobCardId, taskId, "IN_PROGRESS");
    }

    private UsernamePasswordAuthenticationToken customerAuthentication(UUID customerId) {
        return new UsernamePasswordAuthenticationToken(
                "customer",
                "password",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
    }
}
