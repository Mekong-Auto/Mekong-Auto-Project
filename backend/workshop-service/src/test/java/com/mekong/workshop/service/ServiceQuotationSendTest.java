package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.GenerateQuotationRequest;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.InspectionReport;
import com.mekong.workshop.entity.InspectionReportItem;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.repository.InspectionReportRepository;
import com.mekong.workshop.repository.InspectionReportItemRepository;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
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
    private final JobTaskRepository jobTasks = mock(JobTaskRepository.class);
    private final JobCardRepository jobCards = mock(JobCardRepository.class);
    private final WorkshopPersonnelRepository personnelRepository = mock(WorkshopPersonnelRepository.class);
    private final IdentityCustomerClient identityCustomerClient = mock(IdentityCustomerClient.class);
    private final InspectionReportRepository inspectionReports = mock(InspectionReportRepository.class);
    private final InspectionReportItemRepository inspectionReportItems =
            mock(InspectionReportItemRepository.class);
    private final ServiceQuotationService service = new ServiceQuotationService(
            quotationRepository, jobTasks, jobCards,
            new ObjectMapper(), partsClient, mock(JobCardStatusHistoryRepository.class), personnelRepository,
            identityCustomerClient);

    @BeforeEach
    void setUp() {
        service.setInspectionReportRepositories(inspectionReports, inspectionReportItems);
        when(jobCards.findByIdForUpdate(any())).thenAnswer(invocation -> {
            JobCard card = new JobCard();
            card.setId(invocation.getArgument(0));
            card.setStatus("INTAKE");
            return Optional.of(card);
        });
        when(jobCards.findById(any())).thenAnswer(invocation -> {
            JobCard card = new JobCard();
            card.setId(invocation.getArgument(0));
            card.setStatus("INTAKE");
            card.setCustomerId(UUID.randomUUID());
            return Optional.of(card);
        });
        when(quotationRepository.findByIdForUpdate(any())).thenAnswer(invocation ->
                quotationRepository.findById(invocation.getArgument(0)));
    }

    @Test
    void sendsDraftQuotationToCustomer() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setStatus("DRAFT");
        JobCard card = activeJobCard(jobCardId);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByIdForUpdate(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(quotationRepository.save(quotation)).thenReturn(quotation);
        when(jobCards.save(card)).thenReturn(card);

        ServiceQuotation sent = service.send(quotationId);

        assertEquals("SENT_TO_CUSTOMER", sent.getStatus());
        assertEquals("QUOTED", card.getStatus());
        assertNotNull(sent.getSentAt());
        verify(quotationRepository).save(quotation);
        verify(jobCards).save(card);
    }

    @Test
    void generalRepairQuotationCannotBeSentBeforeInspectionResult() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setStatus("DRAFT");
        JobCard card = activeJobCard(jobCardId);
        card.setServiceType("GENERAL_REPAIR");
        JobTask cancelledDiagnosis = new JobTask();
        cancelledDiagnosis.setTaskType("DIAGNOSIS");
        cancelledDiagnosis.setStatus("CANCELLED");
        cancelledDiagnosis.setNotes("Old result");
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByIdForUpdate(quotationId)).thenReturn(Optional.of(quotation));
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTasks.findByJobCardId(jobCardId)).thenReturn(List.of());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.send(quotationId));

        assertEquals("INSPECTION_DIAGNOSIS_TASKS_EMPTY", exception.getCode());
        assertEquals("DRAFT", quotation.getStatus());
        verify(quotationRepository, never()).save(any());

        JobTask finishedDiagnosis = new JobTask();
        finishedDiagnosis.setTaskType("DIAGNOSIS");
        finishedDiagnosis.setStatus("FINISHED");
        finishedDiagnosis.setNotes("Current result");
        when(jobTasks.findByJobCardId(jobCardId)).thenReturn(List.of(cancelledDiagnosis, finishedDiagnosis));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(quotationRepository.save(quotation)).thenReturn(quotation);
        when(jobCards.save(card)).thenReturn(card);

        ServiceQuotation sent = service.send(quotationId);

        assertEquals("SENT_TO_CUSTOMER", sent.getStatus());
        verify(quotationRepository).save(quotation);
    }

    @Test
    void packageQuotationUsesAcceptedCompleteReportWithoutDiagnosisNotes() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setStatus("DRAFT");
        JobCard card = activeJobCard(jobCardId);
        card.setStatus("INSPECTING");
        card.setInspectionPackageCode("GENERAL");
        InspectionReport report = new InspectionReport();
        report.setId(reportId);
        report.setJobCardId(jobCardId);
        report.setStatus("ACCEPTED");
        InspectionReportItem checked = new InspectionReportItem();
        checked.setStatus("PASS");
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByIdForUpdate(quotationId)).thenReturn(Optional.of(quotation));
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCards.findById(jobCardId)).thenReturn(Optional.of(card));
        when(inspectionReports.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(Optional.of(report));
        when(inspectionReportItems.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId))
                .thenReturn(List.of(checked));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(quotationRepository.save(quotation)).thenReturn(quotation);
        when(jobCards.save(card)).thenReturn(card);

        assertEquals("SENT_TO_CUSTOMER", service.send(quotationId).getStatus());
        verify(jobTasks, never()).findByJobCardId(jobCardId);
    }

    @Test
    void approvingQuotationMovesQuotedJobCardToCustomerApproved() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        quotation.setPartsItems("[]");
        quotation.setTotalPartsCost(BigDecimal.ZERO);
        JobCard card = activeJobCard(jobCardId);
        card.setStatus("QUOTED");
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByIdForUpdate(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(quotationRepository.saveAndFlush(quotation)).thenReturn(quotation);
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCards.save(card)).thenReturn(card);

        service.approveAsActor(quotationId, advisorAuthentication(), "Bearer token");

        assertEquals("APPROVED", quotation.getStatus());
        assertEquals("CUSTOMER_APPROVED", card.getStatus());
        verify(jobCards).save(card);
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

        ServiceQuotation approved = service.approveAsActor(quotationId, advisorAuthentication(), "Bearer token");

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

        ServiceQuotation approved = service.approveAsActor(quotationId, advisorAuthentication(), "Bearer token");

        assertNull(approved.getPartsReservedAt());
        verify(partsClient, never()).reserveParts(any(), any());
    }

    @Test
    void customerApprovalStoresPortalAudit() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        quotation.setPartsItems("[]");
        quotation.setTotalPartsCost(BigDecimal.ZERO);
        JobCard card = activeJobCard(jobCardId);
        card.setCustomerId(customerId);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(jobCards.findById(jobCardId)).thenReturn(Optional.of(card));
        when(quotationRepository.saveAndFlush(quotation)).thenReturn(quotation);
        var authentication = new UsernamePasswordAuthenticationToken(
                customerId.toString(), null, List.of(
                        new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));

        ServiceQuotation approved = service.approveAsActor(quotationId, authentication, "Bearer token");

        assertEquals(customerId, approved.getApprovedBy());
        assertEquals("PORTAL", approved.getApprovalChannel());
        assertNotNull(approved.getApprovedAt());
        assertEquals(approved.getCustomerApprovedAt(), approved.getApprovedAt());
    }

    @Test
    void staffApprovalStoresCounterAudit() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID advisorId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        quotation.setPartsItems("[]");
        quotation.setTotalPartsCost(BigDecimal.ZERO);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.saveAndFlush(quotation)).thenReturn(quotation);
        var authentication = new UsernamePasswordAuthenticationToken(
                advisorId.toString(), null, List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));

        ServiceQuotation approved = service.approveAsActor(quotationId, authentication, "Bearer token");

        assertEquals(advisorId, approved.getApprovedBy());
        assertEquals("COUNTER", approved.getApprovalChannel());
        assertNotNull(approved.getApprovedAt());
    }

    @Test
    void counterCannotApproveSentQuotationWhenCustomerHasPortalAccount() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        quotation.setPartsItems("[]");
        quotation.setTotalPartsCost(BigDecimal.ZERO);
        JobCard card = activeJobCard(jobCardId);
        card.setCustomerId(customerId);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(jobCards.findById(jobCardId)).thenReturn(Optional.of(card));
        when(identityCustomerClient.hasPortalAccount(customerId, "Bearer token")).thenReturn(true);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.approveAsActor(
                        quotationId, advisorAuthentication(), "Bearer token"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("CUSTOMER_ACTION_REQUIRED", exception.getCode());
        verify(partsClient, never()).reserveParts(any(), any());
        verify(quotationRepository, never()).saveAndFlush(any());
    }

    @Test
    void counterCannotRejectSentQuotationWhenCustomerHasPortalAccount() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        JobCard card = activeJobCard(jobCardId);
        card.setCustomerId(customerId);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(jobCards.findById(jobCardId)).thenReturn(Optional.of(card));
        when(identityCustomerClient.hasPortalAccount(customerId, "Bearer token")).thenReturn(true);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.rejectAsActor(
                        quotationId, "khách chưa phản hồi", advisorAuthentication(), "Bearer token"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("CUSTOMER_ACTION_REQUIRED", exception.getCode());
        verify(quotationRepository, never()).save(any());
    }

    @Test
    void rejectingPartiallyApprovedQuotationDoesNotReleasePartsBecauseItWasNotReserved() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        quotation.setStatus("PARTIALLY_APPROVED");
        quotation.setPartsReservedAt(null);
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));

        service.rejectAsActor(quotationId, "Khách từ chối", advisorAuthentication(), "Bearer token");

        assertEquals("REJECTED", quotation.getStatus());
        assertNull(quotation.getPartsReservedAt());
        verify(partsClient, never()).releaseParts(any(), any());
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

        assertThrows(IllegalStateException.class,
                () -> service.approveAsActor(quotationId, advisorAuthentication(), "Bearer token"));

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

        assertThrows(IllegalStateException.class,
                () -> service.approveAsActor(quotationId, advisorAuthentication(), "Bearer token"));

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
                ResponseStatusException.class,
                () -> service.approveAsActor(quotationId, advisorAuthentication(), "Bearer token"));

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
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(activeJobCard(jobCardId)));
        ServiceQuotationService revisionService = new ServiceQuotationService(
                quotationRepository, mock(JobTaskRepository.class), jobCards, new ObjectMapper(), partsClient,
                mock(JobCardStatusHistoryRepository.class), personnelRepository, identityCustomerClient);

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
                false, "", false, null, "%", false, null, false, null);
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

    @Test
    void quotationUsesPartsCatalogPriceInsteadOfClientUnitPrice() throws Exception {
        ServiceQuotationRepository quotations = mock(ServiceQuotationRepository.class);
        JobTaskRepository tasks = mock(JobTaskRepository.class);
        JobCardRepository cards = mock(JobCardRepository.class);
        PartsClient parts = mock(PartsClient.class);
        UUID jobCardId = UUID.randomUUID();
        when(cards.existsById(jobCardId)).thenReturn(true);
        when(cards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(activeJobCard(jobCardId)));
        when(tasks.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(quotations.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(quotations.findByJobCardIdAndStatus(jobCardId, "APPROVED")).thenReturn(List.of());
        when(quotations.save(any(ServiceQuotation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(parts.getPartCatalogItem("PT-000001"))
                .thenReturn(new PartsCatalogItemDTO(
                        "PT-000001", "Catalog oil filter", new BigDecimal("125000.00"), "ACTIVE"));

        QuotationPart requestedPart = new QuotationPart();
        requestedPart.setPartNumber(" PT-000001 ");
        requestedPart.setPartName("Forged name");
        requestedPart.setQuantity(2);
        UUID taskId = UUID.randomUUID();
        requestedPart.setTaskId(taskId);
        requestedPart.setUnitPrice(new BigDecimal("0.01"));
        JobTask linkedTask = new JobTask();
        linkedTask.setId(taskId);
        linkedTask.setJobCardId(jobCardId);
        when(tasks.findById(taskId)).thenReturn(Optional.of(linkedTask));
        GenerateQuotationRequest request = new GenerateQuotationRequest();
        request.setParts(List.of(requestedPart));
        request.setTaxRate(BigDecimal.ZERO);

        ServiceQuotationService quotationService = new ServiceQuotationService(
                quotations, tasks, cards, new ObjectMapper(), parts, mock(JobCardStatusHistoryRepository.class),
                mock(WorkshopPersonnelRepository.class), mock(IdentityCustomerClient.class));
        ServiceQuotation quotation = quotationService.generate(jobCardId, request);

        assertEquals(new BigDecimal("250000.00"), quotation.getTotalPartsCost());
        var savedParts = new ObjectMapper().readTree(quotation.getPartsItems()).get(0);
        assertEquals("PT-000001", savedParts.get("partNumber").asText());
        assertEquals("Catalog oil filter", savedParts.get("partName").asText());
        assertEquals(taskId.toString(), savedParts.get("taskId").asText());
        assertEquals(0, new BigDecimal("125000.00").compareTo(savedParts.get("unitPrice").decimalValue()));
        assertEquals(new BigDecimal("0.01"), requestedPart.getUnitPrice());
        verify(parts).getPartCatalogItem("PT-000001");
    }

    @Test
    void quotationRejectsPartTaskThatDoesNotBelongToRequestedJobCard() {
        JobCardRepository cards = mock(JobCardRepository.class);
        JobTaskRepository tasks = mock(JobTaskRepository.class);
        PartsClient parts = mock(PartsClient.class);
        ServiceQuotationRepository quotations = mock(ServiceQuotationRepository.class);
        UUID jobCardId = UUID.randomUUID();
        UUID otherJobCardId = UUID.randomUUID();
        UUID taskId = UUID.randomUUID();
        JobTask foreignTask = new JobTask();
        foreignTask.setId(taskId);
        foreignTask.setJobCardId(otherJobCardId);
        when(cards.existsById(jobCardId)).thenReturn(true);
        when(tasks.findById(taskId)).thenReturn(Optional.of(foreignTask));

        QuotationPart part = new QuotationPart();
        part.setPartNumber("PT-000001");
        part.setQuantity(1);
        part.setTaskId(taskId);
        GenerateQuotationRequest request = new GenerateQuotationRequest();
        request.setParts(List.of(part));
        ServiceQuotationService quotationService = new ServiceQuotationService(
                quotations, tasks, cards, new ObjectMapper(), parts,
                mock(JobCardStatusHistoryRepository.class), mock(WorkshopPersonnelRepository.class),
                mock(IdentityCustomerClient.class));

        BusinessException exception = assertThrows(
                BusinessException.class, () -> quotationService.generate(jobCardId, request));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatus());
        assertEquals("QUOTATION_PARTS_INVALID", exception.getCode());
        verify(parts, never()).getPartCatalogItem(any());
        verify(quotations, never()).save(any());
    }

    @Test
    void finalQuotationApprovalReservesOnlyEligiblePartsAndKeepsJsonLines() throws Exception {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID validTaskId = UUID.randomUUID();
        UUID rejectedTaskId = UUID.randomUUID();
        UUID cancelledTaskId = UUID.randomUUID();
        UUID diagnosisTaskId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        quotation.setPartsItems("""
                [
                  {"partNumber":"VALID","quantity":1,"unitPrice":20,"taskId":"%s"},
                  {"partNumber":"REJECTED","quantity":1,"unitPrice":30,"taskId":"%s"},
                  {"partNumber":"CANCELLED","quantity":1,"unitPrice":40,"taskId":"%s"},
                  {"partNumber":"DIAGNOSIS","quantity":1,"unitPrice":50,"taskId":"%s"},
                  {"partNumber":"LEGACY","quantity":1,"unitPrice":10,"taskId":null}
                ]
                """.formatted(validTaskId, rejectedTaskId, cancelledTaskId, diagnosisTaskId));
        quotation.setTotalLaborCost(new BigDecimal("150.00"));
        quotation.setTotalPartsCost(new BigDecimal("150.00"));
        quotation.setTaxAmount(new BigDecimal("30.00"));
        quotation.setGrandTotal(new BigDecimal("330.00"));
        JobCard card = activeJobCard(jobCardId);
        card.setStatus("QUOTED");

        JobTask validTask = quotationTask(validTaskId, jobCardId, "PENDING", "PENDING_APPROVAL", "REPAIR");
        validTask.setStandardLaborHours(BigDecimal.ONE);
        validTask.setHourlyRate(new BigDecimal("100.00"));
        JobTask rejectedTask = quotationTask(rejectedTaskId, jobCardId, "PENDING", "REJECTED", "REPAIR");
        JobTask cancelledTask = quotationTask(cancelledTaskId, jobCardId, "CANCELLED", "APPROVED", "REPAIR");
        JobTask diagnosisTask = quotationTask(diagnosisTaskId, jobCardId, "PENDING", "PENDING_APPROVAL", "DIAGNOSIS");
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByIdForUpdate(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(quotationRepository.saveAndFlush(quotation)).thenReturn(quotation);
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCards.save(card)).thenReturn(card);
        when(jobTasks.findByJobCardId(jobCardId))
                .thenReturn(List.of(validTask, rejectedTask, cancelledTask, diagnosisTask));
        when(jobTasks.saveAll(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(quotationRepository.save(any(ServiceQuotation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        service.approveAsActor(quotationId, advisorAuthentication(), "Bearer token");

        var reservationCaptor = org.mockito.ArgumentCaptor.forClass(PartsReservationRequest.class);
        verify(partsClient).reserveParts(org.mockito.ArgumentMatchers.eq(jobCardId), reservationCaptor.capture());
        assertEquals(List.of(
                new PartsReservationItemDTO("VALID", 1),
                new PartsReservationItemDTO("LEGACY", 1)), reservationCaptor.getValue().items());
        assertEquals("APPROVED", quotation.getStatus());
        assertEquals(new BigDecimal("30.00"), quotation.getTotalPartsCost());
        assertEquals(new BigDecimal("100.00"), quotation.getTotalLaborCost());
        assertEquals(new BigDecimal("13.00"), quotation.getTaxAmount());
        assertEquals(new BigDecimal("143.00"), quotation.getGrandTotal());
        assertNotNull(quotation.getPartsReservedAt());
        assertEquals(5, new ObjectMapper().readTree(quotation.getPartsItems()).size());
    }

    @Test
    void finalQuotationApprovalSkipsPartsReservationWhenNoEligiblePartsRemain() {
        UUID quotationId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID rejectedTaskId = UUID.randomUUID();
        ServiceQuotation quotation = quotationWithParts(quotationId, jobCardId);
        quotation.setPartsItems("[{\"partNumber\":\"REJECTED\",\"quantity\":1,"
                + "\"unitPrice\":50,\"taskId\":\"" + rejectedTaskId + "\"}]");
        quotation.setTotalPartsCost(new BigDecimal("50.00"));
        JobCard card = activeJobCard(jobCardId);
        card.setStatus("QUOTED");
        JobTask rejectedTask = quotationTask(rejectedTaskId, jobCardId, "PENDING", "REJECTED", "REPAIR");
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByIdForUpdate(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(quotationRepository.saveAndFlush(quotation)).thenReturn(quotation);
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCards.save(card)).thenReturn(card);
        when(jobTasks.findByJobCardId(jobCardId)).thenReturn(List.of(rejectedTask));
        when(jobTasks.saveAll(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(quotationRepository.save(any(ServiceQuotation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        service.approveAsActor(quotationId, advisorAuthentication(), "Bearer token");

        verify(partsClient, never()).reserveParts(any(), any());
        assertNull(quotation.getPartsReservedAt());
        assertEquals("APPROVED", quotation.getStatus());
        assertEquals(BigDecimal.ZERO.setScale(2), quotation.getTotalPartsCost());
    }

    @Test
    void quotationRejectsDiscontinuedCatalogParts() {
        JobCardRepository cards = mock(JobCardRepository.class);
        PartsClient parts = mock(PartsClient.class);
        ServiceQuotationRepository quotations = mock(ServiceQuotationRepository.class);
        UUID jobCardId = UUID.randomUUID();
        when(cards.existsById(jobCardId)).thenReturn(true);
        when(parts.getPartCatalogItem("PT-000001"))
                .thenReturn(new PartsCatalogItemDTO(
                        "PT-000001", "Discontinued part", new BigDecimal("100.00"), "DISCONTINUED"));

        QuotationPart part = new QuotationPart();
        part.setPartNumber("PT-000001");
        part.setQuantity(1);
        GenerateQuotationRequest request = new GenerateQuotationRequest();
        request.setParts(List.of(part));
        ServiceQuotationService quotationService = new ServiceQuotationService(
                quotations, mock(JobTaskRepository.class), cards, new ObjectMapper(),
                parts, mock(JobCardStatusHistoryRepository.class), mock(WorkshopPersonnelRepository.class),
                mock(IdentityCustomerClient.class));

        BusinessException exception = assertThrows(
                BusinessException.class, () -> quotationService.generate(jobCardId, request));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        assertEquals("PART_NOT_ACTIVE", exception.getCode());
        verify(quotations, never()).save(any());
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

    private JobCard activeJobCard(UUID jobCardId) {
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setStatus("INTAKE");
        return card;
    }

    private JobTask quotationTask(
            UUID taskId, UUID jobCardId, String taskStatus, String approvalStatus, String taskType) {
        JobTask task = new JobTask();
        task.setId(taskId);
        task.setJobCardId(jobCardId);
        task.setStatus(taskStatus);
        task.setApprovalStatus(approvalStatus);
        task.setTaskType(taskType);
        task.setBillingParty("CUSTOMER");
        task.setStandardLaborHours(BigDecimal.ZERO);
        task.setHourlyRate(BigDecimal.ZERO);
        return task;
    }

    private UsernamePasswordAuthenticationToken advisorAuthentication() {
        return new UsernamePasswordAuthenticationToken(
                UUID.randomUUID().toString(), null,
                List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));
    }
}
