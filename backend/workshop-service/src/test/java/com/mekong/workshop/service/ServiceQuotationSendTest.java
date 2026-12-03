package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

class ServiceQuotationSendTest {

    private final ServiceQuotationRepository quotationRepository = mock(ServiceQuotationRepository.class);
    private final PartsClient partsClient = mock(PartsClient.class);
    private final ServiceQuotationService service = new ServiceQuotationService(
            quotationRepository, mock(JobTaskRepository.class), mock(JobCardRepository.class),
            new ObjectMapper(), partsClient, mock(JobCardStatusHistoryRepository.class));

    @Test
    void sendsDraftQuotationToCustomer() {
        UUID quotationId = UUID.randomUUID();
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setStatus("DRAFT");
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.save(quotation)).thenReturn(quotation);

        ServiceQuotation sent = service.send(quotationId);

        assertEquals("SENT_TO_CUSTOMER", sent.getStatus());
        assertNotNull(sent.getSentAt());
        verify(quotationRepository).save(quotation);
    }

    @Test
    void quotationTimestampsSerializeWithVietnamOffset() throws Exception {
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setSentAt(LocalDateTime.of(2026, 12, 1, 10, 0, 12));
        quotation.setPartsReservedAt(LocalDateTime.of(2026, 12, 1, 10, 5, 12));

        String json = new ObjectMapper().writeValueAsString(quotation);

        assertTrue(json.contains("\"sentAt\":\"2026-12-01T10:00:12+07:00\""));
        assertTrue(json.contains("\"partsReservedAt\":\"2026-12-01T10:05:12+07:00\""));
    }

    @Test
    void rejectsSendingQuotationThatIsNotDraft() {
        UUID quotationId = UUID.randomUUID();
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setStatus("APPROVED");
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> service.send(quotationId));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertEquals("QUOTATION_INVALID_STATE", ((BusinessException) exception).getCode());
        verify(quotationRepository, never()).save(any());
    }

    @Test
    void approvalReservesPartsBeforeSavingApprovedStatus() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.saveAndFlush(quotation)).thenReturn(quotation);

        ServiceQuotation approved = service.approve(quotationId, null);

        assertEquals("APPROVED", approved.getStatus());
        assertNotNull(approved.getPartsReservedAt());
        org.mockito.InOrder order = inOrder(partsClient, quotationRepository);
        order.verify(partsClient).reserveParts(jobCardId, new PartsReservationRequest(
                quotationId, 2,
                java.util.List.of(new PartsReservationItemDTO("OIL-5W30", 4)),
                "Quotation approved"));
        order.verify(quotationRepository).saveAndFlush(quotation);
    }

    @Test
    void approvalWithoutPartsDoesNotSetPartsReservationTimestamp() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        quotation.setPartsItems("[]");
        quotation.setTotalPartsCost(java.math.BigDecimal.ZERO);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.saveAndFlush(quotation)).thenReturn(quotation);

        ServiceQuotation approved = service.approve(quotationId, null);

        assertNull(approved.getPartsReservedAt());
        verify(partsClient, never()).reserveParts(any(), any());
    }

    @Test
    void reservationIsReleasedWhenPersistingApprovalFails() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        doThrow(new IllegalStateException("database failure"))
                .when(quotationRepository).saveAndFlush(quotation);

        assertThrows(IllegalStateException.class, () -> service.approve(quotationId, null));

        assertNull(quotation.getPartsReservedAt());
        verify(partsClient).releaseParts(
                eq(jobCardId),
                argThat(request -> request.quotationId().equals(quotationId)
                        && "APPROVAL_ROLLBACK".equals(request.reason())));
    }

    @Test
    void reservationIsReleasedWhenSynchronizingCurrentQuotationFails() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        ServiceQuotation previous = new ServiceQuotation();
        previous.setId(UUID.randomUUID());
        previous.setJobCardId(jobCardId);
        previous.setCurrent(true);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(previous));
        doThrow(new IllegalStateException("database failure"))
                .when(quotationRepository).saveAll(anyList());

        assertThrows(IllegalStateException.class, () -> service.approve(quotationId, null));

        assertNull(quotation.getPartsReservedAt());
        verify(partsClient).releaseParts(
                eq(jobCardId),
                argThat(request -> request.quotationId().equals(quotationId)
                        && "APPROVAL_ROLLBACK".equals(request.reason())));
    }

    @Test
    void partsConflictPreventsQuotationApproval() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        doThrow(new ResponseStatusException(HttpStatus.CONFLICT, "Parts service rejected reserve request"))
                .when(partsClient).reserveParts(eq(jobCardId), any(PartsReservationRequest.class));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> service.approve(quotationId, null));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertEquals("SENT_TO_CUSTOMER", quotation.getStatus());
        verify(quotationRepository, never()).save(any());
    }

    @Test
    void revisingApprovedQuotationKeepsItsIdAndIncrementsVersion() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation existing = quotationWithParts(quotationId, jobCardId);
        existing.setStatus("APPROVED");
        existing.setQuotationVersion(1);
        when(quotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"))
                .thenReturn(java.util.List.of(existing));
        when(quotationRepository.save(existing)).thenReturn(existing);
        com.mekong.workshop.repository.JobCardRepository jobCards = mock(
                com.mekong.workshop.repository.JobCardRepository.class);
        when(jobCards.existsById(jobCardId)).thenReturn(true);
        ServiceQuotationService revisionService = new ServiceQuotationService(
                quotationRepository, mock(JobTaskRepository.class), jobCards, new ObjectMapper(), partsClient, mock(JobCardStatusHistoryRepository.class));

        ServiceQuotation revision = revisionService.generate(
                jobCardId, java.math.BigDecimal.valueOf(40), java.math.BigDecimal.valueOf(0.1));

        assertEquals(quotationId, revision.getId());
        assertEquals(2, revision.getQuotationVersion());
        assertEquals("DRAFT", revision.getStatus());
        assertEquals(null, revision.getCustomerApprovedAt());
    }

    @Test
    void staffCanListQuotationsUsingNormalizedFilters() {
        UUID jobCardId = UUID.randomUUID();
        LocalDateTime from = LocalDateTime.of(2026, 12, 1, 0, 0);
        LocalDateTime to = LocalDateTime.of(2026, 12, 2, 0, 0);
        var authentication = new UsernamePasswordAuthenticationToken(
                "advisor", null, List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));

        service.listForStaff(" approved ", jobCardId, " vin-123 ", from, to, authentication);

        verify(quotationRepository).findStaffSummaries(
                true, "APPROVED", true, jobCardId, "%VIN-123%", true, from, true, to);
    }

    @Test
    void staffCanListQuotationsWithoutVinFilter() {
        var authentication = new UsernamePasswordAuthenticationToken(
                "advisor", null, List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));

        service.listForStaff(null, null, null, null, null, authentication);

        verify(quotationRepository).findStaffSummaries(
                false, null, false, null, "%", false, null, false, null);
    }

    @Test
    void customerCannotListAllQuotations() {
        var authentication = new UsernamePasswordAuthenticationToken(
                "customer", null, List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER")));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.listForStaff(null, null, null, null, null, authentication));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatus());
        verifyNoInteractions(quotationRepository);
    }

    private ServiceQuotation quotationWithParts(UUID quotationId, UUID jobCardId) {
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setStatus("SENT_TO_CUSTOMER");
        quotation.setQuotationVersion(2);
        quotation.setTotalLaborCost(java.math.BigDecimal.ZERO);
        quotation.setTotalPartsCost(java.math.BigDecimal.valueOf(40));
        quotation.setTaxAmount(java.math.BigDecimal.ZERO);
        quotation.setGrandTotal(java.math.BigDecimal.valueOf(40));
        quotation.setPartsItems("[{\"partNumber\":\"OIL-5W30\",\"quantity\":4,\"unitPrice\":10}]");
        return quotation;
    }
}
