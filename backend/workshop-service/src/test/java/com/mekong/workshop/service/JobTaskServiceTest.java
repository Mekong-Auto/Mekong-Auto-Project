package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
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

class JobTaskServiceTest {

    private static final List<String> OCCUPYING_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");

    private final JobTaskRepository jobTaskRepository = mock(JobTaskRepository.class);
    private final ServiceQuotationRepository quotationRepository = mock(ServiceQuotationRepository.class);
    private final ServiceBayRepository serviceBayRepository = mock(ServiceBayRepository.class);
    private final WorkshopPersonnelRepository personnelRepository = mock(WorkshopPersonnelRepository.class);
    private final JobTaskService jobTaskService =
            new JobTaskService(jobTaskRepository, quotationRepository, serviceBayRepository, personnelRepository);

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
        task.setStatus("IN_PROGRESS");
        when(jobTaskRepository.findById(taskId)).thenReturn(Optional.of(task));
    }

    @Test
    void rejectsTechnicianAlreadyAssignedToAnotherOccupyingTask() {
        UUID technicianId = UUID.randomUUID();
        when(jobTaskRepository.existsByTechnicianIdAndStatusInAndIdNot(
                technicianId, OCCUPYING_STATUSES, taskId)).thenReturn(true);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.assign(jobCardId, taskId, technicianId, null));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertEquals("Kỹ thuật viên đang bận", exception.getReason());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void rejectsBayAlreadyAssignedToAnotherOccupyingTask() {
        Short bayId = 1;
        when(serviceBayRepository.existsByIdAndActiveTrue(bayId)).thenReturn(true);
        when(jobTaskRepository.existsByBayIdAndStatusInAndIdNot(bayId, OCCUPYING_STATUSES, taskId))
                .thenReturn(true);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, bayId));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertEquals("Khoang sửa chữa đang bận", exception.getReason());
        verify(jobTaskRepository, never()).save(task);
    }

    @Test
    void allowsUpdatingTaskWithItsCurrentTechnicianAndBay() {
        UUID technicianId = UUID.randomUUID();
        Short bayId = 1;
        task.setTechnicianId(technicianId);
        task.setBayId(bayId);
        when(serviceBayRepository.existsByIdAndActiveTrue(bayId)).thenReturn(true);
        when(jobTaskRepository.existsByTechnicianIdAndStatusInAndIdNot(
                technicianId, OCCUPYING_STATUSES, taskId)).thenReturn(false);
        when(jobTaskRepository.existsByBayIdAndStatusInAndIdNot(
                bayId, OCCUPYING_STATUSES, taskId)).thenReturn(false);
        when(jobTaskRepository.save(task)).thenReturn(task);

        JobTask result = jobTaskService.assign(jobCardId, taskId, technicianId, bayId);

        assertSame(task, result);
        assertEquals(technicianId, task.getTechnicianId());
        assertEquals(bayId, task.getBayId());
        verify(jobTaskRepository).existsByTechnicianIdAndStatusInAndIdNot(
                technicianId, OCCUPYING_STATUSES, taskId);
        verify(jobTaskRepository).existsByBayIdAndStatusInAndIdNot(bayId, OCCUPYING_STATUSES, taskId);
        verify(jobTaskRepository).save(task);
    }

    @Test
    void rejectsMissingOrInactiveBayBeforeCheckingTaskConflicts() {
        Short bayId = 99;
        when(serviceBayRepository.existsByIdAndActiveTrue(bayId)).thenReturn(false);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobTaskService.assign(jobCardId, taskId, null, bayId));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertEquals("Khoang sửa chữa không tồn tại hoặc không hoạt động", exception.getReason());
        verifyNoInteractions(quotationRepository);
    }
}
