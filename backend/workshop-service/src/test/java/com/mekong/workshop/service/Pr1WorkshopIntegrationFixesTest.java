package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.JobTaskApprovalRequest;
import com.mekong.workshop.dto.PartsBackorderItemResponse;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.dto.PartsIssueRequest;
import com.mekong.workshop.dto.PartsJobCardItemResponse;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.PreDeliveryPartsLink;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.exception.GlobalExceptionHandler;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardChangeLogRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.PreDeliveryPartsLinkRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.bind.MissingRequestHeaderException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class Pr1WorkshopIntegrationFixesTest {

    private static final String VIN = "RL4BZ3CDX00000025";

    private JobCardRepository jobCardRepository;
    private AppointmentRepository appointmentRepository;
    private CustomerVehicleRepository customerVehicleRepository;
    private QcInspectionRepository qcInspectionRepository;
    private ServiceQuotationRepository quotationRepository;
    private JobCardStatusHistoryRepository statusHistoryRepository;
    private JobTaskRepository jobTaskRepository;
    private JobCardChangeLogRepository changeLogRepository;
    private ServiceBayRepository serviceBayRepository;
    private WorkshopPersonnelRepository personnelRepository;
    private ServiceOperationRepository operationRepository;
    private PreDeliveryPartsLinkRepository preDeliveryPartsLinkRepository;
    private PartsClient partsClient;
    private SimpMessagingTemplate messagingTemplate;
    private ObjectMapper objectMapper;

    private JobCardService jobCardService;
    private JobTaskService jobTaskService;
    private ServiceQuotationService quotationService;

    @BeforeEach
    void setUp() {
        jobCardRepository = mock(JobCardRepository.class);
        appointmentRepository = mock(AppointmentRepository.class);
        customerVehicleRepository = mock(CustomerVehicleRepository.class);
        qcInspectionRepository = mock(QcInspectionRepository.class);
        quotationRepository = mock(ServiceQuotationRepository.class);
        statusHistoryRepository = mock(JobCardStatusHistoryRepository.class);
        jobTaskRepository = mock(JobTaskRepository.class);
        changeLogRepository = mock(JobCardChangeLogRepository.class);
        serviceBayRepository = mock(ServiceBayRepository.class);
        personnelRepository = mock(WorkshopPersonnelRepository.class);
        operationRepository = mock(ServiceOperationRepository.class);
        preDeliveryPartsLinkRepository = mock(PreDeliveryPartsLinkRepository.class);
        partsClient = mock(PartsClient.class);
        messagingTemplate = mock(SimpMessagingTemplate.class);
        objectMapper = new ObjectMapper().findAndRegisterModules();

        jobCardService = new JobCardService(
                jobCardRepository, appointmentRepository, customerVehicleRepository,
                qcInspectionRepository, quotationRepository, statusHistoryRepository,
                partsClient, objectMapper, messagingTemplate);
        jobCardService.setRecallDependencies(null, null, jobTaskRepository);
        jobCardService.setChangeLogRepository(changeLogRepository);
        jobCardService.setPreDeliveryPartsLinkRepository(preDeliveryPartsLinkRepository);

        jobTaskService = new JobTaskService(
                jobTaskRepository, jobCardRepository, customerVehicleRepository,
                changeLogRepository, quotationRepository, serviceBayRepository,
                personnelRepository, operationRepository, messagingTemplate);
        jobTaskService.setJobCardService(jobCardService);
        jobTaskService.setStatusHistoryRepository(statusHistoryRepository);
        jobTaskService.setPartsClient(partsClient);
        jobTaskService.setObjectMapper(objectMapper);

        quotationService = new ServiceQuotationService(
                quotationRepository, jobTaskRepository, jobCardRepository,
                objectMapper, partsClient, statusHistoryRepository,
                personnelRepository, mock(IdentityCustomerClient.class));
    }

    @Test
    void blkP6AggregatesDuplicatePartNumbersAcrossTasksBeforeIssuingParts() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID task1Id = UUID.randomUUID();
        UUID task2Id = UUID.randomUUID();

        JobCard card = jobCard(jobCardId, "CUSTOMER_APPROVED");
        card.setLeadTechnicianId(UUID.randomUUID());
        card.setPrimaryBayId((short) 2);

        JobTask task1 = approvedTask(task1Id, jobCardId, "Thay lọc dầu động cơ");
        JobTask task2 = approvedTask(task2Id, jobCardId, "Vệ sinh hệ thống dầu");

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setQuotationVersion(1);
        quotation.setStatus("APPROVED");
        quotation.setCurrent(true);
        quotation.setPartsReservedAt(LocalDateTime.now());
        quotation.setPartsItems("""
                [
                  {"partNumber":"PT-000001","quantity":2,"unitPrice":150000,"taskId":"%s"},
                  {"partNumber":"pt-000001","quantity":3,"unitPrice":150000,"taskId":"%s"},
                  {"partNumber":"PT-000002","quantity":1,"unitPrice":200000,"taskId":"%s"}
                ]
                """.formatted(task1Id, task2Id, task2Id));

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task1, task2));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));

        jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "foreman.qc");

        ArgumentCaptor<PartsIssueRequest> captor = ArgumentCaptor.forClass(PartsIssueRequest.class);
        verify(partsClient).issueParts(eq(jobCardId), captor.capture());
        assertEquals(2, captor.getValue().items().size());
        assertEquals("PT-000001", captor.getValue().items().get(0).partNumber());
        assertEquals(5, captor.getValue().items().get(0).quantity());
        assertEquals("PT-000002", captor.getValue().items().get(1).partNumber());
        assertEquals(1, captor.getValue().items().get(1).quantity());
    }

    @Test
    void blkP7CancelPreflightsInTransitBackorderBeforeAnyPartsMutation() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID orderedPoId = UUID.randomUUID();
        UUID inTransitPoId = UUID.randomUUID();

        JobCard card = jobCard(jobCardId, "WAITING_PARTS");
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setQuotationVersion(1);
        quotation.setStatus("APPROVED");
        quotation.setCurrent(true);
        quotation.setPartsReservedAt(LocalDateTime.now());
        quotation.setPartsItems("[{\"partNumber\":\"PT-000001\",\"quantity\":1,\"unitPrice\":150000}]");

        PartsBackorderResponse orderedPo = new PartsBackorderResponse(
                orderedPoId, "PO-001", "ORDERED_FACTORY", LocalDate.now().plusDays(3),
                UUID.randomUUID(), OffsetDateTime.now(), jobCardId, 1, 1, 0, List.of());
        PartsBackorderResponse inTransitPo = new PartsBackorderResponse(
                inTransitPoId, "PO-002", "IN_TRANSIT", LocalDate.now().plusDays(1),
                UUID.randomUUID(), OffsetDateTime.now(), jobCardId, 1, 1, 1,
                List.of(new PartsBackorderItemResponse(1, UUID.randomUUID(), "PT-000002", "Part", 1, 1, 0, jobCardId, null)));

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of());
        when(quotationRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of(quotation));
        when(partsClient.getBackorders(jobCardId)).thenReturn(List.of(orderedPo, inTransitPo));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> jobCardService.cancel(jobCardId, "Khách hủy", "service.advisor"));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("BACKORDER_IN_TRANSIT", ex.getCode());
        verify(partsClient, never()).releaseParts(any(), any());
        verify(partsClient, never()).cancelBackorder(any(), any());
        verify(partsClient, never()).releaseBackorderHolds(any(), any());
        verify(jobCardRepository, never()).save(any());
    }

    @Test
    void blkP5TaskCancelResynchronizesReservationAndRecalculatesQuotationAndBlocksWhenIssued() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID task1Id = UUID.randomUUID();
        UUID task2Id = UUID.randomUUID();

        JobCard card = jobCard(jobCardId, "CUSTOMER_APPROVED");
        JobTask task1 = approvedTask(task1Id, jobCardId, "Thay lọc dầu");
        task1.setStandardLaborHours(new BigDecimal("1.00"));
        task1.setHourlyRate(new BigDecimal("200000"));
        JobTask task2 = approvedTask(task2Id, jobCardId, "Thay lọc gió");
        task2.setStandardLaborHours(new BigDecimal("1.00"));
        task2.setHourlyRate(new BigDecimal("300000"));

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setQuotationVersion(1);
        quotation.setStatus("APPROVED");
        quotation.setCurrent(true);
        quotation.setTaxRate(new BigDecimal("0.10"));
        quotation.setTotalLaborCost(new BigDecimal("500000.00"));
        quotation.setTotalPartsCost(new BigDecimal("350000.00"));
        quotation.setTaxAmount(new BigDecimal("85000.00"));
        quotation.setGrandTotal(new BigDecimal("935000.00"));
        quotation.setPartsReservedAt(LocalDateTime.now());
        quotation.setPartsItems("""
                [
                  {"partNumber":"PT-000001","quantity":1,"unitPrice":150000,"taskId":"%s"},
                  {"partNumber":"PT-000002","quantity":1,"unitPrice":200000,"taskId":"%s"}
                ]
                """.formatted(task1Id, task2Id));

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByIdForUpdate(task1Id)).thenReturn(Optional.of(task1));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task1, task2));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(inv -> inv.getArgument(0));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(partsClient.getJobCardParts(jobCardId)).thenReturn(List.of());
        when(partsClient.getBackorders(jobCardId)).thenReturn(List.of());

        jobTaskService.cancel(jobCardId, task1Id, "Khách bỏ hạng mục lọc dầu", "service.advisor");

        ArgumentCaptor<PartsReservationRequest> reserveCaptor = ArgumentCaptor.forClass(PartsReservationRequest.class);
        verify(partsClient).reserveParts(eq(jobCardId), reserveCaptor.capture());
        assertEquals(quotationId, reserveCaptor.getValue().quotationId());
        assertEquals(2, reserveCaptor.getValue().quotationVersion());
        assertEquals(1, reserveCaptor.getValue().items().size());
        assertEquals("PT-000002", reserveCaptor.getValue().items().get(0).partNumber());
        assertEquals(new BigDecimal("300000.00"), quotation.getTotalLaborCost());
        assertEquals(new BigDecimal("200000.00"), quotation.getTotalPartsCost());
        assertEquals(new BigDecimal("550000.00"), quotation.getGrandTotal());

        // Block cancel if task2 part has already been issued
        when(jobTaskRepository.findByIdForUpdate(task2Id)).thenReturn(Optional.of(task2));
        when(partsClient.getJobCardParts(jobCardId)).thenReturn(List.of(
                new PartsJobCardItemResponse(UUID.randomUUID(), jobCardId, UUID.randomUUID(),
                        "PT-000002", "Lọc gió", 1, 1, "ISSUED")));
        BusinessException blocked = assertThrows(BusinessException.class,
                () -> jobTaskService.cancel(jobCardId, task2Id, "Hủy khi đã xuất kho", "service.advisor"));
        assertEquals("JOB_TASK_PARTS_ALREADY_ISSUED", blocked.getCode());
    }

    @Test
    void blkP5PartiallyApprovedQuotationReservesAndIssuesParts() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID task1Id = UUID.randomUUID();
        UUID task2Id = UUID.randomUUID();

        JobCard card = jobCard(jobCardId, "QUOTED");
        card.setCustomerId(customerId);
        card.setLeadTechnicianId(UUID.randomUUID());
        card.setPrimaryBayId((short) 1);

        JobTask task1 = new JobTask();
        task1.setId(task1Id);
        task1.setJobCardId(jobCardId);
        task1.setTaskName("Thay má phanh");
        task1.setBillingParty("CUSTOMER");
        task1.setTaskType("REPAIR");
        task1.setApprovalOrigin("INSPECTION_FINDING");
        task1.setApprovalStatus("PENDING_APPROVAL");
        task1.setStatus("PENDING");
        task1.setStandardLaborHours(BigDecimal.ONE);
        task1.setHourlyRate(new BigDecimal("300000"));

        JobTask task2 = new JobTask();
        task2.setId(task2Id);
        task2.setJobCardId(jobCardId);
        task2.setTaskName("Thay bugi");
        task2.setBillingParty("CUSTOMER");
        task2.setTaskType("REPAIR");
        task2.setApprovalOrigin("INSPECTION_FINDING");
        task2.setApprovalStatus("PENDING_APPROVAL");
        task2.setStatus("PENDING");
        task2.setStandardLaborHours(BigDecimal.ONE);
        task2.setHourlyRate(new BigDecimal("200000"));

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setQuotationVersion(1);
        quotation.setStatus("SENT_TO_CUSTOMER");
        quotation.setCurrent(true);
        quotation.setTaxRate(new BigDecimal("0.10"));
        quotation.setTotalLaborCost(new BigDecimal("500000.00"));
        quotation.setTotalPartsCost(new BigDecimal("600000.00"));
        quotation.setPartsItems("""
                [
                  {"partNumber":"PT-BRAKE-01","quantity":1,"unitPrice":400000,"taskId":"%s"},
                  {"partNumber":"PT-PLUG-01","quantity":4,"unitPrice":50000,"taskId":"%s"}
                ]
                """.formatted(task1Id, task2Id));

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByIdForUpdate(task1Id)).thenReturn(Optional.of(task1));
        when(jobTaskRepository.findByIdForUpdate(task2Id)).thenReturn(Optional.of(task2));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task1, task2));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));

        var customerAuth = new UsernamePasswordAuthenticationToken(
                customerId.toString(), "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));

        jobTaskService.approve(jobCardId, task1Id, new JobTaskApprovalRequest("APPROVED", null), customerAuth);
        jobTaskService.approve(jobCardId, task2Id, new JobTaskApprovalRequest("REJECTED", "Để lần sau"), customerAuth);

        assertEquals("PARTIALLY_APPROVED", quotation.getStatus());
        assertNotNull(quotation.getPartsReservedAt());
        verify(partsClient, org.mockito.Mockito.atLeastOnce())
                .reserveParts(eq(jobCardId), any(PartsReservationRequest.class));

        // Transitioning to IN_PROGRESS must issue parts for PARTIALLY_APPROVED quotation too
        card.setStatus("CUSTOMER_APPROVED");
        jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "foreman.qc");

        ArgumentCaptor<PartsIssueRequest> issueCaptor = ArgumentCaptor.forClass(PartsIssueRequest.class);
        verify(partsClient).issueParts(eq(jobCardId), issueCaptor.capture());
        assertEquals(quotationId, issueCaptor.getValue().quotationId());
        assertEquals(1, issueCaptor.getValue().items().size());
        assertEquals("PT-BRAKE-01", issueCaptor.getValue().items().get(0).partNumber());
    }

    @Test
    void blkP5JobCardStartIssuesAndCancelReleasesLinkedPreDeliveryAccessoryParts() {
        UUID jobCardId = UUID.randomUUID();
        UUID salesRequestId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "CUSTOMER_APPROVED");
        card.setServiceType("PERIODIC_MAINTENANCE");
        card.setLeadTechnicianId(UUID.randomUUID());
        card.setPrimaryBayId((short) 4);

        JobTask accessoryTask = approvedTask(UUID.randomUUID(), jobCardId, "Lắp phim cách nhiệt trước bàn giao");
        accessoryTask.setTaskType("MAINTENANCE");
        accessoryTask.setApprovalOrigin("IN_PACKAGE");
        accessoryTask.setApprovalStatus("NOT_REQUIRED");

        PreDeliveryPartsLink link = new PreDeliveryPartsLink();
        link.setSalesRequestId(salesRequestId);
        link.setRequestVersion(1);
        link.setQuotationVersion(1);
        link.setJobCardId(jobCardId);
        link.setResourceType("RESERVATION");
        link.setResourceStatus("ACTIVE");
        link.setPartNumber("ACC-FILM-01");
        link.setQuantity(2);

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(accessoryTask));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of(accessoryTask));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(inv -> inv.getArgument(0));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(quotationRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of());
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));
        when(preDeliveryPartsLinkRepository.findByJobCardIdAndResourceTypeAndResourceStatus(
                jobCardId, "RESERVATION", "ACTIVE")).thenReturn(List.of(link));

        jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "foreman.qc");
        ArgumentCaptor<PartsIssueRequest> issueCaptor = ArgumentCaptor.forClass(PartsIssueRequest.class);
        verify(partsClient).issueParts(eq(jobCardId), issueCaptor.capture());
        assertEquals(salesRequestId, issueCaptor.getValue().quotationId());
        assertEquals("ACC-FILM-01", issueCaptor.getValue().items().get(0).partNumber());
        assertEquals(2, issueCaptor.getValue().items().get(0).quantity());

        when(partsClient.getBackorders(jobCardId)).thenReturn(List.of());
        jobCardService.cancel(jobCardId, "Hủy lắp phụ kiện", "service.advisor");
        ArgumentCaptor<PartsReleaseRequest> releaseCaptor = ArgumentCaptor.forClass(PartsReleaseRequest.class);
        verify(partsClient).releaseParts(eq(jobCardId), releaseCaptor.capture());
        assertEquals(salesRequestId, releaseCaptor.getValue().quotationId());
        assertEquals("RELEASED", link.getResourceStatus());
    }

    @Test
    void blkP3ApproveRevisedQuotationReleasesSupersededReservationBeforeReservingNewQuotation() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID q1Id = UUID.randomUUID();
        UUID q2Id = UUID.randomUUID();
        UUID taskId = UUID.randomUUID();

        JobCard card = jobCard(jobCardId, "QUOTED");
        card.setCustomerId(customerId);
        JobTask task = approvedTask(taskId, jobCardId, "Thay dầu");

        ServiceQuotation q1 = new ServiceQuotation();
        q1.setId(q1Id);
        q1.setJobCardId(jobCardId);
        q1.setQuotationVersion(1);
        q1.setStatus("APPROVED");
        q1.setCurrent(false);
        q1.setPartsReservedAt(LocalDateTime.now().minusHours(1));
        q1.setPartsItems("[{\"partNumber\":\"PT-000001\",\"quantity\":1,\"unitPrice\":150000,\"taskId\":\"" + taskId + "\"}]");

        ServiceQuotation q2 = new ServiceQuotation();
        q2.setId(q2Id);
        q2.setJobCardId(jobCardId);
        q2.setQuotationVersion(2);
        q2.setStatus("SENT_TO_CUSTOMER");
        q2.setCurrent(true);
        q2.setTotalLaborCost(new BigDecimal("200000.00"));
        q2.setTotalPartsCost(new BigDecimal("300000.00"));
        q2.setTaxRate(new BigDecimal("0.10"));
        q2.setPartsItems("[{\"partNumber\":\"PT-000001\",\"quantity\":2,\"unitPrice\":150000,\"taskId\":\"" + taskId + "\"}]");

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(quotationRepository.findById(q2Id)).thenReturn(Optional.of(q2));
        when(quotationRepository.findByIdForUpdate(q2Id)).thenReturn(Optional.of(q2));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(q1, q2));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));
        when(partsClient.getJobCardParts(jobCardId)).thenReturn(List.of());
        when(quotationRepository.saveAndFlush(any(ServiceQuotation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));

        var customerAuth = new UsernamePasswordAuthenticationToken(
                customerId.toString(), "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));

        ServiceQuotation approved = quotationService.approveAsActor(q2Id, customerAuth, null);

        assertEquals("APPROVED", approved.getStatus());
        assertNull(q1.getPartsReservedAt());
        assertNotNull(approved.getPartsReservedAt());

        var order = org.mockito.Mockito.inOrder(partsClient);
        order.verify(partsClient).releaseParts(eq(jobCardId), eq(new PartsReleaseRequest(
                q1Id, 1, "QUOTATION_SUPERSEDED",
                "Giải phóng giữ chỗ báo giá cũ trước khi giữ chỗ báo giá mới")));
        order.verify(partsClient).reserveParts(eq(jobCardId), any(PartsReservationRequest.class));
    }

    @Test
    void blkD1CreateJobCardTreatsInspectionCompletedAsTerminal() {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setCurrentMileage(10_000);
        JobCard newCard = new JobCard();
        newCard.setVin(VIN);
        newCard.setCustomerId(UUID.randomUUID());
        newCard.setIntakeOdometer(12_000);
        newCard.setFuelLevel("HALF");

        when(customerVehicleRepository.existsById(VIN)).thenReturn(true);
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));
        when(jobCardRepository.findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
                eq(VIN), any())).thenReturn(Optional.empty());
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> {
            JobCard saved = inv.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });

        jobCardService.create(newCard, "service.advisor");

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<String>> statusCaptor = ArgumentCaptor.forClass(List.class);
        verify(jobCardRepository).findFirstByVinAndStatusNotInOrderByCreatedAtDesc(eq(VIN), statusCaptor.capture());
        assertTrue(statusCaptor.getValue().contains("INSPECTION_COMPLETED"));
    }

    @Test
    void med10GlobalExceptionHandlerReturns400OnMissingRequestHeaderException() throws Exception {
        GlobalExceptionHandler handler = new GlobalExceptionHandler();
        var methodParam = new org.springframework.core.MethodParameter(
                Object.class.getMethod("toString"), -1);
        MissingRequestHeaderException ex = new MissingRequestHeaderException("Idempotency-Key", methodParam);

        var response = handler.handleBadRequest(ex);

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals(400, response.getBody().status());
        assertEquals("INVALID_REQUEST", response.getBody().code());
        assertTrue(response.getBody().message().contains("Idempotency-Key"));
    }

    @Test
    void fix1FullApproveAfterPartiallyApprovedBumpsVersionAndOnlyCompensatesAfterReserveSucceeds() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID q1Id = UUID.randomUUID();
        UUID task1Id = UUID.randomUUID();
        UUID task2Id = UUID.randomUUID();

        JobCard card = jobCard(jobCardId, "CUSTOMER_APPROVED");
        card.setCustomerId(customerId);
        JobTask task1 = approvedTask(task1Id, jobCardId, "Thay má phanh");
        JobTask task2 = approvedTask(task2Id, jobCardId, "Thay bugi");
        task2.setApprovalStatus("PENDING_APPROVAL");

        ServiceQuotation q1 = new ServiceQuotation();
        q1.setId(q1Id);
        q1.setJobCardId(jobCardId);
        q1.setQuotationVersion(1);
        q1.setStatus("PARTIALLY_APPROVED");
        q1.setCurrent(true);
        q1.setTaxRate(new BigDecimal("0.10"));
        q1.setTotalLaborCost(new BigDecimal("400000.00"));
        q1.setTotalPartsCost(new BigDecimal("600000.00"));
        q1.setPartsReservedAt(LocalDateTime.now().minusMinutes(5));
        q1.setPartsItems("""
                [
                  {"partNumber":"PT-BRAKE-01","quantity":1,"unitPrice":400000,"taskId":"%s"},
                  {"partNumber":"PT-PLUG-01","quantity":4,"unitPrice":50000,"taskId":"%s"}
                ]
                """.formatted(task1Id, task2Id));

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(quotationRepository.findById(q1Id)).thenReturn(Optional.of(q1));
        when(quotationRepository.findByIdForUpdate(q1Id)).thenReturn(Optional.of(q1));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(q1));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task1, task2));
        when(quotationRepository.saveAndFlush(any(ServiceQuotation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));

        var customerAuth = new UsernamePasswordAuthenticationToken(
                customerId.toString(), "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));

        // Case A: reserveParts(v2) throws 409 -> MUST NOT bump version or call releaseParts
        org.mockito.Mockito.doThrow(new BusinessException(
                        HttpStatus.CONFLICT, "PARTS_RESERVATION_CONFLICT", "Thiếu tồn kho PT-PLUG-01"))
                .when(partsClient).reserveParts(eq(jobCardId), any(PartsReservationRequest.class));

        BusinessException shortageEx = assertThrows(BusinessException.class,
                () -> quotationService.approveAsActor(q1Id, customerAuth, null));
        assertEquals("PARTS_RESERVATION_CONFLICT", shortageEx.getCode());
        assertEquals(1, q1.getQuotationVersion());
        verify(partsClient, never()).releaseParts(any(), any());

        // Case B: reserveParts(v2) succeeds -> version bumps to 2 and approves cleanly
        task2.setApprovalStatus("PENDING_APPROVAL");
        org.mockito.Mockito.doNothing().when(partsClient)
                .reserveParts(eq(jobCardId), any(PartsReservationRequest.class));

        ServiceQuotation approved = quotationService.approveAsActor(q1Id, customerAuth, null);
        assertEquals("APPROVED", approved.getStatus());
        assertEquals(2, approved.getQuotationVersion());
        ArgumentCaptor<PartsReservationRequest> reserveCaptor = ArgumentCaptor.forClass(PartsReservationRequest.class);
        verify(partsClient, org.mockito.Mockito.times(2)).reserveParts(eq(jobCardId), reserveCaptor.capture());
        assertEquals(2, reserveCaptor.getValue().quotationVersion());
        assertEquals(2, reserveCaptor.getValue().items().size());

        // Case C: reserveParts(v3) succeeds then DB saveAndFlush fails -> rollback MUST release v3
        q1.setStatus("PARTIALLY_APPROVED");
        q1.setQuotationVersion(2);
        q1.setPartsReservedAt(LocalDateTime.now().minusMinutes(1));
        when(quotationRepository.saveAndFlush(any(ServiceQuotation.class)))
                .thenThrow(new IllegalStateException("DB write failed"));

        assertThrows(IllegalStateException.class,
                () -> quotationService.approveAsActor(q1Id, customerAuth, null));
        ArgumentCaptor<PartsReleaseRequest> releaseCaptor = ArgumentCaptor.forClass(PartsReleaseRequest.class);
        verify(partsClient).releaseParts(eq(jobCardId), releaseCaptor.capture());
        assertEquals(3, releaseCaptor.getValue().quotationVersion());
        assertEquals("APPROVAL_ROLLBACK", releaseCaptor.getValue().reason());
    }

    @Test
    void fix2ApproveRevisedZeroPartQuotationStillReleasesSupersededReservation() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID q1Id = UUID.randomUUID();
        UUID q2Id = UUID.randomUUID();
        UUID taskId = UUID.randomUUID();

        JobCard card = jobCard(jobCardId, "QUOTED");
        card.setCustomerId(customerId);
        JobTask task = approvedTask(taskId, jobCardId, "Kiểm tra công thợ không cần phụ tùng");

        ServiceQuotation q1 = new ServiceQuotation();
        q1.setId(q1Id);
        q1.setJobCardId(jobCardId);
        q1.setQuotationVersion(1);
        q1.setStatus("APPROVED");
        q1.setCurrent(false);
        q1.setPartsReservedAt(LocalDateTime.now().minusHours(1));
        q1.setPartsItems("[{\"partNumber\":\"PT-000001\",\"quantity\":2,\"unitPrice\":150000,\"taskId\":\"" + taskId + "\"}]");

        ServiceQuotation q2 = new ServiceQuotation();
        q2.setId(q2Id);
        q2.setJobCardId(jobCardId);
        q2.setQuotationVersion(2);
        q2.setStatus("SENT_TO_CUSTOMER");
        q2.setCurrent(true);
        q2.setTotalLaborCost(new BigDecimal("200000.00"));
        q2.setTotalPartsCost(BigDecimal.ZERO);
        q2.setTaxRate(new BigDecimal("0.10"));
        q2.setPartsItems("[]");

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(quotationRepository.findById(q2Id)).thenReturn(Optional.of(q2));
        when(quotationRepository.findByIdForUpdate(q2Id)).thenReturn(Optional.of(q2));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(q1, q2));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));
        when(partsClient.getJobCardParts(jobCardId)).thenReturn(List.of());
        when(quotationRepository.saveAndFlush(any(ServiceQuotation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));

        var customerAuth = new UsernamePasswordAuthenticationToken(
                customerId.toString(), "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));

        ServiceQuotation approved = quotationService.approveAsActor(q2Id, customerAuth, null);

        assertEquals("APPROVED", approved.getStatus());
        assertNull(q1.getPartsReservedAt());
        assertNull(approved.getPartsReservedAt());
        verify(partsClient).releaseParts(eq(jobCardId), eq(new PartsReleaseRequest(
                q1Id, 1, "QUOTATION_SUPERSEDED",
                "Giải phóng giữ chỗ báo giá cũ trước khi giữ chỗ báo giá mới")));
        verify(partsClient, never()).reserveParts(any(), any());
    }

    @Test
    void fix3ItemLevelApproveOnRevisedQuotationReleasesPriorReservationBeforeReserving() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID q1Id = UUID.randomUUID();
        UUID q2Id = UUID.randomUUID();
        UUID task1Id = UUID.randomUUID();
        UUID task2Id = UUID.randomUUID();

        JobCard card = jobCard(jobCardId, "QUOTED");
        card.setCustomerId(customerId);
        JobTask task1 = approvedTask(task1Id, jobCardId, "Thay lọc gió mới");
        task1.setApprovalOrigin("INSPECTION_FINDING");
        task1.setApprovalStatus("PENDING_APPROVAL");
        JobTask task2 = approvedTask(task2Id, jobCardId, "Thay bugi mới");
        task2.setApprovalOrigin("INSPECTION_FINDING");
        task2.setApprovalStatus("PENDING_APPROVAL");

        ServiceQuotation q1 = new ServiceQuotation();
        q1.setId(q1Id);
        q1.setJobCardId(jobCardId);
        q1.setQuotationVersion(1);
        q1.setStatus("APPROVED");
        q1.setCurrent(false);
        q1.setPartsReservedAt(LocalDateTime.now().minusHours(1));
        q1.setPartsItems("[{\"partNumber\":\"PT-OLD-01\",\"quantity\":1,\"unitPrice\":100000,\"taskId\":\"" + task1Id + "\"}]");

        ServiceQuotation q2 = new ServiceQuotation();
        q2.setId(q2Id);
        q2.setJobCardId(jobCardId);
        q2.setQuotationVersion(2);
        q2.setStatus("SENT_TO_CUSTOMER");
        q2.setCurrent(true);
        q2.setTaxRate(new BigDecimal("0.10"));
        q2.setTotalLaborCost(new BigDecimal("400000.00"));
        q2.setTotalPartsCost(new BigDecimal("450000.00"));
        q2.setPartsItems("""
                [
                  {"partNumber":"PT-NEW-01","quantity":1,"unitPrice":250000,"taskId":"%s"},
                  {"partNumber":"PT-NEW-02","quantity":1,"unitPrice":200000,"taskId":"%s"}
                ]
                """.formatted(task1Id, task2Id));

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByIdForUpdate(task1Id)).thenReturn(Optional.of(task1));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task1, task2));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(q1, q2));
        when(partsClient.getJobCardParts(jobCardId)).thenReturn(List.of());

        var customerAuth = new UsernamePasswordAuthenticationToken(
                customerId.toString(), "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));

        jobTaskService.approve(jobCardId, task1Id, new JobTaskApprovalRequest("APPROVED", null), customerAuth);

        assertEquals("PARTIALLY_APPROVED", q2.getStatus());
        assertNull(q1.getPartsReservedAt());
        assertNotNull(q2.getPartsReservedAt());

        var order = org.mockito.Mockito.inOrder(partsClient);
        order.verify(partsClient).releaseParts(eq(jobCardId), eq(new PartsReleaseRequest(
                q1Id, 1, "QUOTATION_SUPERSEDED",
                "Giải phóng giữ chỗ báo giá cũ trước khi giữ chỗ báo giá mới")));
        order.verify(partsClient).reserveParts(eq(jobCardId), any(PartsReservationRequest.class));
    }

    private JobCard jobCard(UUID id, String status) {
        JobCard card = new JobCard();
        card.setId(id);
        card.setJobCardNumber("JC-PR1-TEST");
        card.setVin(VIN);
        card.setCustomerId(UUID.randomUUID());
        card.setServiceType("GENERAL_REPAIR");
        card.setBillingMode("CUSTOMER_PAY");
        card.setStatus(status);
        return card;
    }

    private JobTask approvedTask(UUID taskId, UUID jobCardId, String name) {
        JobTask task = new JobTask();
        task.setId(taskId);
        task.setJobCardId(jobCardId);
        task.setTaskName(name);
        task.setBillingParty("CUSTOMER");
        task.setTaskType("REPAIR");
        task.setApprovalOrigin("RECEPTION_ADDON");
        task.setApprovalStatus("APPROVED");
        task.setStatus("PENDING");
        task.setStandardLaborHours(BigDecimal.ONE);
        task.setHourlyRate(new BigDecimal("200000"));
        return task;
    }
}
