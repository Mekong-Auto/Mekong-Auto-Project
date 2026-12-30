package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.GenerateQuotationRequest;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.exception.InvalidRequestException;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ServiceQuotationServiceTest {

    private final ServiceQuotationRepository quotationRepository = mock(ServiceQuotationRepository.class);
    private final JobTaskRepository jobTaskRepository = mock(JobTaskRepository.class);
    private final JobCardRepository jobCardRepository = mock(JobCardRepository.class);
    private final PartsClient partsClient = mock(PartsClient.class);
    private final ServiceQuotationService service = new ServiceQuotationService(
            quotationRepository, jobTaskRepository, jobCardRepository, new ObjectMapper(),
            partsClient, mock(JobCardStatusHistoryRepository.class),
            mock(WorkshopPersonnelRepository.class), mock(IdentityCustomerClient.class));

    @Test
    void quotationTotalsExcludeCancelledRejectedPendingAndDiagnosisTasks() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);
        jobCard.setStatus("INTAKE");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(
                task("PENDING", "NOT_REQUIRED", "2.00", "100.00"),
                task("CANCELLED", "NOT_REQUIRED", "8.00", "200.00"),
                task("PENDING", "REJECTED", "10.00", "300.00"),
                task("PENDING", "PENDING_APPROVAL", "9.00", "400.00"),
                task("PENDING", "NOT_REQUIRED", "3.00", "500.00", "DIAGNOSIS"),
                policyTask("WARRANTY", "PENDING", "NOT_REQUIRED", "40.00", "900.00"),
                policyTask("RECALL", "PENDING", "NOT_REQUIRED", "30.00", "800.00")));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(quotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED")).thenReturn(List.of());
        when(quotationRepository.save(any(ServiceQuotation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ServiceQuotation quotation = service.generate(
                jobCardId, new BigDecimal("50.00"), new BigDecimal("0.10"));

        assertEquals(new BigDecimal("200.00"), quotation.getTotalLaborCost());
        assertEquals(new BigDecimal("0.10"), quotation.getTaxRate());
        assertEquals(new BigDecimal("25.00"), quotation.getTaxAmount());
        assertEquals(new BigDecimal("275.00"), quotation.getGrandTotal());
    }

    @Test
    void deactivatesAndFlushesPreviousCurrentQuotationBeforeSavingNewVersion() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);
        jobCard.setStatus("INTAKE");
        ServiceQuotation current = new ServiceQuotation();
        current.setId(UUID.randomUUID());
        current.setJobCardId(jobCardId);
        current.setQuotationVersion(4);
        current.setCurrent(true);
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(current));
        when(quotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED")).thenReturn(List.of());
        when(quotationRepository.save(any(ServiceQuotation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ServiceQuotation quotation = service.generate(
                jobCardId, BigDecimal.ZERO, BigDecimal.ZERO);

        assertFalse(current.isCurrent());
        assertEquals(5, quotation.getQuotationVersion());
        assertEquals(new BigDecimal("0.00"), quotation.getTaxRate());
        org.mockito.InOrder order = inOrder(quotationRepository);
        order.verify(quotationRepository).saveAllAndFlush(List.of(current));
        order.verify(quotationRepository).save(quotation);
    }

    @Test
    void rejectsNegativePartsCostAndTaxRatesOutsideZeroToOneBeforeDatabaseAccess() {
        UUID jobCardId = UUID.randomUUID();

        InvalidRequestException negativeParts = assertThrows(InvalidRequestException.class,
                () -> service.generate(jobCardId, new BigDecimal("-0.01"), new BigDecimal("0.10")));
        assertEquals("QUOTATION_PARTS_COST_INVALID", negativeParts.getCode());

        for (BigDecimal invalidTax : List.of(new BigDecimal("-0.01"), new BigDecimal("1.01"))) {
            InvalidRequestException exception = assertThrows(InvalidRequestException.class,
                    () -> service.generate(jobCardId, BigDecimal.ZERO, invalidTax));
            assertEquals("QUOTATION_TAX_RATE_INVALID", exception.getCode());
        }

        verifyNoInteractions(jobCardRepository, jobTaskRepository, quotationRepository);
    }

    @Test
    void rejectsInvalidDetailsTaxBeforeLookingUpPartCatalog() {
        UUID jobCardId = UUID.randomUUID();
        when(jobCardRepository.existsById(jobCardId)).thenReturn(true);
        GenerateQuotationRequest request = new GenerateQuotationRequest();
        request.setParts(List.of(new QuotationPart()));
        request.setTaxRate(new BigDecimal("1.01"));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.generate(jobCardId, request));

        assertEquals("QUOTATION_TAX_RATE_INVALID", exception.getCode());
        verify(partsClient, never()).getPartCatalogItem(any());
        verify(quotationRepository, never()).save(any());
    }

    @Test
    void acceptsTaxRateBoundsIncludingOne() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);
        jobCard.setStatus("INTAKE");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(quotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED")).thenReturn(List.of());
        when(quotationRepository.save(any(ServiceQuotation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ServiceQuotation quotation = service.generate(
                jobCardId, BigDecimal.ONE, BigDecimal.ONE);

        assertEquals(new BigDecimal("1.00"), quotation.getTaxRate());
        assertEquals(new BigDecimal("2.00"), quotation.getGrandTotal());
    }

    @Test
    void approvalRecalculationPreservesExplicitTaxRateAtScaleTwo() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);
        jobCard.setCustomerId(customerId);
        jobCard.setStatus("QUOTED");

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setStatus("SENT_TO_CUSTOMER");
        quotation.setCurrent(true);
        quotation.setQuotationVersion(1);
        quotation.setTotalLaborCost(new BigDecimal("100.00"));
        quotation.setTotalPartsCost(BigDecimal.ZERO);
        quotation.setTaxRate(new BigDecimal("0.08"));
        quotation.setTaxAmount(new BigDecimal("8.00"));
        quotation.setGrandTotal(new BigDecimal("108.00"));
        quotation.setPartsItems("[]");

        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByIdForUpdate(quotationId)).thenReturn(Optional.of(quotation));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(
                task("PENDING", "APPROVED", "2.00", "250.00")));
        when(quotationRepository.saveAndFlush(any(ServiceQuotation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(jobCardRepository.save(any(JobCard.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var advisorAuth = new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                UUID.randomUUID().toString(), "token",
                List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));

        ServiceQuotation approved = service.approveAsActor(quotationId, advisorAuth, null);

        assertEquals("APPROVED", approved.getStatus());
        assertEquals(new BigDecimal("500.00"), approved.getTotalLaborCost());
        assertEquals(new BigDecimal("0.08"), approved.getTaxRate());
        assertEquals(new BigDecimal("40.00"), approved.getTaxAmount());
        assertEquals(new BigDecimal("540.00"), approved.getGrandTotal());
    }

    @Test
    void customerCannotReadDraftQuotationButStaffVisibilityIsUnchanged() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        ServiceQuotation draft = new ServiceQuotation();
        draft.setId(UUID.randomUUID());
        draft.setJobCardId(jobCardId);
        draft.setStatus("DRAFT");
        ServiceQuotation sent = new ServiceQuotation();
        sent.setId(UUID.randomUUID());
        sent.setJobCardId(jobCardId);
        sent.setStatus("SENT_TO_CUSTOMER");
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setCustomerId(customerId);
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(draft, sent));
        when(quotationRepository.findById(draft.getId())).thenReturn(Optional.of(draft));
        when(quotationRepository.findById(sent.getId())).thenReturn(Optional.of(sent));

        assertEquals(List.of(sent), service.getByJobCard(jobCardId, customerId));
        assertEquals(List.of(draft, sent), service.getByJobCard(jobCardId, null));
        assertEquals(sent, service.getById(sent.getId(), customerId));
        assertEquals(draft, service.getById(draft.getId(), null));
        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.getById(draft.getId(), customerId));
        assertEquals("QUOTATION_NOT_FOUND", exception.getCode());
        assertEquals(HttpStatus.NOT_FOUND, exception.getStatus());
    }

    @Test
    void settlementReadsOnlyApprovedQuotationsForPaymentPendingJobCards() {
        UUID id = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setStatus("PAYMENT_PENDING");
        var approved = new ServiceQuotation();
        approved.setStatus("APPROVED");
        var draft = new ServiceQuotation();
        draft.setStatus("DRAFT");
        when(jobCardRepository.findById(id)).thenReturn(Optional.of(card));
        when(quotationRepository.findByJobCardId(id)).thenReturn(List.of(approved, draft));

        assertEquals(List.of(approved), service.getForSettlement(id));
        card.setStatus("IN_PROGRESS");
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(BusinessException.class, () -> service.getForSettlement(id)).getStatus());
    }

    private JobTask task(String status, String approvalStatus, String hours, String hourlyRate) {
        return task(status, approvalStatus, hours, hourlyRate, "REPAIR");
    }

    private JobTask task(
            String status, String approvalStatus, String hours, String hourlyRate, String taskType) {
        JobTask task = new JobTask();
        task.setStatus(status);
        task.setApprovalStatus(approvalStatus);
        task.setTaskType(taskType);
        task.setStandardLaborHours(new BigDecimal(hours));
        task.setHourlyRate(new BigDecimal(hourlyRate));
        return task;
    }

    private JobTask policyTask(
            String billingParty, String status, String approvalStatus, String hours, String hourlyRate) {
        JobTask task = task(status, approvalStatus, hours, hourlyRate);
        task.setBillingParty(billingParty);
        return task;
    }
}
