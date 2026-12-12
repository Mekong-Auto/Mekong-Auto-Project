package com.mekong.workshop.controller;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.JobCardIntakeResult;
import com.mekong.workshop.service.JobCardResponseMapper;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.service.JobTaskService;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class JobCardControllerTest {

    private final JobCardService jobCardService = mock(JobCardService.class);
    private final JobCardResponseMapper responseMapper = mock(JobCardResponseMapper.class);
    private final JobTaskService jobTaskService = mock(JobTaskService.class);
    private final JobCardController controller =
            new JobCardController(jobCardService, responseMapper, jobTaskService);

    @Test
    void manualCreateUsesDraftServiceFlow() {
        JobCard card = new JobCard();
        JobCardResponse response = mock(JobCardResponse.class);
        when(jobCardService.createDraft(card, "advisor")).thenReturn(card);
        when(responseMapper.toResponse(card)).thenReturn(response);

        assertSame(response, controller.create(card, advisorAuthentication()));
        verify(jobCardService).createDraft(card, "advisor");
    }

    @Test
    void technicianTasksEndpointDoesNotTreatLiteralPathAsJobCardId() {
        List<JobTask> expected = List.of(new JobTask());
        var technician = technicianAuthentication();
        when(jobTaskService.getByTechnician(null, technician)).thenReturn(expected);

        assertSame(expected, controller.getTechnicianTasks(null, technician));

        verify(jobTaskService).getByTechnician(null, technician);
    }

    @Test
    void appointmentCheckInReturnsCreatedForFirstRequestAndOkForReplay() {
        UUID appointmentId = UUID.randomUUID();
        JobCard card = new JobCard();
        JobCardResponse expected = mock(JobCardResponse.class);
        var authentication = advisorAuthentication();
        when(jobCardService.createFromAppointmentResult(appointmentId, card, authentication))
                .thenReturn(new JobCardIntakeResult(card, true))
                .thenReturn(new JobCardIntakeResult(card, false));
        when(responseMapper.toResponse(card)).thenReturn(expected);

        var first = controller.createFromAppointment(appointmentId, card, authentication);
        var replay = controller.createFromAppointment(appointmentId, card, authentication);

        org.junit.jupiter.api.Assertions.assertEquals(201, first.getStatusCode().value());
        org.junit.jupiter.api.Assertions.assertEquals(200, replay.getStatusCode().value());
        assertSame(expected, first.getBody());
        assertSame(expected, replay.getBody());
    }

    @Test
    void staffCanFilterJobCardsByStatusForForemanQueue() {
        JobCard card = new JobCard();
        card.setStatus("INTAKE");
        List<JobCard> newCards = List.of(card);
        when(jobCardService.getVisibleToStaff(
                org.mockito.ArgumentMatchers.any(org.springframework.security.core.Authentication.class)))
                .thenReturn(newCards);
        when(responseMapper.toResponses(newCards)).thenReturn(List.of());

        controller.getAll(null, "INTAKE", foremanAuthentication());

        verify(jobCardService).getVisibleToStaff(
                org.mockito.ArgumentMatchers.any(org.springframework.security.core.Authentication.class));
        verify(responseMapper).toResponses(newCards);
    }

    @Test
    void customerListIsScopedToTheAuthenticatedCustomer() {
        UUID customerId = UUID.randomUUID();
        List<JobCard> jobCards = List.of(new JobCard());
        List<JobCardResponse> expected = List.of();
        when(jobCardService.getByCustomerId(customerId)).thenReturn(jobCards);
        when(responseMapper.toResponses(jobCards)).thenReturn(expected);

        List<JobCardResponse> actual = controller.getAll(null, customerAuthentication(customerId));

        assertSame(expected, actual);
        verify(jobCardService).getByCustomerId(customerId);
    }

    @Test
    void customerVinSearchIsScopedToTheAuthenticatedCustomer() {
        UUID customerId = UUID.randomUUID();
        List<JobCard> jobCards = List.of(new JobCard());
        List<JobCardResponse> expected = List.of();
        when(jobCardService.getByCustomerIdAndVin(customerId, "RL4BZ3CDX00000001")).thenReturn(jobCards);
        when(responseMapper.toResponses(jobCards)).thenReturn(expected);

        List<JobCardResponse> actual = controller.getAll(
                "RL4BZ3CDX00000001", customerAuthentication(customerId));

        assertSame(expected, actual);
        verify(jobCardService).getByCustomerIdAndVin(customerId, "RL4BZ3CDX00000001");
    }

    @Test
    void checkoutDelegatesToServiceAndReturnsInvoiceDto() {
        UUID jobCardId = UUID.randomUUID();
        InvoiceDTO expected = new InvoiceDTO(
                "SRV-JC-001", jobCardId, UUID.randomUUID(), UUID.randomUUID(),
                java.math.BigDecimal.TEN, java.math.BigDecimal.ONE, java.math.BigDecimal.valueOf(11));
        when(jobCardService.checkout(jobCardId, "advisor")).thenReturn(expected);

        InvoiceDTO actual = controller.checkout(jobCardId, advisorAuthentication());

        assertSame(expected, actual);
        verify(jobCardService).checkout(jobCardId, "advisor");
    }

    @Test
    void cancelDelegatesReasonAndAuthenticatedActor() {
        UUID jobCardId = UUID.randomUUID();
        JobCard cancelled = new JobCard();
        JobCardResponse expected = mock(JobCardResponse.class);
        when(jobCardService.cancel(jobCardId, "Customer request", "advisor")).thenReturn(cancelled);
        when(responseMapper.toResponse(cancelled)).thenReturn(expected);

        JobCardResponse actual = controller.cancel(
                jobCardId, "Customer request", advisorAuthentication());

        assertSame(expected, actual);
        verify(jobCardService).cancel(jobCardId, "Customer request", "advisor");
    }

    @Test
    void handoverDelegatesAuthenticatedActor() {
        UUID jobCardId = UUID.randomUUID();
        JobCard completed = new JobCard();
        JobCardResponse expected = mock(JobCardResponse.class);
        when(jobCardService.handover(jobCardId, "advisor")).thenReturn(completed);
        when(responseMapper.toResponse(completed)).thenReturn(expected);

        JobCardResponse actual = controller.handover(jobCardId, advisorAuthentication());

        assertSame(expected, actual);
        verify(jobCardService).handover(jobCardId, "advisor");
    }

    private UsernamePasswordAuthenticationToken advisorAuthentication() {
        return new UsernamePasswordAuthenticationToken(
                "advisor", "password", List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));
    }

    private UsernamePasswordAuthenticationToken foremanAuthentication() {
        return new UsernamePasswordAuthenticationToken(
                "foreman", "password", List.of(new SimpleGrantedAuthority("ROLE_FOREMAN_QC")));
    }

    private UsernamePasswordAuthenticationToken technicianAuthentication() {
        return new UsernamePasswordAuthenticationToken(
                "tech.staff01", "password", List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));
    }

    private UsernamePasswordAuthenticationToken customerAuthentication(UUID customerId) {
        return new UsernamePasswordAuthenticationToken(
                "customer",
                "password",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
    }
}
