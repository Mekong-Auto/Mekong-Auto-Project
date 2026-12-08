package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.dto.ServiceProgressEvent;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;

class JobTaskServiceTest {

    private static final String TOPIC = "/topic/service-progress";
    private static final List<String> OCCUPYING_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");

    private final JobTaskRepository jobTaskRepository = mock(JobTaskRepository.class);
    private final ServiceQuotationRepository quotationRepository = mock(ServiceQuotationRepository.class);
    private final ServiceBayRepository serviceBayRepository = mock(ServiceBayRepository.class);
    private final WorkshopPersonnelRepository personnelRepository = mock(WorkshopPersonnelRepository.class);
    private final ServiceOperationRepository operationRepository = mock(ServiceOperationRepository.class);
    private final SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
    private final JobTaskService jobTaskService =
            new JobTaskService(jobTaskRepository, quotationRepository, serviceBayRepository, personnelRepository,
                    operationRepository, messagingTemplate);

    private UUID taskId;
    private UUID jobCardId;
    private JobTask task;

    @BeforeEach
    void setUp() {
        taskId = UUID.randomUUID();
        jobCardId = UUID.randomUUID();
        task = new JobTask();
        task.setId(taskId);
        task.setJobCardId(jobCardId);
        task.setStatus("PENDING");
        when(jobTaskRepository.findByIdForUpdate(taskId)).thenReturn(Optional.of(task));
    }

    @Test
    void rejectsTechnicianAlreadyAssignedToAnotherOccupyingTask() {
        UUID technicianId = UUID.randomUUID();
        when(personnelRepository.findByIdForUpdate(technicianId)).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "Kỹ thuật viên", "TECHNICIAN")));
        when(jobTaskRepository.existsByTechnicianIdAndStatusInAndIdNot(
                technicianId, OCCUPYING_STATUSES, taskId)).thenReturn(true);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.assign(jobCardId, taskId, technicianId, null));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertEquals("Kỹ thuật viên đang bận", exception.getReason());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void rejectsBayAlreadyAssignedToAnotherOccupyingTask() {
        Short bayId = 1;
        when(serviceBayRepository.findActiveByIdForUpdate(bayId))
                .thenReturn(Optional.of(new com.mekong.workshop.entity.ServiceBay()));
        when(jobTaskRepository.existsByBayIdAndStatusInAndIdNot(bayId, OCCUPYING_STATUSES, taskId))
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
                () -> jobTaskService.assign(jobCardId, taskId, advisorId, null));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void allowsDispatchingDiagnosisWhileRepairApprovalIsPending() {
        task.setTaskType("DIAGNOSIS");
        task.setApprovalStatus("PENDING_APPROVAL");
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask assigned = jobTaskService.assign(jobCardId, taskId, null, null);

        assertSame(task, assigned);
        assertEquals("DISPATCHED", assigned.getStatus());
        verify(jobTaskRepository).save(task);
    }

    @Test
    void allowsUpdatingTaskWithItsCurrentTechnicianAndBay() {
        UUID technicianId = UUID.randomUUID();
        Short bayId = 1;
        task.setTechnicianId(technicianId);
        task.setBayId(bayId);
        when(personnelRepository.findByIdForUpdate(technicianId)).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "Kỹ thuật viên", "TECHNICIAN")));
        when(serviceBayRepository.findActiveByIdForUpdate(bayId))
                .thenReturn(Optional.of(new com.mekong.workshop.entity.ServiceBay()));
        when(jobTaskRepository.existsByTechnicianIdAndStatusInAndIdNot(
                technicianId, OCCUPYING_STATUSES, taskId)).thenReturn(false);
        when(jobTaskRepository.existsByBayIdAndStatusInAndIdNot(
                bayId, OCCUPYING_STATUSES, taskId)).thenReturn(false);
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask result = jobTaskService.assign(jobCardId, taskId, technicianId, bayId);

        assertSame(task, result);
        assertEquals(technicianId, task.getTechnicianId());
        assertEquals(bayId, task.getBayId());
        assertEquals("DISPATCHED", task.getStatus());
        verify(jobTaskRepository).findByIdForUpdate(taskId);
        verify(personnelRepository).findByIdForUpdate(technicianId);
        verify(serviceBayRepository).findActiveByIdForUpdate(bayId);
        verify(jobTaskRepository).existsByTechnicianIdAndStatusInAndIdNot(
                technicianId, OCCUPYING_STATUSES, taskId);
        verify(jobTaskRepository).existsByBayIdAndStatusInAndIdNot(bayId, OCCUPYING_STATUSES, taskId);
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
        verifyNoInteractions(quotationRepository);
    }

    @Test
    void technicianCanListOnlyTheirAssignedTasks() {
        UUID technicianAId = UUID.randomUUID();
        WorkshopPersonnel technicianA = new WorkshopPersonnel(
                technicianAId, "Kỹ thuật viên A", "TECHNICIAN", "tech.staff01");
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(technicianA));
        when(jobTaskRepository.findByTechnicianId(technicianAId)).thenReturn(List.of(task));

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
        taskAssignedToA.setTechnicianId(technicianAId);
        JobTask taskAssignedToB = new JobTask();
        taskAssignedToB.setTechnicianId(technicianBId);
        when(personnelRepository.findByLoginUsername("tech.staff01")).thenReturn(Optional.of(technicianA));
        when(jobTaskRepository.findByJobCardId(jobCardId))
                .thenReturn(List.of(taskAssignedToA, taskAssignedToB));

        List<JobTask> visible = jobTaskService.getByJobCard(jobCardId, technicianAuthentication("tech.staff01"));

        assertEquals(List.of(taskAssignedToA), visible);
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
        when(personnelRepository.findByIdForUpdate(technicianBId)).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianBId, "Kỹ thuật viên B", "TECHNICIAN")));
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask assigned = jobTaskService.assign(jobCardId, taskId, technicianBId, null, "foreman.qc");

        assertSame(task, assigned);
        assertEquals(technicianBId, assigned.getTechnicianId());
        assertEquals("DISPATCHED", assigned.getStatus());
        verify(messagingTemplate).convertAndSend(eq(TOPIC), any(ServiceProgressEvent.class));
    }

    @Test
    void taskCreationIgnoresClientSuppliedStatusAndAssignment() {
        JobTask requested = new JobTask();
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

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.create(jobCardId, requested));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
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
    void allowsPauseResumeAndFinishInOrder() {
        task.setStatus("IN_PROGRESS");
        when(jobTaskRepository.save(task)).thenReturn(task);

        assertEquals("PAUSED", jobTaskService.updateStatus(taskId, "PAUSED").getStatus());
        assertEquals("IN_PROGRESS", jobTaskService.updateStatus(taskId, "IN_PROGRESS").getStatus());
        assertEquals("FINISHED", jobTaskService.updateStatus(taskId, "FINISHED").getStatus());
        verify(jobTaskRepository, org.mockito.Mockito.times(3)).save(task);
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

    private UsernamePasswordAuthenticationToken technicianAuthentication(String username) {
        return new UsernamePasswordAuthenticationToken(username, "password",
                List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));
    }
}
