package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;

@ExtendWith(MockitoExtension.class)
class JobCardServiceTest {

    @Mock
    private JobCardRepository jobCardRepository;

    @Mock
    private AppointmentRepository appointmentRepository;

    @Mock
    private CustomerVehicleRepository customerVehicleRepository;

    @Mock
    private QcInspectionRepository qcInspectionRepository;

    @Mock
    private ServiceQuotationRepository serviceQuotationRepository;

    @Mock
    private JobCardStatusHistoryRepository statusHistoryRepository;

    @Mock
    private PartsClient partsClient;

    @Mock
    private RecallCampaignRepository recallCampaignRepository;
    @Mock
    private RecallCampaignVinRepository recallCampaignVinRepository;
    @Mock
    private JobTaskRepository jobTaskRepository;

    @InjectMocks
    private JobCardService jobCardService;

    @Test
    void createAddsFreeTaskForActiveUnresolvedRecall() {
        UUID campaignId = UUID.randomUUID();
        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setDefaultTaskName("Recall brake inspection");
        RecallCampaignVin link = new RecallCampaignVin();
        link.setCampaignId(campaignId);
        link.setVin("RL4BZ3CDX00000001");
        when(recallCampaignRepository.findByStatus("ACTIVE")).thenReturn(List.of(campaign));
        when(recallCampaignVinRepository.findByVinAndResolvedFalseAndCampaignIdIn(
                "RL4BZ3CDX00000001", List.of(campaignId))).thenReturn(List.of(link));
        when(recallCampaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(customerVehicleRepository.existsById("RL4BZ3CDX00000001")).thenReturn(true);
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);
        JobCard card = new JobCard();
        card.setVin("RL4BZ3CDX00000001");
        card.setCustomerId(UUID.randomUUID());
        card.setServiceAdvisorId(UUID.randomUUID());
        card.setForemanId(UUID.randomUUID());
        card.setIntakeOdometer(1000);
        card.setFuelLevel("HALF");
        card.setInitialSymptoms("Recall");
        when(jobCardRepository.save(card)).thenReturn(card);

        jobCardService.create(card, "advisor");

        ArgumentCaptor<com.mekong.workshop.entity.JobTask> captor =
                ArgumentCaptor.forClass(com.mekong.workshop.entity.JobTask.class);
        verify(jobTaskRepository).save(captor.capture());
        assertEquals("Recall brake inspection", captor.getValue().getTaskName());
        assertEquals(0, captor.getValue().getHourlyRate().signum());
    }

    @Test
    void createDoesNotDuplicateExistingRecallTask() {
        UUID campaignId = UUID.randomUUID();
        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setDefaultTaskName("Recall brake inspection");
        RecallCampaignVin link = new RecallCampaignVin();
        link.setCampaignId(campaignId);
        link.setVin("RL4BZ3CDX00000001");
        when(recallCampaignRepository.findByStatus("ACTIVE")).thenReturn(List.of(campaign));
        when(recallCampaignVinRepository.findByVinAndResolvedFalseAndCampaignIdIn(
                "RL4BZ3CDX00000001", List.of(campaignId))).thenReturn(List.of(link));
        when(recallCampaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(customerVehicleRepository.existsById("RL4BZ3CDX00000001")).thenReturn(true);
        when(jobTaskRepository.existsByJobCardIdAndTaskName(any(), eq("Recall brake inspection"))).thenReturn(true);
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);
        JobCard card = new JobCard();
        card.setVin("RL4BZ3CDX00000001"); card.setCustomerId(UUID.randomUUID());
        card.setServiceAdvisorId(UUID.randomUUID()); card.setForemanId(UUID.randomUUID());
        card.setIntakeOdometer(1000); card.setFuelLevel("HALF"); card.setInitialSymptoms("Recall");
        when(jobCardRepository.save(card)).thenReturn(card);

        jobCardService.create(card, "advisor");

        verify(jobTaskRepository, never()).save(any(JobTask.class));
    }

    @Test
    void customerCannotReadAnotherCustomersJobCard() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setCustomerId(UUID.randomUUID());
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> jobCardService.get(jobCardId, UUID.randomUUID()));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
    }

    @Test
    void customerCanReadTheirOwnJobCard() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setCustomerId(customerId);
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));

        assertSame(jobCard, jobCardService.get(jobCardId, customerId));
        verify(jobCardRepository).findById(jobCardId);
    }

    @Test
    void createRecordsInitialStatusAndActor() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "INTAKE");
        jobCard.setVin("RL4BZ3CDX00000001");
        when(customerVehicleRepository.existsById(jobCard.getVin())).thenReturn(true);
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobCardService.create(jobCard, "advisor");

        ArgumentCaptor<JobCardStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository).save(historyCaptor.capture());
        assertEquals(jobCardId, historyCaptor.getValue().getJobCardId());
        assertEquals("INTAKE", historyCaptor.getValue().getStatus());
        assertEquals("advisor", historyCaptor.getValue().getChangedBy());
    }

    @Test
    void statusUpdateWritesHistoryOnlyForActualTransition() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "INTAKE");
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobCardService.updateStatus(jobCardId, "QUOTED", "advisor");
        jobCardService.updateStatus(jobCardId, "QUOTED", "advisor");

        ArgumentCaptor<JobCardStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository, times(1)).save(historyCaptor.capture());
        assertEquals("QUOTED", historyCaptor.getValue().getStatus());
        assertEquals("advisor", historyCaptor.getValue().getChangedBy());
    }

    @Test
    void cancelUpdatesStatusReasonAndWritesHistory() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "IN_PROGRESS");
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        JobCard cancelled = jobCardService.cancel(jobCardId, "Khách yêu cầu hủy", "advisor");

        assertEquals("CANCELLED", cancelled.getStatus());
        assertEquals("Khách yêu cầu hủy", cancelled.getCancelledReason());
        ArgumentCaptor<JobCardStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository).save(historyCaptor.capture());
        assertEquals("CANCELLED", historyCaptor.getValue().getStatus());
        assertEquals("advisor", historyCaptor.getValue().getChangedBy());
    }

    @Test
    void cancelReleasesApprovedQuotationBeforeSavingCancelledStatus() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "CUSTOMER_APPROVED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        quotation.setId(quotationId);
        quotation.setQuotationVersion(3);
        quotation.setPartsItems("[{\"partNumber\":\"PT-000001\",\"quantity\":2}]");
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"))
                .thenReturn(List.of(quotation));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobCardService.cancel(jobCardId, "Customer cancelled", "advisor");

        org.mockito.InOrder order = org.mockito.Mockito.inOrder(partsClient, jobCardRepository);
        order.verify(partsClient).releaseParts(jobCardId, new PartsReleaseRequest(
                quotationId, 3, "JOB_CARD_CANCELLED", "Customer cancelled"));
        order.verify(jobCardRepository).save(jobCard);
    }

    @Test
    void cancelRejectsCompletedJobCard() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "COMPLETED");
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> jobCardService.cancel(jobCardId, "Duplicate", "advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(jobCardRepository, never()).save(jobCard);
        verify(statusHistoryRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void handoverCompletesPaymentPendingJobCardAndWritesHistory() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "PAYMENT_PENDING");
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        JobCard completed = jobCardService.handover(jobCardId, "advisor");

        assertEquals("COMPLETED", completed.getStatus());
        ArgumentCaptor<JobCardStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository).save(historyCaptor.capture());
        assertEquals("COMPLETED", historyCaptor.getValue().getStatus());
        assertEquals("advisor", historyCaptor.getValue().getChangedBy());
    }

    @Test
    void handoverRejectsJobCardThatIsNotPaymentPending() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> jobCardService.handover(jobCardId, "advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(jobCardRepository, never()).save(jobCard);
        verify(statusHistoryRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void checkoutCreatesInvoiceDtoAndMovesJobCardToPaymentPending() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"))
                .thenReturn(List.of(quotation));
        when(qcInspectionRepository.findByJobCardId(jobCardId)).thenReturn(List.of(passedInspection(jobCardId)));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        InvoiceDTO invoice = jobCardService.checkout(jobCardId);

        assertEquals("PAYMENT_PENDING", jobCard.getStatus());
        assertEquals(quotation.getGrandTotal(), invoice.totalAmount());
        assertEquals(quotation.getTotalLaborCost().add(quotation.getTotalPartsCost()), invoice.subtotal());
        assertEquals(jobCardId, invoice.jobCardId());
        verify(jobCardRepository).save(jobCard);
    }

    @Test
    void checkoutFailsWhenQcHasNotPassed() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"))
                .thenReturn(List.of(approvedQuotation(jobCardId)));
        when(qcInspectionRepository.findByJobCardId(jobCardId)).thenReturn(List.of());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> jobCardService.checkout(jobCardId));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertEquals("Checkout requires a PASSED QC inspection", exception.getReason());
        verify(jobCardRepository, never()).save(jobCard);
    }

    @Test
    void checkoutIsIdempotentWhenCalledAgainAfterJobCardIsCompleted() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"))
                .thenReturn(List.of(quotation));
        when(qcInspectionRepository.findByJobCardId(jobCardId)).thenReturn(List.of(passedInspection(jobCardId)));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        InvoiceDTO first = jobCardService.checkout(jobCardId);
        jobCard.setStatus("COMPLETED");
        InvoiceDTO second = jobCardService.checkout(jobCardId);

        assertEquals(first, second);
        assertEquals(quotation.getGrandTotal(), second.totalAmount());
        verify(jobCardRepository, times(1)).save(jobCard);
    }

    private JobCard jobCard(UUID id, String status) {
        JobCard jobCard = new JobCard();
        jobCard.setId(id);
        jobCard.setJobCardNumber("JC-DEMO-001");
        jobCard.setCustomerId(UUID.randomUUID());
        jobCard.setStatus(status);
        return jobCard;
    }

    private ServiceQuotation approvedQuotation(UUID jobCardId) {
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(UUID.randomUUID());
        quotation.setJobCardId(jobCardId);
        quotation.setTotalLaborCost(new java.math.BigDecimal("100.00"));
        quotation.setTotalPartsCost(new java.math.BigDecimal("50.00"));
        quotation.setTaxAmount(new java.math.BigDecimal("15.00"));
        quotation.setGrandTotal(new java.math.BigDecimal("165.00"));
        quotation.setCustomerApprovedAt(java.time.LocalDateTime.now());
        quotation.setStatus("APPROVED");
        return quotation;
    }

    private QcInspection passedInspection(UUID jobCardId) {
        QcInspection inspection = new QcInspection();
        inspection.setJobCardId(jobCardId);
        inspection.setResult("PASSED");
        return inspection;
    }
}
