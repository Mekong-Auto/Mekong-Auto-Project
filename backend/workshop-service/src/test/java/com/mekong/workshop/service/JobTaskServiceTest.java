package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardChangeLogRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.dto.ServiceProgressEvent;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import com.mekong.workshop.exception.BusinessException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.times;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;

class JobTaskServiceTest {

    private static final String TOPIC = "/topic/service-progress";
    private static final List<String> OCCUPYING_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");

    private final JobTaskRepository jobTaskRepository = mock(JobTaskRepository.class);
    private final JobCardRepository jobCardRepository = mock(JobCardRepository.class);
    private final CustomerVehicleRepository customerVehicleRepository = mock(CustomerVehicleRepository.class);
    private final JobCardChangeLogRepository changeLogRepository = mock(JobCardChangeLogRepository.class);
    private final JobCardStatusHistoryRepository statusHistoryRepository =
            mock(JobCardStatusHistoryRepository.class);
    private final ServiceQuotationRepository quotationRepository = mock(ServiceQuotationRepository.class);
    private final ServiceBayRepository serviceBayRepository = mock(ServiceBayRepository.class);
    private final WorkshopPersonnelRepository personnelRepository = mock(WorkshopPersonnelRepository.class);
    private final ServiceOperationRepository operationRepository = mock(ServiceOperationRepository.class);
    private final WarrantyClaimRepository warrantyClaimRepository = mock(WarrantyClaimRepository.class);
    private final SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
    private final JobCardService jobCardService = mock(JobCardService.class);
    private final JobTaskService jobTaskService =
            new JobTaskService(jobTaskRepository, jobCardRepository, customerVehicleRepository,
                    changeLogRepository, quotationRepository, serviceBayRepository, personnelRepository,
                    operationRepository, messagingTemplate);

    private UUID taskId;
    private UUID jobCardId;
    private JobTask task;
    private JobCard jobCard;

    @BeforeEach
    void setUp() {
        jobTaskService.setWarrantyClaimRepository(warrantyClaimRepository);
        jobTaskService.setJobCardService(jobCardService);
        jobTaskService.setStatusHistoryRepository(statusHistoryRepository);
        taskId = UUID.randomUUID();
        jobCardId = UUID.randomUUID();
        jobCard = new JobCard();
        jobCard.setId(jobCardId);
        jobCard.setStatus("INTAKE");
        jobCard.setVin("RL4BZ3CDX00000001");
        jobCard.setIntakeOdometer(12000);
        jobCard.setFuelLevel("HALF");
        jobCard.setInitialSymptoms("Brake noise");
        jobCard.setServiceAdvisorId(UUID.randomUUID());
        jobCard.setForemanId(UUID.randomUUID());
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        task = new JobTask();
        task.setId(taskId);
        task.setJobCardId(jobCardId);
        task.setStatus("PENDING");
        when(jobTaskRepository.findByIdForUpdate(taskId)).thenReturn(Optional.of(task));
    }

    @Test
    void doesNotDispatchWarrantyTaskUntilClaimIsApproved() {
        Long claimId = 42L;
        jobCard.setWarrantyClaimId(claimId);
        task.setBillingParty("WARRANTY");
        when(warrantyClaimRepository.findById(claimId)).thenReturn(Optional.of(
                warrantyClaim("PENDING_APPROVAL")));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, (short) 1));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("WARRANTY_CLAIM_NOT_APPROVED", exception.getCode());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void warrantyTaskIsZeroRatedAndNeedsNoCustomerApproval() {
        jobCard.setWarrantyClaimId(42L);
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));
        JobTask created = jobTaskService.create(jobCardId, new com.mekong.workshop.dto.JobTaskCreateRequest(
                "Warranty repair", null, new java.math.BigDecimal("1.5"),
                new java.math.BigDecimal("250000"), "REPAIR", "PENDING_APPROVAL",
                "RECEPTION_REQUEST", null, null, null, "WARRANTY"), "advisor");

        assertEquals("WARRANTY", created.getBillingParty());
        assertEquals(java.math.BigDecimal.ZERO, created.getHourlyRate());
        assertEquals("NOT_REQUIRED", created.getApprovalStatus());
    }

    private WarrantyClaim warrantyClaim(String status) {
        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(42L);
        claim.setVin("RL4BZ3CDX00000001");
        claim.setStatus(status);
        return claim;
    }

    @Test
    void rejectsTechnicianAlreadyAssignedToAnotherOccupyingTask() {
        UUID technicianId = UUID.randomUUID();
        Short bayId = 1;
        when(personnelRepository.findByIdForUpdate(technicianId)).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "Kỹ thuật viên", "TECHNICIAN")));
        when(jobTaskRepository.existsByTechnicianIdAndStatusInAndJobCardIdNot(
                technicianId, OCCUPYING_STATUSES, jobCardId)).thenReturn(true);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.assign(jobCardId, taskId, technicianId, bayId));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertEquals("Kỹ thuật viên đang bận", exception.getReason());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void rejectsBayAlreadyAssignedToAnotherOccupyingTask() {
        Short bayId = 1;
        when(serviceBayRepository.findActiveByIdForUpdate(bayId))
                .thenReturn(Optional.of(new com.mekong.workshop.entity.ServiceBay()));
        when(jobTaskRepository.existsByBayIdAndStatusInAndJobCardIdNot(bayId, OCCUPYING_STATUSES, jobCardId))
                .thenReturn(true);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, bayId));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertEquals("Khoang sửa chữa đang bận", exception.getReason());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void rejectsAssignmentToPersonnelWithoutTechnicianRole() {
        UUID advisorId = UUID.randomUUID();
        when(personnelRepository.findByIdForUpdate(advisorId)).thenReturn(Optional.of(
                new WorkshopPersonnel(advisorId, "Cố vấn", "SERVICE_ADVISOR")));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.assign(jobCardId, taskId, advisorId, (short) 1));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void rejectsDispatchingDiagnosisWhileApprovalIsPending() {
        task.setTaskType("DIAGNOSIS");
        task.setApprovalStatus("PENDING_APPROVAL");

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, (short) 1));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("JOB_TASK_APPROVAL_REQUIRED", exception.getCode());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void rejectsAssignmentWithoutBayEvenWhenTechnicianIsProvided() {
        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobTaskService.assign(jobCardId, taskId, UUID.randomUUID(), null));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatus());
        assertEquals("ASSIGNMENT_BAY_REQUIRED", exception.getCode());
        verifyNoInteractions(jobTaskRepository);
    }

    @Test
    void allowsTechnicianAfterAnotherJobCardReachesQcPending() {
        UUID technicianId = UUID.randomUUID();
        Short bayId = 1;
        task.setApprovalStatus("NOT_REQUIRED");
        when(personnelRepository.findByIdForUpdate(technicianId)).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "Kỹ thuật viên", "TECHNICIAN")));
        when(jobCardRepository.countActiveJobCardsUsingTechnician(
                technicianId, jobCardId, List.of("IN_PROGRESS")))
                .thenReturn(0L);
        when(serviceBayRepository.findActiveByIdForUpdate(bayId))
                .thenReturn(Optional.of(new com.mekong.workshop.entity.ServiceBay()));
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask assigned = jobTaskService.assign(jobCardId, taskId, technicianId, bayId);

        assertEquals(technicianId, assigned.getTechnicianId());
        assertEquals(bayId, assigned.getBayId());
        assertEquals("DISPATCHED", assigned.getStatus());
        verify(jobTaskRepository).save(task);
    }

    @Test
    void rejectsBayBusyOnAnotherQcPendingJobCard() {
        Short bayId = 1;
        when(serviceBayRepository.findActiveByIdForUpdate(bayId))
                .thenReturn(Optional.of(new com.mekong.workshop.entity.ServiceBay()));
        when(jobCardRepository.countActiveJobCardsUsingBay(
                bayId, jobCardId, List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED")))
                .thenReturn(1L);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, bayId));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertEquals("Khoang sửa chữa đang bận", exception.getReason());
        verify(jobTaskRepository, never()).save(task);
    }


    @Test
    void rejectsAssignmentWhenJobCardIsIncomplete() {
        jobCard.setInitialSymptoms(" ");

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, (short) 1));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        assertEquals("JOB_CARD_INCOMPLETE", exception.getCode());
        assertEquals(List.of("initialSymptoms"), exception.getDetails().get("missingFields"));
        verify(jobTaskRepository, never()).findByIdForUpdate(taskId);
    }

    @Test
    void rejectsAssignmentWhenJobCardIsNotDispatchable() {
        jobCard.setStatus("QUOTED");

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, (short) 1));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("JOB_CARD_QUOTATION_LOCKED", exception.getCode());
        verify(jobTaskRepository, never()).findByIdForUpdate(taskId);
    }

    @Test
    void rejectsAssignmentWhenTaskWasRejectedByCustomer() {
        task.setApprovalStatus("REJECTED");

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, (short) 1));

        assertEquals("JOB_TASK_APPROVAL_REJECTED", exception.getCode());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void allowsReusingTechnicianAndBayAcrossTasksOnSameJobCard() {
        UUID technicianId = UUID.randomUUID();
        Short bayId = 1;
        jobCard.setLeadTechnicianId(technicianId);
        jobCard.setPrimaryBayId(bayId);
        task.setTechnicianId(technicianId);
        task.setBayId(bayId);
        when(personnelRepository.findByIdForUpdate(technicianId)).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "Kỹ thuật viên", "TECHNICIAN")));
        when(serviceBayRepository.findActiveByIdForUpdate(bayId))
                .thenReturn(Optional.of(new com.mekong.workshop.entity.ServiceBay()));
        when(jobTaskRepository.existsByTechnicianIdAndStatusInAndJobCardIdNot(
                technicianId, OCCUPYING_STATUSES, jobCardId)).thenReturn(false);
        when(jobTaskRepository.existsByBayIdAndStatusInAndJobCardIdNot(
                bayId, OCCUPYING_STATUSES, jobCardId)).thenReturn(false);
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask result = jobTaskService.assign(jobCardId, taskId, technicianId, bayId);

        assertSame(task, result);
        assertEquals(technicianId, task.getTechnicianId());
        assertEquals(bayId, task.getBayId());
        assertEquals("DISPATCHED", task.getStatus());
        verify(jobTaskRepository).findByIdForUpdate(taskId);
        verify(personnelRepository).findByIdForUpdate(technicianId);
        verify(serviceBayRepository).findActiveByIdForUpdate(bayId);
        verify(jobTaskRepository).existsByTechnicianIdAndStatusInAndJobCardIdNot(
                technicianId, OCCUPYING_STATUSES, jobCardId);
        verify(jobTaskRepository).existsByBayIdAndStatusInAndJobCardIdNot(bayId, OCCUPYING_STATUSES, jobCardId);
        verify(jobTaskRepository).save(task);
    }

    @Test
    void rejectsMissingOrInactiveBayBeforeCheckingTaskConflicts() {
        Short bayId = 99;
        when(serviceBayRepository.findActiveByIdForUpdate(bayId)).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, bayId));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertEquals("Khoang sửa chữa không tồn tại hoặc không hoạt động", exception.getReason());
        verify(jobTaskRepository, never()).existsByBayIdAndStatusInAndJobCardIdNot(any(), any(), any());
    }

    @Test
    void technicianCanListOnlyTheirAssignedTasks() {
        UUID technicianAId = UUID.randomUUID();
        WorkshopPersonnel technicianA = new WorkshopPersonnel(
                technicianAId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01");
        task.setJobCardId(jobCardId);
        task.setTechnicianId(technicianAId);
        task.setStatus("DISPATCHED");
        jobCard.setHandedOffAt(java.time.LocalDateTime.now());
        when(jobCardRepository.findAllById(any())).thenReturn(List.of(jobCard));
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(technicianA));
        when(jobTaskRepository.findByTechnicianId(technicianAId)).thenReturn(List.of(task));
        when(jobTaskRepository.findByJobCardIdIn(List.of(jobCardId))).thenReturn(List.of(task));

        List<JobTask> result = jobTaskService.getByTechnician(technicianAId, technicianAuthentication("tech.staff01"));

        assertEquals(List.of(task), result);
        verify(jobTaskRepository).findByTechnicianId(technicianAId);
        verify(jobTaskRepository, never()).findAll();
    }

    @Test
    void technicianCardTaskListExcludesTasksAssignedToOthers() {
        UUID technicianAId = UUID.randomUUID();
        UUID technicianBId = UUID.randomUUID();
        WorkshopPersonnel technicianA = new WorkshopPersonnel(
                technicianAId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01");
        JobTask taskAssignedToA = new JobTask();
        taskAssignedToA.setId(UUID.randomUUID());
        taskAssignedToA.setJobCardId(jobCardId);
        taskAssignedToA.setTechnicianId(technicianAId);
        taskAssignedToA.setStatus("DISPATCHED");
        JobTask taskAssignedToB = new JobTask();
        taskAssignedToB.setId(UUID.randomUUID());
        taskAssignedToB.setJobCardId(jobCardId);
        taskAssignedToB.setTechnicianId(technicianBId);
        taskAssignedToB.setStatus("DISPATCHED");
        jobCard.setHandedOffAt(java.time.LocalDateTime.now());
        when(jobCardRepository.findAllById(any())).thenReturn(List.of(jobCard));
        when(jobTaskRepository.findByTechnicianId(technicianAId)).thenReturn(List.of(taskAssignedToA));
        when(jobTaskRepository.findByJobCardIdIn(List.of(jobCardId)))
                .thenReturn(List.of(taskAssignedToA, taskAssignedToB));
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(technicianA));

        List<JobTask> visible = jobTaskService.getByJobCard(jobCardId, technicianAuthentication("tech.staff01"));

        assertEquals(List.of(taskAssignedToA), visible);
    }

    @Test
    void jwtSubjectUuidFallsBackToUsernameForTechnicianTaskAccess() {
        UUID technicianId = UUID.randomUUID();
        WorkshopPersonnel technician = new WorkshopPersonnel(
                technicianId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01");
        task.setTechnicianId(technicianId);
        task.setStatus("DISPATCHED");
        jobCard.setHandedOffAt(java.time.LocalDateTime.now());
        when(personnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "tech.staff01", "TECHNICIAN")).thenReturn(Optional.of(technician));
        when(jobTaskRepository.findByTechnicianId(technicianId)).thenReturn(List.of(task));
        when(jobCardRepository.findAllById(any())).thenReturn(List.of(jobCard));
        when(jobTaskRepository.findByJobCardIdIn(List.of(jobCardId))).thenReturn(List.of(task));

        Jwt jwt = Jwt.withTokenValue("test-token")
                .header("alg", "none")
                .subject(UUID.randomUUID().toString())
                .claim("username", "unmatched.login")
                .claim("preferred_username", "tech.staff01")
                .build();
        var authentication = new JwtAuthenticationToken(
                jwt, List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));

        assertEquals(List.of(task), jobTaskService.getByJobCard(jobCardId, authentication));
    }

    @Test
    void identitySystemAdminAndGeneralManagerCanReadJobCardTasks() {
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of());

        for (String role : List.of("SYSTEM_ADMIN", "GENERAL_MANAGER")) {
            var authentication = new UsernamePasswordAuthenticationToken(
                    role.toLowerCase(), "password",
                    List.of(new SimpleGrantedAuthority("ROLE_" + role)));

            assertEquals(List.of(), jobTaskService.getByJobCard(jobCardId, authentication));
        }

        verify(jobTaskRepository, org.mockito.Mockito.times(2)).findByJobCardId(jobCardId);
    }

    @Test
    void technicianTaskFeedIncludesTasksForVehicleWhereTheyAreHelper() {
        UUID helperId = UUID.randomUUID();
        UUID assignedTechnicianId = UUID.randomUUID();
        jobCard.setHandedOffAt(java.time.LocalDateTime.now());
        jobCard.setHelperTechnicianId(helperId);
        task.setTechnicianId(assignedTechnicianId);
        task.setStatus("DISPATCHED");
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(
                new WorkshopPersonnel(helperId, "Kỹ thuật viên phụ", "TECHNICIAN", "tech.staff01")));
        when(jobCardRepository.findByLeadTechnicianIdOrHelperTechnicianId(helperId, helperId))
                .thenReturn(List.of(jobCard));
        when(jobCardRepository.findAllById(any())).thenReturn(List.of(jobCard));
        when(jobTaskRepository.findByJobCardIdIn(List.of(jobCardId))).thenReturn(List.of(task));

        assertEquals(List.of(task), jobTaskService.getByTechnician(null, technicianAuthentication("tech.staff01")));
    }

    @Test
    void technicianCannotRequestAnotherTechniciansTaskList() {
        UUID technicianAId = UUID.randomUUID();
        UUID technicianBId = UUID.randomUUID();
        when(personnelRepository.findByLoginUsername("tech.staff01"))
                .thenReturn(Optional.of(new WorkshopPersonnel(
                        technicianAId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01")));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.getByTechnician(technicianBId, technicianAuthentication("tech.staff01")));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
        verify(jobTaskRepository, never()).findByTechnicianId(any());
    }

    @Test
    void technicianTaskListUsesRepositoryPaginationAndDateFilters() {
        var manager = new UsernamePasswordAuthenticationToken("manager", "password",
                List.of(new SimpleGrantedAuthority("ROLE_MANAGER")));
        LocalDate fromDate = LocalDate.of(2026, 12, 1);
        LocalDate toDate = LocalDate.of(2026, 12, 7);
        var pageable = PageRequest.of(1, 10);
        var expected = new PageImpl<JobTask>(List.of(), pageable, 11);
        when(jobTaskRepository.findTechnicianTasksForList(
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")), eq(false),
                eq(false), eq(true), eq("FINISHED"),
                eq(true), eq(fromDate.atStartOfDay()),
                eq(true), eq(toDate.plusDays(1).atStartOfDay()), eq(true),
                any(LocalDateTime.class), eq(List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED")),
                eq(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED")), eq(pageable)))
                .thenReturn(expected);

        var result = jobTaskService.getTechnicianTasksForList(
                null, "finished", fromDate, toDate, false, false, pageable, manager);

        assertEquals(11, result.getTotalElements());
        assertEquals(1, result.getNumber());
        verify(jobTaskRepository).findTechnicianTasksForList(
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")), eq(false),
                eq(false), eq(true), eq("FINISHED"),
                eq(true), eq(fromDate.atStartOfDay()),
                eq(true), eq(toDate.plusDays(1).atStartOfDay()), eq(true),
                any(LocalDateTime.class), eq(List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED")),
                eq(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED")), eq(pageable));
    }

    @Test
    void technicianTaskListBatchEnrichesJobCardAndVehicleFields() {
        UUID firstCardId = UUID.randomUUID();
        UUID secondCardId = UUID.randomUUID();
        String firstVin = "RL4BZ3CDX00000001";
        String secondVin = "RL4BZ3CDX00000002";
        JobCard firstCard = new JobCard();
        firstCard.setId(firstCardId);
        firstCard.setVin(firstVin);
        firstCard.setJobCardNumber("JC-001");
        JobCard secondCard = new JobCard();
        secondCard.setId(secondCardId);
        secondCard.setVin(secondVin);
        secondCard.setJobCardNumber("JC-002");
        JobTask firstTask = new JobTask();
        firstTask.setId(UUID.randomUUID());
        firstTask.setJobCardId(firstCardId);
        firstTask.setTaskName("Replace filter");
        JobTask secondTask = new JobTask();
        secondTask.setId(UUID.randomUUID());
        secondTask.setJobCardId(secondCardId);
        secondTask.setTaskName("Inspect brakes");
        var pageable = PageRequest.of(0, 10);
        when(jobTaskRepository.findTechnicianTasksForList(
                any(UUID.class), any(UUID.class), anyBoolean(), anyBoolean(), anyBoolean(), anyString(),
                anyBoolean(), any(LocalDateTime.class), anyBoolean(), any(LocalDateTime.class),
                anyBoolean(), any(LocalDateTime.class), anyList(), anyList(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(firstTask, secondTask), pageable, 2));
        when(jobCardRepository.findAllById(any()))
                .thenReturn(List.of(firstCard, secondCard));
        CustomerVehicle firstVehicle = new CustomerVehicle();
        firstVehicle.setVin(firstVin);
        firstVehicle.setBrand("Toyota");
        firstVehicle.setModel("Corolla");
        firstVehicle.setLicensePlate("51A00001");
        firstVehicle.setCustomerName("Customer One");
        CustomerVehicle secondVehicle = new CustomerVehicle();
        secondVehicle.setVin(secondVin);
        secondVehicle.setBrand("Honda");
        secondVehicle.setModel("Civic");
        secondVehicle.setLicensePlate("51A00002");
        secondVehicle.setCustomerName("Customer Two");
        when(customerVehicleRepository.findByVinIn(anyList()))
                .thenReturn(List.of(firstVehicle, secondVehicle));
        var manager = new UsernamePasswordAuthenticationToken("manager", "password",
                List.of(new SimpleGrantedAuthority("ROLE_MANAGER")));

        var result = jobTaskService.getTechnicianTasksForList(
                null, null, null, null, true, false, pageable, manager);

        assertEquals(2, result.getContent().size());
        var firstResponse = result.getContent().get(0);
        assertEquals("Toyota Corolla", firstResponse.vehicleModel());
        assertEquals("51A00001", firstResponse.licensePlate());
        assertEquals(firstVin, firstResponse.vin());
        assertEquals("JC-001", firstResponse.jobCardNumber());
        assertEquals("Customer One", firstResponse.customerName());
        var secondResponse = result.getContent().get(1);
        assertEquals("Honda Civic", secondResponse.vehicleModel());
        assertEquals("51A00002", secondResponse.licensePlate());
        assertEquals(secondVin, secondResponse.vin());
        assertEquals("JC-002", secondResponse.jobCardNumber());
        assertEquals("Customer Two", secondResponse.customerName());
        assertEquals(2, result.getTotalElements());
        assertEquals(0, result.getNumber());
        verify(jobCardRepository, times(1)).findAllById(any());
        verify(customerVehicleRepository, times(1)).findByVinIn(anyList());
    }

    @Test
    void technicianCanIncludeFinishedTasksInPaginatedHistory() {
        UUID technicianId = UUID.randomUUID();
        var technician = technicianAuthentication("tech.staff01");
        var pageable = PageRequest.of(0, 25);
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01")));
        when(jobTaskRepository.findTechnicianTasksForList(
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(technicianId), eq(true), eq(false), eq(false), eq(""),
                eq(false), any(LocalDateTime.class), eq(false), any(LocalDateTime.class), eq(true),
                any(LocalDateTime.class), eq(List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED")),
                eq(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED")), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(), pageable, 0));

        var result = jobTaskService.getTechnicianTasksForList(
                null, null, null, null, false, true, pageable, technician);

        assertEquals(0, result.getTotalElements());
        verify(jobTaskRepository).findTechnicianTasksForList(
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(technicianId), eq(true), eq(false), eq(false), eq(""),
                eq(false), any(LocalDateTime.class), eq(false), any(LocalDateTime.class), eq(true),
                any(LocalDateTime.class), eq(List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED")),
                eq(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED")), eq(pageable));
    }

    @Test
    void technicianLoginUsesAssignedTaskScopeEvenIfTokenAlsoHasManagementRole() {
        UUID technicianId = UUID.randomUUID();
        var advisorToken = new UsernamePasswordAuthenticationToken(
                "tech.staff01", "password",
                List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));
        var pageable = PageRequest.of(0, 20);
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01")));
        when(jobTaskRepository.findTechnicianTasksForList(
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(technicianId), eq(true), eq(false), eq(false), eq(""),
                eq(false), any(LocalDateTime.class), eq(false), any(LocalDateTime.class), eq(true),
                any(LocalDateTime.class), eq(List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED")),
                eq(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED")), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(), pageable, 0));

        var result = jobTaskService.getTechnicianTasksForList(
                null, null, null, null, false, true, pageable, advisorToken);

        assertEquals(0, result.getTotalElements());
        verify(jobTaskRepository).findTechnicianTasksForList(
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(technicianId), eq(true), eq(false), eq(false), eq(""),
                eq(false), any(LocalDateTime.class), eq(false), any(LocalDateTime.class), eq(true),
                any(LocalDateTime.class), eq(List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED")),
                eq(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED")), eq(pageable));
    }

    @Test
    void technicianCannotUpdateTaskAssignedToAnotherTechnician() {
        UUID technicianAId = UUID.randomUUID();
        task.setTechnicianId(UUID.randomUUID());
        when(personnelRepository.findByLoginUsername("tech.staff01"))
                .thenReturn(Optional.of(new WorkshopPersonnel(
                        technicianAId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01")));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.updateStatus(jobCardId, taskId, "PAUSED",
                        technicianAuthentication("tech.staff01")));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
        verify(jobTaskRepository, never()).save(task);
        verifyNoInteractions(messagingTemplate);
    }

    @Test
    void technicianCanUpdateOnlyNotesOnTheirAssignedTask() {
        UUID technicianId = UUID.randomUUID();
        task.setTechnicianId(technicianId);
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01")));
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask updated = jobTaskService.update(jobCardId, taskId,
                new com.mekong.workshop.dto.JobTaskUpdateRequest(null, null, null, "Đã kiểm tra"),
                technicianAuthentication("tech.staff01"));

        assertSame(task, updated);
        assertEquals("Đã kiểm tra", updated.getNotes());
        verify(jobTaskRepository).save(task);
        verify(changeLogRepository).save(any(com.mekong.workshop.entity.JobCardChangeLog.class));
    }

    @Test
    void technicianCannotChangeLaborFieldsOrWriteNotesOnAnotherTask() {
        UUID technicianId = UUID.randomUUID();
        task.setTechnicianId(UUID.randomUUID());
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01")));

        ResponseStatusException ownership = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.update(jobCardId, taskId,
                        new com.mekong.workshop.dto.JobTaskUpdateRequest(null, null, null, "Kết quả"),
                        technicianAuthentication("tech.staff01")));
        assertEquals(HttpStatus.FORBIDDEN, ownership.getStatusCode());

        task.setTechnicianId(technicianId);
        BusinessException fields = assertThrows(BusinessException.class,
                () -> jobTaskService.update(jobCardId, taskId,
                        new com.mekong.workshop.dto.JobTaskUpdateRequest(
                                null, null, java.math.BigDecimal.ONE, "Kết quả"),
                        technicianAuthentication("tech.staff01")));
        assertEquals("TECHNICIAN_NOTES_ONLY", fields.getCode());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void rejectsStartingTasksThatArePendingOrRejectedByTheCustomer() {
        var foreman = foremanAuthentication();
        for (String approvalStatus : List.of("PENDING_APPROVAL", "REJECTED")) {
            task.setApprovalStatus(approvalStatus);

            BusinessException exception = assertThrows(BusinessException.class,
                    () -> jobTaskService.updateStatus(jobCardId, taskId, "IN_PROGRESS", foreman));

            assertEquals(HttpStatus.CONFLICT, exception.getStatus());
            assertEquals("REJECTED".equals(approvalStatus)
                    ? "JOB_TASK_APPROVAL_REJECTED" : "JOB_TASK_APPROVAL_REQUIRED", exception.getCode());
        }
        verify(jobTaskRepository, never()).save(task);
        verifyNoInteractions(messagingTemplate);
    }

    @Test
    void rejectsStartingOrFinishingUnassignedTasksEvenForManagementRoles() {
        task.setApprovalStatus("APPROVED");
        var foreman = foremanAuthentication();

        for (String status : List.of("IN_PROGRESS", "FINISHED")) {
            BusinessException exception = assertThrows(BusinessException.class,
                    () -> jobTaskService.updateStatus(jobCardId, taskId, status, foreman));

            assertEquals(HttpStatus.CONFLICT, exception.getStatus());
            assertEquals("JOB_TASK_ASSIGNMENT_REQUIRED", exception.getCode());
        }

        verify(jobTaskRepository, never()).save(task);
        verifyNoInteractions(messagingTemplate);
    }

    @Test
    void technicianLoginCannotUseManagementRoleToUpdateAnUnassignedTask() {
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(
                new WorkshopPersonnel(UUID.randomUUID(), "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01")));
        var token = new UsernamePasswordAuthenticationToken(
                "tech.staff01", "password",
                List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.updateStatus(jobCardId, taskId, "IN_PROGRESS", token));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
        verify(jobTaskRepository, never()).save(task);
        verifyNoInteractions(messagingTemplate);
    }

    @Test
    void rejectsTaskStatusUpdatesWhenJobCardIsLocked() {
        var foreman = foremanAuthentication();
        for (String cardStatus : List.of("QUOTED", "CANCELLED", "COMPLETED", "CLOSED", "PAYMENT_PENDING")) {
            jobCard.setStatus(cardStatus);

            BusinessException exception = assertThrows(BusinessException.class,
                    () -> jobTaskService.updateStatus(jobCardId, taskId, "IN_PROGRESS", foreman));

            assertEquals(HttpStatus.CONFLICT, exception.getStatus());
            assertEquals("JOB_CARD_INVALID_STATE", exception.getCode());
        }
        verify(jobTaskRepository, never()).findByIdForUpdate(taskId);
        verify(jobTaskRepository, never()).save(any());
    }

    @Test
    void assignedTechnicianStatusUpdatePublishesProgressEvent() {
        UUID technicianAId = UUID.randomUUID();
        task.setTechnicianId(technicianAId);
        task.setStatus("IN_PROGRESS");
        when(personnelRepository.findByLoginUsername("tech.staff01"))
                .thenReturn(Optional.of(new WorkshopPersonnel(
                        technicianAId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01")));
        when(jobTaskRepository.save(task)).thenReturn(task);

        jobTaskService.updateStatus(jobCardId, taskId, "PAUSED", technicianAuthentication("tech.staff01"));

        verify(jobTaskRepository).save(task);
        verify(messagingTemplate).convertAndSend(eq(TOPIC), any(ServiceProgressEvent.class));
    }

    @Test
    void foremanCanUpdateAnotherTechniciansTask() {
        task.setTechnicianId(UUID.randomUUID());
        task.setStatus("IN_PROGRESS");
        when(jobTaskRepository.save(task)).thenReturn(task);
        var foreman = new UsernamePasswordAuthenticationToken("foreman.qc", "password",
                List.of(new SimpleGrantedAuthority("ROLE_FOREMAN_QC")));

        JobTask updated = jobTaskService.updateStatus(jobCardId, taskId, "PAUSED", foreman);

        assertSame(task, updated);
        verify(jobTaskRepository).save(task);
        verify(messagingTemplate).convertAndSend(eq(TOPIC), any(ServiceProgressEvent.class));
    }

    @Test
    void assigningTaskPublishesDispatchEvent() {
        UUID technicianBId = UUID.randomUUID();
        Short bayId = 4;
        when(personnelRepository.findByIdForUpdate(technicianBId)).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianBId, "Kỹ thuật viên B", "TECHNICIAN")));
        when(serviceBayRepository.findActiveByIdForUpdate(bayId))
                .thenReturn(Optional.of(new com.mekong.workshop.entity.ServiceBay()));
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask assigned = jobTaskService.assign(jobCardId, taskId, technicianBId, bayId, "foreman.qc");

        assertSame(task, assigned);
        assertEquals(technicianBId, assigned.getTechnicianId());
        assertEquals(bayId, assigned.getBayId());
        assertEquals("DISPATCHED", assigned.getStatus());
        verify(messagingTemplate).convertAndSend(eq(TOPIC), any(ServiceProgressEvent.class));
    }

    @Test
    void taskCreationIgnoresClientSuppliedStatusAndAssignment() {
        JobTask requested = new JobTask();
        requested.setTaskName("Smoke task");
        requested.setStatus("FINISHED");
        requested.setTechnicianId(UUID.randomUUID());
        requested.setBayId((short) 4);
        when(jobTaskRepository.save(requested)).thenReturn(requested);

        JobTask created = jobTaskService.create(jobCardId, requested);

        assertEquals("PENDING", created.getStatus());
        assertEquals(null, created.getTechnicianId());
        assertEquals(null, created.getBayId());
    }

    @Test
    void taskCreationUsesOperationCatalogValuesAsSnapshot() {
        ServiceOperation operation = new ServiceOperation();
        operation.setId(UUID.randomUUID());
        operation.setOperationCode("OIL_CHANGE");
        operation.setName("Thay dầu động cơ");
        operation.setStandardLaborHours(new java.math.BigDecimal("0.50"));
        operation.setDefaultHourlyRate(new java.math.BigDecimal("350000.00"));
        JobTask requested = new JobTask();
        requested.setOperationCode(" oil_change ");
        requested.setTaskName("Client supplied name");
        requested.setStandardLaborHours(new java.math.BigDecimal("9.00"));
        requested.setHourlyRate(new java.math.BigDecimal("1.00"));
        when(operationRepository.findByOperationCodeAndActiveTrue("OIL_CHANGE"))
                .thenReturn(Optional.of(operation));
        when(jobTaskRepository.save(requested)).thenReturn(requested);

        JobTask created = jobTaskService.create(jobCardId, requested);

        assertEquals("OIL_CHANGE", created.getOperationCode());
        assertEquals("Thay dầu động cơ", created.getTaskName());
        assertEquals(new java.math.BigDecimal("0.50"), created.getStandardLaborHours());
        assertEquals(new java.math.BigDecimal("350000.00"), created.getHourlyRate());
        verify(jobTaskRepository).save(requested);
    }

    @Test
    void taskCreationRejectsUnknownOrInactiveOperationCode() {
        JobTask requested = new JobTask();
        requested.setOperationCode("UNKNOWN_OPERATION");
        when(operationRepository.findByOperationCodeAndActiveTrue("UNKNOWN_OPERATION"))
                .thenReturn(Optional.empty());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobTaskService.create(jobCardId, requested));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatus());
        assertEquals("SERVICE_OPERATION_INVALID", exception.getCode());
        verify(jobTaskRepository, never()).save(any());
    }

    @Test
    void rejectsSkippedTaskStatusTransitions() {
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.updateStatus(jobCardId, taskId, "FINISHED",
                        new UsernamePasswordAuthenticationToken("foreman.qc", "password",
                                List.of(new SimpleGrantedAuthority("ROLE_FOREMAN_QC")))));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(jobTaskRepository, never()).save(task);
        verifyNoInteractions(messagingTemplate);
    }

    @Test
    void createsAdditionalTaskPendingCustomerApprovalAndLogsIt() {
        when(jobTaskRepository.save(any(JobTask.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        UUID reportItemId = UUID.randomUUID();

        JobTask created = jobTaskService.create(jobCardId, new com.mekong.workshop.dto.JobTaskCreateRequest(
                "Diagnosis finding", null, null, null, "REPAIR", null,
                "DIAGNOSIS_FINDING", "New finding", reportItemId, null), "advisor");

        assertEquals("PENDING", created.getStatus());
        assertEquals("PENDING_APPROVAL", created.getApprovalStatus());
        assertEquals("REPAIR", created.getTaskType());
        assertEquals(reportItemId, created.getSourceReportItemId());
        assertEquals("DIAGNOSIS_FINDING", created.getSourceType());
        verify(changeLogRepository).save(any(com.mekong.workshop.entity.JobCardChangeLog.class));
    }

    @Test
    void blankApprovalDefaultsToPendingForNormalizedAdditionalTaskSources() {
        when(jobTaskRepository.save(any(JobTask.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        UUID reportItemId = UUID.randomUUID();

        List<com.mekong.workshop.dto.JobTaskCreateRequest> requests = List.of(
                new com.mekong.workshop.dto.JobTaskCreateRequest(
                        "Advisor addition", null, null, null, "REPAIR", "", "advisor_added", null),
                new com.mekong.workshop.dto.JobTaskCreateRequest(
                        "Diagnosis finding", null, null, null, "REPAIR", "   ",
                        "  DIAGNOSIS_FINDING  ", null, reportItemId, null));

        List<JobTask> createdTasks = requests.stream()
                .map(request -> jobTaskService.create(jobCardId, request, "advisor"))
                .toList();

        assertEquals(List.of("ADVISOR_ADDED", "DIAGNOSIS_FINDING"),
                createdTasks.stream().map(JobTask::getSourceType).toList());
        assertEquals(List.of("PENDING_APPROVAL", "PENDING_APPROVAL"),
                createdTasks.stream().map(JobTask::getApprovalStatus).toList());
    }

    @Test
    void diagnosisFindingTaskCreationIsIdempotentByReportItemId() {
        UUID reportItemId = UUID.randomUUID();
        JobTask existing = new JobTask();
        existing.setJobCardId(jobCardId);
        existing.setSourceReportItemId(reportItemId);
        when(jobTaskRepository.findBySourceReportItemId(reportItemId)).thenReturn(Optional.of(existing));

        JobTask result = jobTaskService.create(jobCardId, new com.mekong.workshop.dto.JobTaskCreateRequest(
                "Diagnosis finding", null, null, null, "REPAIR", null,
                "DIAGNOSIS_FINDING", "Finding", reportItemId, null), "advisor");

        assertSame(existing, result);
        verify(jobTaskRepository, never()).save(any(JobTask.class));
    }

    @Test
    void cancelsTaskAndReleasesAssignedResources() {
        UUID technicianId = UUID.randomUUID();
        task.setTechnicianId(technicianId);
        task.setBayId((short) 4);
        task.setStatus("DISPATCHED");
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask cancelled = jobTaskService.cancel(jobCardId, taskId, "No longer required", "advisor");

        assertEquals("CANCELLED", cancelled.getStatus());
        assertEquals(null, cancelled.getTechnicianId());
        assertEquals(null, cancelled.getBayId());
        verify(changeLogRepository).save(any(com.mekong.workshop.entity.JobCardChangeLog.class));
    }

    @Test
    void customerCannotApproveTasksOnClosedJobCards() {
        UUID customerId = UUID.randomUUID();
        jobCard.setCustomerId(customerId);
        var customer = customerAuthentication(customerId);
        for (String cardStatus : List.of("COMPLETED", "CLOSED", "CANCELLED", "PAYMENT_PENDING")) {
            jobCard.setStatus(cardStatus);

            BusinessException exception = assertThrows(BusinessException.class,
                    () -> jobTaskService.approve(jobCardId, taskId,
                            new com.mekong.workshop.dto.JobTaskApprovalRequest("APPROVED", null), customer));

            assertEquals(HttpStatus.CONFLICT, exception.getStatus());
            assertEquals("JOB_CARD_INVALID_STATE", exception.getCode());
        }
        verify(jobTaskRepository, never()).findByIdForUpdate(taskId);
        verify(jobTaskRepository, never()).save(any());
    }

    @Test
    void customerCannotApproveCancelledOrFinishedTasks() {
        UUID customerId = UUID.randomUUID();
        jobCard.setCustomerId(customerId);
        task.setApprovalStatus("PENDING_APPROVAL");
        var customer = customerAuthentication(customerId);
        for (String taskStatus : List.of("CANCELLED", "FINISHED")) {
            task.setStatus(taskStatus);

            BusinessException exception = assertThrows(BusinessException.class,
                    () -> jobTaskService.approve(jobCardId, taskId,
                            new com.mekong.workshop.dto.JobTaskApprovalRequest("APPROVED", null), customer));

            assertEquals(HttpStatus.CONFLICT, exception.getStatus());
            assertEquals("JOB_TASK_INVALID_STATE", exception.getCode());
        }
        verify(jobTaskRepository, never()).save(any());
    }

    @Test
    void updatesTaskFieldsAndWritesPerFieldChangeLogs() {
        task.setTaskName("Old diagnosis");
        task.setStandardLaborHours(new java.math.BigDecimal("0.50"));
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask updated = jobTaskService.update(jobCardId, taskId,
                new com.mekong.workshop.dto.JobTaskUpdateRequest(
                        "Updated diagnosis", null, new java.math.BigDecimal("1.00"), "Observed under load"),
                "advisor");

        assertSame(task, updated);
        assertEquals("Updated diagnosis", updated.getTaskName());
        assertEquals(new java.math.BigDecimal("1.00"), updated.getStandardLaborHours());
        assertEquals("Observed under load", updated.getNotes());
        verify(changeLogRepository, org.mockito.Mockito.times(3))
                .save(any(com.mekong.workshop.entity.JobCardChangeLog.class));
    }

    @Test
    void locksTaskMutationWhenQuotationHasBeenSent() {
        task.setTaskName("Existing repair");
        task.setStatus("PENDING");
        com.mekong.workshop.entity.ServiceQuotation quotation =
                new com.mekong.workshop.entity.ServiceQuotation();
        quotation.setCurrent(true);
        quotation.setStatus("SENT_TO_CUSTOMER");
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobTaskService.update(jobCardId, taskId,
                        new com.mekong.workshop.dto.JobTaskUpdateRequest("Changed", null, null, null), "advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("JOB_CARD_QUOTATION_LOCKED", exception.getCode());
        verify(jobTaskRepository, never()).findByIdForUpdate(taskId);
    }

    @Test
    void customerApprovalUnlocksPendingAdditionalTask() {
        UUID customerId = UUID.randomUUID();
        jobCard.setCustomerId(customerId);
        task.setApprovalStatus("PENDING_APPROVAL");
        var customer = new UsernamePasswordAuthenticationToken("customer", "password",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask approved = jobTaskService.approve(jobCardId, taskId,
                new com.mekong.workshop.dto.JobTaskApprovalRequest("APPROVED", null), customer);

        assertEquals("APPROVED", approved.getApprovalStatus());
        verify(changeLogRepository).save(any(com.mekong.workshop.entity.JobCardChangeLog.class));
    }

    @Test
    void customerRejectionRequiresReasonAndRecordsDecision() {
        UUID customerId = UUID.randomUUID();
        jobCard.setCustomerId(customerId);
        task.setApprovalStatus("PENDING_APPROVAL");
        var customer = new UsernamePasswordAuthenticationToken("customer", "password",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask rejected = jobTaskService.approve(jobCardId, taskId,
                new com.mekong.workshop.dto.JobTaskApprovalRequest("REJECTED", "Không duyệt chi phí"),
                customer);

        assertEquals("REJECTED", rejected.getApprovalStatus());
        verify(changeLogRepository).save(any(com.mekong.workshop.entity.JobCardChangeLog.class));
    }

    @Test
    void approvingOneLineItemUpdatesQuotationAndParentStatusAsPartialApproval() throws Exception {
        UUID customerId = UUID.randomUUID();
        UUID secondTaskId = UUID.randomUUID();
        jobCard.setCustomerId(customerId);
        jobCard.setStatus("QUOTED");
        task.setBillingParty("CUSTOMER");
        task.setApprovalStatus("PENDING_APPROVAL");
        task.setTaskType("REPAIR");
        task.setStandardLaborHours(new BigDecimal("1"));
        task.setHourlyRate(new BigDecimal("100"));
        JobTask secondTask = new JobTask();
        secondTask.setId(secondTaskId);
        secondTask.setJobCardId(jobCardId);
        secondTask.setBillingParty("CUSTOMER");
        secondTask.setApprovalStatus("PENDING_APPROVAL");
        secondTask.setTaskType("REPAIR");
        secondTask.setStatus("PENDING");
        secondTask.setStandardLaborHours(new BigDecimal("2"));
        secondTask.setHourlyRate(new BigDecimal("100"));

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setJobCardId(jobCardId);
        quotation.setCurrent(true);
        quotation.setStatus("SENT_TO_CUSTOMER");
        quotation.setTotalLaborCost(new BigDecimal("300"));
        quotation.setTotalPartsCost(new BigDecimal("150"));
        quotation.setTotalInspectionFee(BigDecimal.ZERO);
        quotation.setTaxAmount(new BigDecimal("45"));
        quotation.setGrandTotal(new BigDecimal("495"));
        quotation.setPartsItems("""
                [
                  {"partNumber":"APPROVED-TASK","quantity":1,"unitPrice":50,"taskId":"%s"},
                  {"partNumber":"PENDING-TASK","quantity":1,"unitPrice":75,"taskId":"%s"},
                  {"partNumber":"LEGACY","quantity":1,"unitPrice":25,"taskId":null}
                ]
                """.formatted(taskId, secondTaskId));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task, secondTask));
        when(jobTaskRepository.save(task)).thenReturn(task);
        when(jobTaskRepository.findByIdForUpdate(secondTaskId)).thenReturn(Optional.of(secondTask));
        when(jobTaskRepository.save(secondTask)).thenReturn(secondTask);
        when(quotationRepository.save(quotation)).thenReturn(quotation);
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);
        var customer = customerAuthentication(customerId);

        jobTaskService.approve(jobCardId, taskId,
                new com.mekong.workshop.dto.JobTaskApprovalRequest("APPROVED", null), customer);

        assertEquals("APPROVED", task.getApprovalStatus());
        assertEquals("PENDING_APPROVAL", secondTask.getApprovalStatus());
        assertEquals("PARTIALLY_APPROVED", quotation.getStatus());
        assertEquals(new BigDecimal("100.00"), quotation.getTotalLaborCost());
        assertEquals(new BigDecimal("75.00"), quotation.getTotalPartsCost());
        assertEquals(new BigDecimal("17.50"), quotation.getTaxAmount());
        assertEquals(new BigDecimal("192.50"), quotation.getGrandTotal());
        assertNull(quotation.getCustomerApprovedAt());
        assertEquals("CUSTOMER_APPROVED", jobCard.getStatus());
        assertEquals(3, new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(quotation.getPartsItems()).size());
        verify(statusHistoryRepository).save(any());

        jobTaskService.approve(jobCardId, secondTaskId,
                new com.mekong.workshop.dto.JobTaskApprovalRequest("REJECTED", "Not required"),
                customer);

        assertEquals("REJECTED", secondTask.getApprovalStatus());
        assertEquals("PARTIALLY_APPROVED", quotation.getStatus());
        assertEquals(new BigDecimal("100.00"), quotation.getTotalLaborCost());
        assertEquals(new BigDecimal("75.00"), quotation.getTotalPartsCost());
        assertEquals(new BigDecimal("17.50"), quotation.getTaxAmount());
        assertEquals(new BigDecimal("192.50"), quotation.getGrandTotal());
        assertEquals(3, new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(quotation.getPartsItems()).size());
    }

    @Test
    void approvingFinalTaskLineApprovesQuotationWhenAllDecisionsApproved() {
        UUID customerId = UUID.randomUUID();
        jobCard.setCustomerId(customerId);
        jobCard.setStatus("QUOTED");
        task.setBillingParty("CUSTOMER");
        task.setApprovalStatus("PENDING_APPROVAL");
        task.setTaskType("REPAIR");
        task.setStandardLaborHours(BigDecimal.ONE);
        task.setHourlyRate(new BigDecimal("100"));
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setJobCardId(jobCardId);
        quotation.setCurrent(true);
        quotation.setStatus("SENT_TO_CUSTOMER");
        quotation.setTotalLaborCost(new BigDecimal("100"));
        quotation.setTotalPartsCost(BigDecimal.ZERO);
        quotation.setTotalInspectionFee(BigDecimal.ZERO);
        quotation.setTaxAmount(new BigDecimal("10"));
        quotation.setGrandTotal(new BigDecimal("110"));
        quotation.setPartsItems("[]");
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));
        when(jobTaskRepository.save(task)).thenReturn(task);
        when(quotationRepository.save(quotation)).thenReturn(quotation);
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobTaskService.approve(jobCardId, taskId,
                new com.mekong.workshop.dto.JobTaskApprovalRequest("APPROVED", null),
                customerAuthentication(customerId));

        assertEquals("APPROVED", quotation.getStatus());
        org.junit.jupiter.api.Assertions.assertNotNull(quotation.getApprovedAt());
        assertEquals("CUSTOMER_APPROVED", jobCard.getStatus());
    }

    @Test
    void rejectingAllQuotationTasksSetsRejectedAndReopensJobCard() {
        UUID customerId = UUID.randomUUID();
        jobCard.setCustomerId(customerId);
        jobCard.setStatus("QUOTED");
        task.setBillingParty("CUSTOMER");
        task.setApprovalStatus("PENDING_APPROVAL");
        task.setTaskType("REPAIR");
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setJobCardId(jobCardId);
        quotation.setCurrent(true);
        quotation.setStatus("SENT_TO_CUSTOMER");
        quotation.setTotalLaborCost(BigDecimal.ZERO);
        quotation.setTotalPartsCost(BigDecimal.ZERO);
        quotation.setTotalInspectionFee(BigDecimal.ZERO);
        quotation.setTaxAmount(BigDecimal.ZERO);
        quotation.setPartsItems("[]");
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));
        when(jobTaskRepository.save(task)).thenReturn(task);
        when(quotationRepository.save(quotation)).thenReturn(quotation);
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobTaskService.approve(jobCardId, taskId,
                new com.mekong.workshop.dto.JobTaskApprovalRequest("REJECTED", "Customer declined"),
                customerAuthentication(customerId));

        assertEquals("REJECTED", quotation.getStatus());
        assertNull(quotation.getApprovedBy());
        assertNull(quotation.getApprovedAt());
        assertNull(quotation.getCustomerApprovedAt());
        assertEquals("INTAKE", jobCard.getStatus());
    }

    @Test
    void allowsPauseResumeAndFinishInOrder() {
        task.setStatus("IN_PROGRESS");
        ServiceQuotation approved = new ServiceQuotation();
        approved.setId(UUID.randomUUID());
        approved.setJobCardId(jobCardId);
        approved.setStatus("APPROVED");
        approved.setCurrent(true);
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(approved));
        when(jobTaskRepository.save(task)).thenReturn(task);
        when(jobTaskRepository.findById(taskId)).thenReturn(Optional.of(task));

        assertEquals("PAUSED", jobTaskService.updateStatus(taskId, "PAUSED").getStatus());
        assertEquals("IN_PROGRESS", jobTaskService.updateStatus(taskId, "IN_PROGRESS").getStatus());
        assertEquals("FINISHED", jobTaskService.updateStatus(taskId, "FINISHED").getStatus());
        verify(jobTaskRepository, org.mockito.Mockito.times(3)).save(task);
    }

    @Test
    void taskProgressRequestsParentJobCardStatusAdvancement() {
        var foreman = foremanAuthentication();
        task.setStatus("DISPATCHED");
        task.setApprovalStatus("NOT_REQUIRED");
        task.setTechnicianId(UUID.randomUUID());
        task.setBayId((short) 1);
        ServiceQuotation approved = new ServiceQuotation();
        approved.setId(UUID.randomUUID());
        approved.setJobCardId(jobCardId);
        approved.setStatus("APPROVED");
        approved.setCurrent(true);
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(approved));
        when(jobTaskRepository.save(task)).thenReturn(task);

        assertEquals("IN_PROGRESS",
                jobTaskService.updateStatus(jobCardId, taskId, "IN_PROGRESS", foreman).getStatus());
        verify(jobCardService).advanceStatusFromTaskProgress(jobCardId, foreman.getName(), "REPAIR");

        task.setStatus("IN_PROGRESS");
        assertEquals("FINISHED",
                jobTaskService.updateStatus(jobCardId, taskId, "FINISHED", foreman).getStatus());
        verify(jobCardService, org.mockito.Mockito.times(2))
                .advanceStatusFromTaskProgress(jobCardId, foreman.getName(), "REPAIR");
    }

    @Test
    void jwtSubjectResolvesToTheMatchingTechnicianPersonnelId() {
        UUID technicianBId = UUID.fromString("11111111-1111-4111-8111-111111111112");
        when(personnelRepository.findById(technicianBId))
                .thenReturn(Optional.of(new WorkshopPersonnel(
                        technicianBId, "Kỹ thuật viên B", "TECHNICIAN", "tech.staff02")));
        when(jobTaskRepository.findByTechnicianId(technicianBId)).thenReturn(List.of());
        var authentication = new UsernamePasswordAuthenticationToken(
                technicianBId.toString(), "token",
                List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));

        assertEquals(List.of(),
                jobTaskService.getByTechnician(null, authentication));
        verify(jobTaskRepository).findByTechnicianId(technicianBId);
    }

    @Test
    void createsTaskWithOptionalSourceRequestOrSalesItemIdAndRejectsCrossNamespace() {
        UUID salesItemId = UUID.randomUUID();
        UUID requestItemId = UUID.randomUUID();
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));

        JobTask linkedSales = jobTaskService.create(jobCardId, new com.mekong.workshop.dto.JobTaskCreateRequest(
                "Lắp camera 360 trước bàn giao", null, new BigDecimal("1.0"),
                new BigDecimal("250000"), "REPAIR", "NOT_REQUIRED",
                "ADVISOR_ADDED", "Pre-delivery accessory", null, "RECEPTION_ADDON", "CUSTOMER",
                null, salesItemId),
                "service.advisor");

        assertNull(linkedSales.getSourceRequestItemId());
        assertEquals(salesItemId, linkedSales.getSourceSalesItemId());

        JobTask linkedReception = jobTaskService.create(jobCardId, new com.mekong.workshop.dto.JobTaskCreateRequest(
                "Hạng mục từ phiếu tiếp nhận", null, new BigDecimal("0.5"),
                new BigDecimal("250000"), "REPAIR", "NOT_REQUIRED",
                "RECEPTION_REQUEST", null, null, "RECEPTION_ADDON", "CUSTOMER",
                requestItemId, null),
                "service.advisor");

        assertEquals(requestItemId, linkedReception.getSourceRequestItemId());
        assertNull(linkedReception.getSourceSalesItemId());

        BusinessException bothNamespaces = assertThrows(BusinessException.class, () -> jobTaskService.create(
                jobCardId,
                new com.mekong.workshop.dto.JobTaskCreateRequest(
                        "Xung đột namespace", null, new BigDecimal("1.0"),
                        new BigDecimal("250000"), "REPAIR", "NOT_REQUIRED",
                        "ADVISOR_ADDED", null, null, "RECEPTION_ADDON", "CUSTOMER",
                        requestItemId, salesItemId),
                "service.advisor"));
        assertEquals(HttpStatus.BAD_REQUEST, bothNamespaces.getStatus());
        assertEquals("TASK_SOURCE_NAMESPACE_CONFLICT", bothNamespaces.getCode());

        JobTask unlinked = jobTaskService.create(jobCardId, new com.mekong.workshop.dto.JobTaskCreateRequest(
                "Kiểm tra tổng quát", null, new BigDecimal("0.5"),
                new BigDecimal("200000"), "REPAIR", "NOT_REQUIRED",
                "ADVISOR_ADDED", null),
                "service.advisor");

        assertNull(unlinked.getSourceRequestItemId());
        assertNull(unlinked.getSourceSalesItemId());
    }

    @Test
    void validatesSourceItemNamespacesAgainstRepositoriesForD04() {
        var reqItemRepo = org.mockito.Mockito.mock(com.mekong.workshop.repository.ServiceRequestItemRepository.class);
        var salesItemRepo = org.mockito.Mockito.mock(com.mekong.workshop.repository.PreDeliveryAccessoryItemRepository.class);
        var salesReqRepo = org.mockito.Mockito.mock(com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository.class);
        jobTaskService.setServiceRequestItemRepository(reqItemRepo);
        jobTaskService.setPreDeliveryAccessoryItemRepository(salesItemRepo);
        jobTaskService.setPreDeliveryAccessoryRequestRepository(salesReqRepo);
        jobCard.setVin("VIN-D04-TEST");
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UUID salesItemId = UUID.randomUUID();
        UUID salesReqId = UUID.randomUUID();
        UUID receptionItemId = UUID.randomUUID();

        com.mekong.workshop.entity.PreDeliveryAccessoryItem salesItem = new com.mekong.workshop.entity.PreDeliveryAccessoryItem();
        salesItem.setSalesRequestId(salesReqId);
        salesItem.setRequestVersion(2);
        salesItem.setSalesItemId(salesItemId);

        com.mekong.workshop.entity.PreDeliveryAccessoryRequest salesReq = new com.mekong.workshop.entity.PreDeliveryAccessoryRequest();
        salesReq.setSalesRequestId(salesReqId);
        salesReq.setVin("VIN-D04-TEST");
        salesReq.setRequestVersion(2);

        when(salesItemRepo.existsBySalesItemId(salesItemId)).thenReturn(true);
        when(salesItemRepo.findBySalesItemId(salesItemId)).thenReturn(List.of(salesItem));
        when(salesReqRepo.findById(salesReqId)).thenReturn(Optional.of(salesReq));
        when(reqItemRepo.existsById(receptionItemId)).thenReturn(true);

        // 1. Truyền salesItemId vào sourceRequestItemId -> 400 INVALID_SOURCE_REQUEST_ITEM_NAMESPACE
        BusinessException wrongReqNamespace = assertThrows(BusinessException.class, () -> jobTaskService.create(
                jobCardId,
                new com.mekong.workshop.dto.JobTaskCreateRequest(
                        "Lắp phụ kiện", null, new BigDecimal("1.0"), new BigDecimal("250000"),
                        "REPAIR", "NOT_REQUIRED", "ADVISOR_ADDED", null, null, "RECEPTION_ADDON", "CUSTOMER",
                        salesItemId, null),
                "service.advisor"));
        assertEquals(HttpStatus.BAD_REQUEST, wrongReqNamespace.getStatus());
        assertEquals("INVALID_SOURCE_REQUEST_ITEM_NAMESPACE", wrongReqNamespace.getCode());

        // 2. Truyền receptionItemId vào sourceSalesItemId -> 400 INVALID_SOURCE_SALES_ITEM_NAMESPACE
        BusinessException wrongSalesNamespace = assertThrows(BusinessException.class, () -> jobTaskService.create(
                jobCardId,
                new com.mekong.workshop.dto.JobTaskCreateRequest(
                        "Hạng mục tiếp nhận", null, new BigDecimal("1.0"), new BigDecimal("250000"),
                        "REPAIR", "NOT_REQUIRED", "ADVISOR_ADDED", null, null, "RECEPTION_ADDON", "CUSTOMER",
                        null, receptionItemId),
                "service.advisor"));
        assertEquals(HttpStatus.BAD_REQUEST, wrongSalesNamespace.getStatus());
        assertEquals("INVALID_SOURCE_SALES_ITEM_NAMESPACE", wrongSalesNamespace.getCode());

        // 3. Truyền sourceSalesItemId thuộc version cũ (item v2 trong khi request đã lên v3) -> 400 SOURCE_SALES_ITEM_MISMATCH
        salesReq.setRequestVersion(3);
        BusinessException staleVersion = assertThrows(BusinessException.class, () -> jobTaskService.create(
                jobCardId,
                new com.mekong.workshop.dto.JobTaskCreateRequest(
                        "Phụ kiện bản cũ", null, new BigDecimal("1.0"), new BigDecimal("250000"),
                        "REPAIR", "NOT_REQUIRED", "ADVISOR_ADDED", null, null, "RECEPTION_ADDON", "CUSTOMER",
                        null, salesItemId),
                "service.advisor"));
        assertEquals(HttpStatus.BAD_REQUEST, staleVersion.getStatus());
        assertEquals("SOURCE_SALES_ITEM_MISMATCH", staleVersion.getCode());

        // 4. Đúng VIN + đúng requestVersion hiện hành -> thành công
        salesReq.setRequestVersion(2);
        JobTask created = jobTaskService.create(
                jobCardId,
                new com.mekong.workshop.dto.JobTaskCreateRequest(
                        "Phụ kiện bản hiện hành", null, new BigDecimal("1.0"), new BigDecimal("250000"),
                        "REPAIR", "NOT_REQUIRED", "ADVISOR_ADDED", null, null, "RECEPTION_ADDON", "CUSTOMER",
                        null, salesItemId),
                "service.advisor");
        assertEquals(salesItemId, created.getSourceSalesItemId());
        assertNull(created.getSourceRequestItemId());
    }

    @Test
    void updatesSourceRequestItemIdAndSourceSalesItemIdForAdvisorAndRejectsForTechnician() {
        UUID requestItemId = UUID.randomUUID();
        UUID salesItemId = UUID.randomUUID();
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask updatedSales = jobTaskService.update(
                jobCardId,
                taskId,
                new com.mekong.workshop.dto.JobTaskUpdateRequest(
                        null, null, null, null, null, null, salesItemId),
                "service.advisor");
        assertNull(updatedSales.getSourceRequestItemId());
        assertEquals(salesItemId, updatedSales.getSourceSalesItemId());

        // Task đã gắn sourceSalesItemId thì không được gán thêm sourceRequestItemId -> 400
        BusinessException conflictUpdate = assertThrows(BusinessException.class, () -> jobTaskService.update(
                jobCardId,
                taskId,
                new com.mekong.workshop.dto.JobTaskUpdateRequest(
                        null, null, null, null, null, requestItemId, null),
                "service.advisor"));
        assertEquals(HttpStatus.BAD_REQUEST, conflictUpdate.getStatus());
        assertEquals("TASK_SOURCE_NAMESPACE_CONFLICT", conflictUpdate.getCode());

        // Một task sạch khác có thể gắn riêng sourceRequestItemId
        task.setSourceSalesItemId(null);
        JobTask updatedReception = jobTaskService.update(
                jobCardId,
                taskId,
                new com.mekong.workshop.dto.JobTaskUpdateRequest(
                        null, null, null, null, null, requestItemId, null),
                "service.advisor");
        assertEquals(requestItemId, updatedReception.getSourceRequestItemId());
        assertNull(updatedReception.getSourceSalesItemId());

        UUID techId = UUID.randomUUID();
        task.setTechnicianId(techId);
        var techAuth = new UsernamePasswordAuthenticationToken(
                techId.toString(), "password", List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));

        BusinessException techBlockedRequestItem = assertThrows(BusinessException.class, () -> jobTaskService.update(
                jobCardId,
                taskId,
                new com.mekong.workshop.dto.JobTaskUpdateRequest(
                        null, null, null, "Ghi chú", null, UUID.randomUUID(), null),
                techAuth));
        assertEquals(HttpStatus.BAD_REQUEST, techBlockedRequestItem.getStatus());
        assertEquals("TECHNICIAN_NOTES_ONLY", techBlockedRequestItem.getCode());

        BusinessException techBlockedSalesItem = assertThrows(BusinessException.class, () -> jobTaskService.update(
                jobCardId,
                taskId,
                new com.mekong.workshop.dto.JobTaskUpdateRequest(
                        null, null, null, "Ghi chú", null, null, UUID.randomUUID()),
                techAuth));
        assertEquals(HttpStatus.BAD_REQUEST, techBlockedSalesItem.getStatus());
        assertEquals("TECHNICIAN_NOTES_ONLY", techBlockedSalesItem.getCode());
    }

    @Test
    void allowsCreateUpdateAndCancelTasksOnWaitingPartsCardAndBlocksOnCancelledCard() {
        jobCard.setStatus("WAITING_PARTS");
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));

        JobTask created = jobTaskService.create(jobCardId, new com.mekong.workshop.dto.JobTaskCreateRequest(
                "Lắp phụ kiện chờ hàng", null, new BigDecimal("1.0"),
                new BigDecimal("250000"), "REPAIR", "NOT_REQUIRED",
                "ADVISOR_ADDED", null), "service.advisor");
        assertEquals("PENDING", created.getStatus());

        JobTask updated = jobTaskService.update(jobCardId, taskId,
                new com.mekong.workshop.dto.JobTaskUpdateRequest("Cập nhật khi chờ hàng", null, null, "Chờ phụ tùng"),
                "service.advisor");
        assertEquals("Cập nhật khi chờ hàng", updated.getTaskName());

        JobTask cancelled = jobTaskService.cancel(jobCardId, taskId, "Khách đổi phụ kiện", "service.advisor");
        assertEquals("CANCELLED", cancelled.getStatus());

        jobCard.setStatus("CANCELLED");
        BusinessException blockedCreate = assertThrows(BusinessException.class,
                () -> jobTaskService.create(jobCardId, new com.mekong.workshop.dto.JobTaskCreateRequest(
                        "Không được tạo", null, BigDecimal.ONE, BigDecimal.ZERO, "REPAIR",
                        "NOT_REQUIRED", "ADVISOR_ADDED", null), "service.advisor"));
        assertEquals(HttpStatus.CONFLICT, blockedCreate.getStatus());
        assertEquals("JOB_CARD_TASKS_LOCKED", blockedCreate.getCode());

        BusinessException blockedUpdate = assertThrows(BusinessException.class,
                () -> jobTaskService.update(jobCardId, taskId,
                        new com.mekong.workshop.dto.JobTaskUpdateRequest("Sửa", null, null, null),
                        "service.advisor"));
        assertEquals(HttpStatus.CONFLICT, blockedUpdate.getStatus());
        assertEquals("JOB_CARD_TASKS_LOCKED", blockedUpdate.getCode());
    }

    @Test
    void finishingTaskRecalculatesOnlyCurrentQuotationAndKeepsHistoricalQuotationUntouched() {
        var foreman = foremanAuthentication();
        jobCard.setStatus("IN_PROGRESS");
        task.setStatus("IN_PROGRESS");
        task.setBillingParty("CUSTOMER");
        task.setTaskType("REPAIR");
        task.setApprovalStatus("NOT_REQUIRED");
        task.setTechnicianId(UUID.randomUUID());
        task.setBayId((short) 1);
        task.setStandardLaborHours(new BigDecimal("2.00"));
        task.setHourlyRate(new BigDecimal("100.00"));

        ServiceQuotation current = new ServiceQuotation();
        current.setId(UUID.randomUUID());
        current.setJobCardId(jobCardId);
        current.setCurrent(true);
        current.setStatus("PARTIALLY_APPROVED");
        current.setTaxRate(new BigDecimal("0.08"));
        current.setTotalLaborCost(BigDecimal.ZERO);
        current.setTotalPartsCost(BigDecimal.ZERO);
        current.setTotalInspectionFee(BigDecimal.ZERO);

        ServiceQuotation historical = new ServiceQuotation();
        historical.setId(UUID.randomUUID());
        historical.setJobCardId(jobCardId);
        historical.setCurrent(false);
        historical.setStatus("DRAFT");
        historical.setTaxRate(new BigDecimal("0.10"));
        historical.setTotalLaborCost(new BigDecimal("999.00"));
        historical.setTotalPartsCost(BigDecimal.ZERO);
        historical.setTotalInspectionFee(BigDecimal.ZERO);
        historical.setGrandTotal(new BigDecimal("1098.90"));

        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(historical, current));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));
        when(jobTaskRepository.save(task)).thenReturn(task);

        assertEquals("FINISHED",
                jobTaskService.updateStatus(jobCardId, taskId, "FINISHED", foreman).getStatus());

        assertEquals(new BigDecimal("200.00"), current.getTotalLaborCost());
        assertEquals(new BigDecimal("0.08"), current.getTaxRate());
        assertEquals(new BigDecimal("16.00"), current.getTaxAmount());
        assertEquals(new BigDecimal("216.00"), current.getGrandTotal());
        assertEquals(new BigDecimal("999.00"), historical.getTotalLaborCost());
        assertEquals(new BigDecimal("1098.90"), historical.getGrandTotal());
        verify(quotationRepository).save(current);
        verify(quotationRepository, never()).save(historical);
    }

    @Test
    void updateStatusRejectsInspectionCompletedJobCard() {
        jobCard.setStatus("INSPECTION_COMPLETED");

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobTaskService.updateStatus(jobCardId, taskId, "PAUSED", foremanAuthentication()));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("JOB_CARD_INVALID_STATE", exception.getCode());
        verify(jobTaskRepository, never()).save(task);
    }

    private UsernamePasswordAuthenticationToken foremanAuthentication() {
        return new UsernamePasswordAuthenticationToken("foreman.qc", "password",
                List.of(new SimpleGrantedAuthority("ROLE_FOREMAN_QC")));
    }

    private UsernamePasswordAuthenticationToken customerAuthentication(UUID customerId) {
        return new UsernamePasswordAuthenticationToken("customer", "password",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
    }

    private UsernamePasswordAuthenticationToken technicianAuthentication(String username) {
        return new UsernamePasswordAuthenticationToken(username, "password",
                List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));
    }
}
