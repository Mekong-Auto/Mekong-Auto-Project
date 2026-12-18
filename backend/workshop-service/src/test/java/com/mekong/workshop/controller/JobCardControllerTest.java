package com.mekong.workshop.controller;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardChangeLog;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.dto.JobCardChangeLogDTO;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.JobCardListResponse;
import com.mekong.workshop.dto.TechnicianTaskListResponse;
import com.mekong.workshop.dto.JobCardIntakeResult;
import com.mekong.workshop.dto.JobCardDispatchRequest;
import com.mekong.workshop.dto.JobCardDispatchResponse;
import com.mekong.workshop.dto.InspectionSelectionRequest;
import com.mekong.workshop.service.JobCardResponseMapper;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.service.JobTaskService;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.List;
import java.util.UUID;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertEquals;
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
        List<TechnicianTaskListResponse> expected = List.of(mock(TechnicianTaskListResponse.class));
        var technician = technicianAuthentication();
        when(jobTaskService.getTechnicianTasksForList(
                null, null, null, null, false, false, PageRequest.of(0, 50), technician))
                .thenReturn(new PageImpl<>(expected, PageRequest.of(0, 50), 1));
        MockHttpServletResponse response = new MockHttpServletResponse();

        assertEquals(expected, controller.getTechnicianTasks(
                null, null, null, null, false, false, 0, 50, technician, response));

        verify(jobTaskService).getTechnicianTasksForList(
                null, null, null, null, false, false, PageRequest.of(0, 50), technician);
        assertEquals("1", response.getHeader("X-Total-Count"));
        assertEquals("0", response.getHeader("X-Page"));
    }

    @Test
    void dispatchEndpointPassesTheRequestContractAndAuthenticatedActor() {
        UUID jobCardId = UUID.randomUUID();
        JobCardDispatchRequest request = new JobCardDispatchRequest(
                (short) 6, UUID.randomUUID(), UUID.randomUUID());
        JobCardDispatchResponse expected = new JobCardDispatchResponse(
                jobCardId, (short) 6, "BAY-06", request.leadTechnicianId(), "KTV chính",
                request.helperTechnicianId(), "KTV phụ", 2, List.of());
        var authentication = foremanAuthentication();
        when(jobCardService.dispatch(jobCardId, request, "foreman")).thenReturn(expected);

        assertSame(expected, controller.dispatch(jobCardId, request, authentication));
        verify(jobCardService).dispatch(jobCardId, request, "foreman");
    }

    @Test
    void inspectionSelectionPatchMapsTheUpdatedJobCardResponse() {
        UUID jobCardId = UUID.randomUUID();
        InspectionSelectionRequest request =
                new InspectionSelectionRequest("GENERAL", List.of("ENGINE"));
        JobCard card = new JobCard();
        JobCardResponse expected = mock(JobCardResponse.class);
        when(jobCardService.updateInspectionSelection(jobCardId, request, "advisor")).thenReturn(card);
        when(responseMapper.toResponse(card)).thenReturn(expected);

        assertSame(expected, controller.updateInspectionSelection(
                jobCardId, request, advisorAuthentication()));
        verify(jobCardService).updateInspectionSelection(jobCardId, request, "advisor");
        verify(responseMapper).toResponse(card);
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
        PageImpl<JobCard> newCards = new PageImpl<>(List.of(card), PageRequest.of(0, 50), 1);
        PageImpl<JobCardListResponse> responsePage =
                new PageImpl<>(List.of(mock(JobCardListResponse.class)), PageRequest.of(0, 50), 1);
        var authentication = foremanAuthentication();
        when(jobCardService.getVisibleForList(authentication, null, "INTAKE",
                null, null, false, PageRequest.of(0, 50))).thenReturn(newCards);
        when(responseMapper.toListResponses(newCards)).thenReturn(responsePage);
        MockHttpServletResponse response = new MockHttpServletResponse();

        assertEquals(responsePage.getContent(), controller.getAll(
                null, "INTAKE", null, null, false, 0, 50, authentication, response));

        verify(jobCardService).getVisibleForList(authentication, null, "INTAKE",
                null, null, false, PageRequest.of(0, 50));
        verify(responseMapper).toListResponses(newCards);
        assertEquals("1", response.getHeader("X-Total-Count"));
    }

    @Test
    void customerListIsScopedToTheAuthenticatedCustomer() {
        UUID customerId = UUID.randomUUID();
        var authentication = customerAuthentication(customerId);
        PageImpl<JobCard> jobCards = new PageImpl<>(List.of(new JobCard()), PageRequest.of(0, 50), 1);
        PageImpl<JobCardListResponse> expected =
                new PageImpl<>(List.of(mock(JobCardListResponse.class)), PageRequest.of(0, 50), 1);
        when(jobCardService.getVisibleForList(authentication, null, null,
                null, null, false, PageRequest.of(0, 50))).thenReturn(jobCards);
        when(responseMapper.toListResponses(jobCards)).thenReturn(expected);

        assertEquals(expected.getContent(), controller.getAll(
                null, null, null, null, false, 0, 50, authentication, new MockHttpServletResponse()));
        verify(jobCardService).getVisibleForList(authentication, null, null,
                null, null, false, PageRequest.of(0, 50));
    }

    @Test
    void customerVinSearchIsScopedToTheAuthenticatedCustomer() {
        UUID customerId = UUID.randomUUID();
        var authentication = customerAuthentication(customerId);
        PageImpl<JobCard> jobCards = new PageImpl<>(List.of(new JobCard()), PageRequest.of(0, 50), 1);
        PageImpl<JobCardListResponse> expected =
                new PageImpl<>(List.of(mock(JobCardListResponse.class)), PageRequest.of(0, 50), 1);
        when(jobCardService.getVisibleForList(authentication, "RL4BZ3CDX00000001", null,
                null, null, false, PageRequest.of(0, 50))).thenReturn(jobCards);
        when(responseMapper.toListResponses(jobCards)).thenReturn(expected);

        assertEquals(expected.getContent(), controller.getAll(
                "RL4BZ3CDX00000001", null, null, null, false, 0, 50,
                authentication, new MockHttpServletResponse()));
        verify(jobCardService).getVisibleForList(authentication, "RL4BZ3CDX00000001", null,
                null, null, false, PageRequest.of(0, 50));
    }

    @Test
    void changeLogsAreMappedToEnrichedDtos() {
        UUID jobCardId = UUID.randomUUID();
        var authentication = advisorAuthentication();
        List<JobCardChangeLog> logs = List.of(mock(JobCardChangeLog.class));
        List<JobCardChangeLogDTO> expected = List.of(mock(JobCardChangeLogDTO.class));
        when(jobCardService.getChangeLogs(jobCardId, null, authentication)).thenReturn(logs);
        when(responseMapper.toChangeLogResponses(logs)).thenReturn(expected);

        assertEquals(expected, controller.getChangeLogs(jobCardId, authentication));

        verify(jobCardService).getChangeLogs(jobCardId, null, authentication);
        verify(responseMapper).toChangeLogResponses(logs);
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
    void invoiceReadEndpointReturnsCheckedOutInvoice() {
        UUID jobCardId = UUID.randomUUID();
        InvoiceDTO expected = new InvoiceDTO(
                "SRV-JC-002", jobCardId, UUID.randomUUID(), UUID.randomUUID(),
                java.math.BigDecimal.TEN, java.math.BigDecimal.ONE, java.math.BigDecimal.valueOf(11));
        when(jobCardService.getInvoice(jobCardId)).thenReturn(expected);
        MockHttpServletResponse response = new MockHttpServletResponse();
        var advisor = advisorAuthentication();

        assertSame(expected, controller.getInvoice(jobCardId, advisor, response));
        verify(jobCardService).getVisibleToStaff(jobCardId, advisor);
        verify(jobCardService).getInvoice(jobCardId);
        assertEquals("no-store", response.getHeader("Cache-Control"));
    }

    @Test
    void customerInvoiceReadChecksJobCardOwnershipBeforeReturningInvoice() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        InvoiceDTO expected = new InvoiceDTO(
                "SRV-JC-003", jobCardId, UUID.randomUUID(), customerId,
                java.math.BigDecimal.TEN, java.math.BigDecimal.ONE, java.math.BigDecimal.valueOf(11));
        var customer = customerAuthentication(customerId);
        when(jobCardService.getInvoice(jobCardId)).thenReturn(expected);

        assertSame(expected, controller.getInvoice(jobCardId, customer, new MockHttpServletResponse()));

        verify(jobCardService).get(jobCardId, customerId);
        verify(jobCardService).getInvoice(jobCardId);
        verify(jobCardService, org.mockito.Mockito.never()).getVisibleToStaff(jobCardId, customer);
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
