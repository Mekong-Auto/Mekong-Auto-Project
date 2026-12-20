package com.mekong.workshop.service;

import com.mekong.workshop.dto.ServiceProgressEvent;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.entity.WorkshopPersonnel;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class QcInspectionServiceTest {

    private final QcInspectionRepository inspectionRepository = mock(QcInspectionRepository.class);
    private final JobCardRepository jobCardRepository = mock(JobCardRepository.class);
    private final JobTaskRepository jobTaskRepository = mock(JobTaskRepository.class);
    private final JobCardService jobCardService = mock(JobCardService.class);
    private final WorkshopPersonnelRepository personnelRepository = mock(WorkshopPersonnelRepository.class);
    private final SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
    private final QcInspectionService service =
            new QcInspectionService(
                    inspectionRepository, jobCardRepository, jobTaskRepository,
                    jobCardService, personnelRepository, messagingTemplate);

    @Test
    void successfulInspectionPublishesProgressForTheJobCard() {
        UUID jobCardId = UUID.randomUUID();
        QcInspection inspection = new QcInspection();
        inspection.setJobCardId(jobCardId);
        inspection.setInspectorId(UUID.randomUUID());
        inspection.setResult("PASSED");
        com.mekong.workshop.entity.JobCard card = new com.mekong.workshop.entity.JobCard();
        card.setId(jobCardId);
        card.setStatus("QC_PENDING");
        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId);
        task.setStatus("FINISHED");
        UUID inspectorId = UUID.randomUUID();
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(personnelRepository.findByLoginUsername("foreman.qc")).thenReturn(Optional.of(
                new WorkshopPersonnel(inspectorId, "Quản đốc QC", "FOREMAN_QC", "foreman.qc")));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));
        when(inspectionRepository.save(inspection)).thenReturn(inspection);
        when(jobCardService.markQcPassed(card, "foreman.qc")).thenAnswer(invocation -> {
            card.setStatus("QC_PASSED");
            return card;
        });

        QcInspection saved = service.create(inspection, foremanAuthentication());

        verify(inspectionRepository).save(inspection);
        verify(jobCardService).markQcPassed(card, "foreman.qc");
        assertEquals(inspectorId, inspection.getInspectorId());
        assertEquals("QC_PASSED", saved.getJobCardStatus());
        verify(messagingTemplate).convertAndSend(
                eq("/topic/service-progress"), any(ServiceProgressEvent.class));
    }

    @Test
    void failedInspectionRequiresReasonAndReturnsJobCardToRework() {
        UUID jobCardId = UUID.randomUUID();
        QcInspection inspection = new QcInspection();
        inspection.setJobCardId(jobCardId);
        inspection.setResult(" failed ");
        inspection.setFailureReason("  Má phanh chưa đạt  ");
        com.mekong.workshop.entity.JobCard card = new com.mekong.workshop.entity.JobCard();
        card.setId(jobCardId);
        card.setStatus("QC_PENDING");
        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId);
        task.setStatus("FINISHED");
        UUID inspectorId = UUID.randomUUID();
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(personnelRepository.findByLoginUsername("foreman.qc")).thenReturn(Optional.of(
                new WorkshopPersonnel(inspectorId, "Quản đốc QC", "FOREMAN_QC", "foreman.qc")));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));
        when(jobCardService.markQcFailed(card, "Má phanh chưa đạt", "foreman.qc"))
                .thenAnswer(invocation -> {
                    card.setStatus("IN_PROGRESS");
                    return card;
                });
        when(inspectionRepository.save(inspection)).thenReturn(inspection);

        QcInspection saved = service.create(inspection, foremanAuthentication());

        assertEquals("FAILED", saved.getResult());
        assertEquals("Má phanh chưa đạt", saved.getFailureReason());
        assertEquals("IN_PROGRESS", saved.getJobCardStatus());
        verify(jobCardService).markQcFailed(card, "Má phanh chưa đạt", "foreman.qc");
        verify(inspectionRepository).save(inspection);
        verify(messagingTemplate).convertAndSend(
                eq("/topic/service-progress"), any(ServiceProgressEvent.class));
    }

    @Test
    void failedInspectionWithoutReasonIsRejectedBeforeSaving() {
        UUID jobCardId = UUID.randomUUID();
        com.mekong.workshop.entity.JobCard card = new com.mekong.workshop.entity.JobCard();
        card.setId(jobCardId);
        card.setStatus("QC_PENDING");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        JobTask finished = new JobTask();
        finished.setStatus("FINISHED");
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(finished));
        QcInspection inspection = new QcInspection();
        inspection.setJobCardId(jobCardId);
        inspection.setResult("FAILED");

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.create(inspection, foremanAuthentication()));

        assertEquals(400, exception.getStatusCode().value());
        verify(inspectionRepository, org.mockito.Mockito.never()).save(inspection);
        verify(jobCardService, org.mockito.Mockito.never()).markQcFailed(any(), any(), any());
    }

    @Test
    void refusesQcWhenJobCardIsNotPendingOrTasksAreIncomplete() {
        UUID jobCardId = UUID.randomUUID();
        com.mekong.workshop.entity.JobCard card = new com.mekong.workshop.entity.JobCard();
        card.setId(jobCardId);
        card.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        QcInspection inspection = new QcInspection();
        inspection.setJobCardId(jobCardId);

        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.create(inspection, foremanAuthentication())).getStatusCode().value());
        verify(jobTaskRepository, org.mockito.Mockito.never()).findByJobCardId(jobCardId);
        verify(inspectionRepository, org.mockito.Mockito.never()).save(inspection);

        card.setStatus("QC_PENDING");
        JobTask unfinished = new JobTask();
        unfinished.setStatus("IN_PROGRESS");
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(unfinished));
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.create(inspection, foremanAuthentication())).getStatusCode().value());
        verify(inspectionRepository, org.mockito.Mockito.never()).save(inspection);
    }

    @Test
    void ignoresCancelledTasksButRejectsWhenNoActiveTasksRemain() {
        UUID jobCardId = UUID.randomUUID();
        com.mekong.workshop.entity.JobCard card = new com.mekong.workshop.entity.JobCard();
        card.setId(jobCardId);
        card.setStatus("QC_PENDING");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        JobTask cancelled = new JobTask();
        cancelled.setStatus("CANCELLED");
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(cancelled));
        QcInspection inspection = new QcInspection();
        inspection.setJobCardId(jobCardId);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.create(inspection, foremanAuthentication()));

        assertEquals(409, exception.getStatusCode().value());
        org.junit.jupiter.api.Assertions.assertTrue(exception.getReason().contains("Không còn hạng mục"));
        verify(inspectionRepository, org.mockito.Mockito.never()).save(inspection);

        JobTask finished = new JobTask();
        finished.setStatus("FINISHED");
        UUID inspectorId = UUID.randomUUID();
        when(personnelRepository.findByLoginUsername("foreman.qc")).thenReturn(Optional.of(
                new WorkshopPersonnel(inspectorId, "Quản đốc QC", "FOREMAN_QC", "foreman.qc")));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(cancelled, finished));
        inspection.setResult("PASSED");
        when(jobCardService.markQcPassed(card, "foreman.qc")).thenAnswer(invocation -> {
            card.setStatus("QC_PASSED");
            return card;
        });
        when(inspectionRepository.save(inspection)).thenReturn(inspection);

        service.create(inspection, foremanAuthentication());

        verify(inspectionRepository).save(inspection);
    }

    private UsernamePasswordAuthenticationToken foremanAuthentication() {
        return new UsernamePasswordAuthenticationToken("foreman.qc", "password",
                List.of(new SimpleGrantedAuthority("ROLE_FOREMAN_QC")));
    }
}
