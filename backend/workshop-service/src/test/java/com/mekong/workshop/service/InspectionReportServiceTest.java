package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.entity.InspectionReport;
import com.mekong.workshop.entity.InspectionReportItem;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.InspectionGroup;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.dto.InspectionReportItemUpdateRequest;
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
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card(jobCardId)));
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
        JobCard card = card(jobCardId);
        when(reports.findByIdForUpdate(reportId)).thenReturn(Optional.of(report));
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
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
            when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card(jobCardId)));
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
    void foremanAcceptanceFinishesOnlyActiveDiagnosisTasks() {
        UUID jobCardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        InspectionReport report = report(jobCardId, reportId, "SUBMITTED");
        JobCard card = card(jobCardId);
        JobTask activeDiagnosis = new JobTask();
        activeDiagnosis.setTaskType("DIAGNOSIS");
        activeDiagnosis.setStatus("IN_PROGRESS");
        JobTask cancelledDiagnosis = new JobTask();
        cancelledDiagnosis.setTaskType("DIAGNOSIS");
        cancelledDiagnosis.setStatus("CANCELLED");
        JobTask repair = new JobTask();
        repair.setTaskType("REPAIR");
        repair.setStatus("PENDING");
        when(reports.findByIdForUpdate(reportId)).thenReturn(Optional.of(report));
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(items.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId))
                .thenReturn(List.of(item(reportId, "PASS")));
        when(tasks.findByJobCardIdForUpdate(jobCardId))
                .thenReturn(List.of(activeDiagnosis, cancelledDiagnosis, repair));
        when(reports.save(report)).thenReturn(report);

        service.foremanAccept(jobCardId, reportId, authentication("FOREMAN_QC"));

        assertEquals("FINISHED", activeDiagnosis.getStatus());
        assertEquals("CANCELLED", cancelledDiagnosis.getStatus());
        assertEquals("PENDING", repair.getStatus());
        verify(tasks).saveAll(List.of(activeDiagnosis));
    }

    @Test
    void serviceAdvisorCannotForemanAccept() {
        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.foremanAccept(UUID.randomUUID(), UUID.randomUUID(),
                        authentication("SERVICE_ADVISOR")));
        assertEquals(HttpStatus.FORBIDDEN, exception.getStatus());
    }

    @Test
    void inspectionReportDtoFlagsReflectCallerRolesAndReportState() {
        UUID jobCardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        InspectionReport report = report(jobCardId, reportId, "ACCEPTED");
        JobCard card = card(jobCardId);
        when(jobCards.findById(jobCardId)).thenReturn(Optional.of(card));
        when(reports.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId)).thenReturn(Optional.of(report));
        when(items.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId)).thenReturn(List.of());

        var advisorFlags = service.getOrCreate(jobCardId, authentication("SERVICE_ADVISOR"));
        var managerFlags = service.getOrCreate(jobCardId, authentication("MANAGER"));

        assertFalse(advisorFlags.canUpdateItems());
        assertFalse(advisorFlags.canForemanAccept());
        assertTrue(advisorFlags.canGenerateRepairTasks());
        assertTrue(advisorFlags.canCheckout());
        assertFalse(managerFlags.canUpdateItems());
        assertFalse(managerFlags.canForemanAccept());
        assertTrue(managerFlags.canGenerateRepairTasks());
        assertFalse(managerFlags.canCheckout());
        verify(jobCards, times(4)).findById(jobCardId);
        verify(jobCards, never()).findByIdForUpdate(jobCardId);
    }

    @Test
    void reportReadLocksJobCardOnlyWhenItMustCreateAndRechecksAfterLocking() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = card(jobCardId);
        InspectionReport concurrentReport = report(jobCardId, UUID.randomUUID(), "DRAFT");
        when(jobCards.findById(jobCardId)).thenReturn(Optional.of(card));
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(reports.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(Optional.empty(), Optional.of(concurrentReport));
        when(items.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(concurrentReport.getId()))
                .thenReturn(List.of());

        var result = service.getOrCreate(jobCardId, authentication("SERVICE_ADVISOR"));

        assertEquals(concurrentReport.getId(), result.id());
        verify(jobCards).findByIdForUpdate(jobCardId);
        verify(reports, times(2)).findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId);
    }

    @Test
    void generatedIdsAreAssignedByPersistenceForNewReportAndItems() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = card(jobCardId);
        card.setInspectionSystemCodes("[\"ENGINE\"]");
        InspectionGroup group = new InspectionGroup();
        group.setCode("ENGINE");
        group.setName("Động cơ");
        group.setItems("[\"Kiểm tra động cơ\"]");
        when(jobCards.findById(jobCardId)).thenReturn(Optional.of(card));
        when(jobCards.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(reports.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(Optional.empty(), Optional.empty());
        when(groups.findById("ENGINE")).thenReturn(Optional.of(group));
        when(reports.saveAndFlush(any(InspectionReport.class))).thenAnswer(invocation -> {
            InspectionReport report = invocation.getArgument(0);
            assertNull(report.getId());
            report.setId(UUID.randomUUID());
            return report;
        });
        when(items.save(any(InspectionReportItem.class))).thenAnswer(invocation -> {
            InspectionReportItem item = invocation.getArgument(0);
            assertNull(item.getId());
            item.setId(UUID.randomUUID());
            return item;
        });

        var result = service.getOrCreate(jobCardId, authentication("MANAGER"));

        assertNotNull(result.id());
        verify(reports).saveAndFlush(any(InspectionReport.class));
        verify(items).save(any(InspectionReportItem.class));
    }

    @Test
    void managerRolesCanUpdateReportItemsAndTechnicianMustBeAssigned() {
        UUID jobCardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        UUID itemId = UUID.randomUUID();
        InspectionReport report = report(jobCardId, reportId, "DRAFT");
        JobCard card = card(jobCardId);
        InspectionReportItem item = item(reportId, "NOT_CHECKED");
        item.setId(itemId);
        when(reports.findByIdForUpdate(reportId)).thenReturn(Optional.of(report));
        when(jobCards.findById(jobCardId)).thenReturn(Optional.of(card));
        when(items.findById(itemId)).thenReturn(Optional.of(item));
        when(items.save(item)).thenReturn(item);
        when(reports.save(report)).thenReturn(report);

        service.updateItem(jobCardId, reportId, itemId,
                new InspectionReportItemUpdateRequest("PASS", null, null, null),
                authentication("MANAGER"));

        assertEquals("PASS", item.getStatus());
        verify(items).save(item);

        UUID technicianId = UUID.randomUUID();
        when(personnel.findByIdAndRoleCodeAndActiveTrue(technicianId, "TECHNICIAN"))
                .thenReturn(Optional.of(new WorkshopPersonnel(technicianId, "Technician", "TECHNICIAN")));
        Authentication technician = new UsernamePasswordAuthenticationToken(
                technicianId.toString(), "n/a", List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));
        BusinessException unassigned = assertThrows(BusinessException.class,
                () -> service.updateItem(jobCardId, reportId, itemId,
                        new InspectionReportItemUpdateRequest("PASS", null, null, null),
                        technician));
        assertEquals(HttpStatus.FORBIDDEN, unassigned.getStatus());
        assertEquals("INSPECTION_ITEM_NOT_ASSIGNED", unassigned.getCode());

        item.setAssignedTechnicianId(technicianId);
        assertEquals("PASS", service.updateItem(jobCardId, reportId, itemId,
                new InspectionReportItemUpdateRequest("PASS", null, null, null), technician).status());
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

    @Test
    void packageSwitchResetsDraftReportAndRebuildsItems() {
        UUID jobCardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        JobCard card = card(jobCardId);
        InspectionReport report = report(jobCardId, reportId, "SUBMITTED");
        report.setSubmittedBy(UUID.randomUUID());
        report.setSubmittedAt(java.time.LocalDateTime.now());
        InspectionReportItem oldItem = item(reportId, "PASS");
        InspectionGroup group = new InspectionGroup();
        group.setCode("ENGINE");
        group.setName("Động cơ");
        group.setItems("[]");
        when(reports.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(Optional.of(report));
        when(reports.findByIdForUpdate(reportId)).thenReturn(Optional.of(report));
        when(reports.save(report)).thenReturn(report);
        when(items.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId))
                .thenReturn(List.of(oldItem));
        when(groups.findById("ENGINE")).thenReturn(Optional.of(group));

        service.resetForPackageSelection(card, "BASIC", List.of("ENGINE"));

        assertEquals("BASIC", report.getInspectionPackageCode());
        assertEquals("DRAFT", report.getStatus());
        assertNull(report.getSubmittedBy());
        assertNull(report.getSubmittedAt());
        verify(items).deleteAll(List.of(oldItem));
        verify(items).flush();
        verify(items).save(any(InspectionReportItem.class));
    }

    @Test
    void acceptedInspectionReportCannotBeResetForPackageSwitch() {
        UUID jobCardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        InspectionReport accepted = report(jobCardId, reportId, "ACCEPTED");
        when(reports.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(Optional.of(accepted));
        when(reports.findByIdForUpdate(reportId)).thenReturn(Optional.of(accepted));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.resetForPackageSelection(card(jobCardId), "BASIC", List.of("ENGINE")));

        assertEquals("INSPECTION_PACKAGE_LOCKED", exception.getCode());
        verify(items, never()).deleteAll(anyList());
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

    private JobCard card(UUID jobCardId) {
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setStatus("INTAKE");
        card.setInspectionPackageCode("GENERAL");
        return card;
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
