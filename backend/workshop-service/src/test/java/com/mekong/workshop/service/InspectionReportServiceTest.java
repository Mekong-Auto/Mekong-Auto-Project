package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.entity.InspectionReport;
import com.mekong.workshop.entity.InspectionReportItem;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.Authentication;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class InspectionReportServiceTest {
    private final InspectionReportRepository reports = mock(InspectionReportRepository.class);
    private final InspectionReportItemRepository items = mock(InspectionReportItemRepository.class);
    private final JobCardRepository jobCards = mock(JobCardRepository.class);
    private final JobTaskRepository tasks = mock(JobTaskRepository.class);
    private final InspectionGroupRepository groups = mock(InspectionGroupRepository.class);
    private final InspectionPackageRepository packages = mock(InspectionPackageRepository.class);
    private final WorkshopPersonnelRepository personnel = mock(WorkshopPersonnelRepository.class);
    private final InspectionReportService service = new InspectionReportService(
            reports, items, jobCards, tasks, groups, packages, personnel, new ObjectMapper());

    @Test
    void foremanCannotAcceptReportWithUncheckedItems() {
        UUID jobCardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        InspectionReport report = report(jobCardId, reportId, "SUBMITTED");
        InspectionReportItem unchecked = item(reportId, "NOT_CHECKED");
        when(reports.findByIdForUpdate(reportId)).thenReturn(Optional.of(report));
        when(items.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId))
                .thenReturn(List.of(unchecked));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.foremanAccept(jobCardId, reportId, authentication("FOREMAN_QC")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("INSPECTION_REPORT_INCOMPLETE", exception.getCode());
        verify(reports, never()).save(any());
    }

    @Test
    void foremanAcceptanceLocksReportAndIsIdempotent() {
        UUID jobCardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        InspectionReport report = report(jobCardId, reportId, "SUBMITTED");
        InspectionReportItem checked = item(reportId, "NEEDS_WORK");
        when(reports.findByIdForUpdate(reportId)).thenReturn(Optional.of(report));
        when(items.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId))
                .thenReturn(List.of(checked));
        when(reports.save(report)).thenReturn(report);

        var accepted = service.foremanAccept(jobCardId, reportId, authentication("FOREMAN_QC"));
        var replay = service.foremanAccept(jobCardId, reportId, authentication("FOREMAN_QC"));

        assertEquals("ACCEPTED", accepted.status());
        assertEquals("ACCEPTED", replay.status());
        verify(reports, times(1)).save(report);
    }

    @Test
    void identitySystemAdminAndGeneralManagerCanAcceptInspectionReports() {
        for (String role : List.of("SYSTEM_ADMIN", "GENERAL_MANAGER")) {
            UUID jobCardId = UUID.randomUUID();
            UUID reportId = UUID.randomUUID();
            InspectionReport report = report(jobCardId, reportId, "SUBMITTED");
            InspectionReportItem checked = item(reportId, "NEEDS_WORK");
            when(reports.findByIdForUpdate(reportId)).thenReturn(Optional.of(report));
            when(items.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId))
                    .thenReturn(List.of(checked));
            when(reports.save(report)).thenReturn(report);

            var accepted = service.foremanAccept(jobCardId, reportId, authentication(role));

            assertEquals("ACCEPTED", accepted.status());
            verify(reports).save(report);
        }
    }

    @Test
    void repairTaskGenerationIsIdempotentAndLinksFinding() {
        UUID jobCardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        UUID itemId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        InspectionReport report = report(jobCardId, reportId, "ACCEPTED");
        InspectionReportItem finding = item(reportId, "NEEDS_WORK");
        finding.setId(itemId);
        finding.setItemName("Phanh");
        finding.setFindings("Mòn má phanh");
        JobTask existing = new JobTask();
        existing.setSourceReportItemId(itemId);

        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(reports.findByIdForUpdate(reportId)).thenReturn(Optional.of(report));
        when(items.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId))
                .thenReturn(List.of(finding));
        when(tasks.findBySourceReportItemId(itemId)).thenReturn(Optional.empty(), Optional.of(existing));
        when(tasks.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));

        List<JobTask> created = service.generateRepairTasks(
                jobCardId, reportId, authentication("FOREMAN_QC"));
        List<JobTask> replay = service.generateRepairTasks(
                jobCardId, reportId, authentication("FOREMAN_QC"));

        assertEquals(1, created.size());
        assertEquals("REPAIR", created.get(0).getTaskType());
        assertEquals("PENDING_APPROVAL", created.get(0).getApprovalStatus());
        assertEquals(itemId, created.get(0).getSourceReportItemId());
        assertSame(existing, replay.get(0));
        verify(tasks, times(1)).save(any(JobTask.class));
    }

    private Authentication authentication(String role) {
        return new UsernamePasswordAuthenticationToken(
                UUID.randomUUID().toString(), "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    private InspectionReport report(UUID jobCardId, UUID reportId, String status) {
        InspectionReport report = new InspectionReport();
        report.setId(reportId);
        report.setJobCardId(jobCardId);
        report.setInspectionPackageCode("GENERAL");
        report.setStatus(status);
        return report;
    }

    private InspectionReportItem item(UUID reportId, String status) {
        InspectionReportItem item = new InspectionReportItem();
        item.setId(UUID.randomUUID());
        item.setInspectionReportId(reportId);
        item.setSystemGroupCode("ENGINE");
        item.setItemName("Engine check");
        item.setStatus(status);
        return item;
    }
}
