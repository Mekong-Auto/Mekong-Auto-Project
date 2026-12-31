package com.mekong.workshop.util;

import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.entity.JobTask;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

public final class QuotationLineEligibility {
    private QuotationLineEligibility() {
    }

    public static boolean isEligibleTask(JobTask task) {
        return task != null
                && "CUSTOMER".equals(task.getBillingParty())
                && !"CANCELLED".equals(task.getStatus())
                && !"DIAGNOSIS".equals(task.getTaskType())
                && Set.of("APPROVED", "NOT_REQUIRED").contains(task.getApprovalStatus());
    }

    public static boolean isQuotableTask(JobTask task) {
        return task != null
                && "CUSTOMER".equals(task.getBillingParty())
                && !"CANCELLED".equals(task.getStatus())
                && !"DIAGNOSIS".equals(task.getTaskType())
                && !"REJECTED".equals(task.getApprovalStatus());
    }

    public static boolean isPolicyTask(JobTask task) {
        return task != null
                && Set.of("WARRANTY", "RECALL").contains(task.getBillingParty())
                && !"CANCELLED".equals(task.getStatus())
                && !"REJECTED".equals(task.getApprovalStatus());
    }

    public static boolean isReservableTask(JobTask task) {
        return isEligibleTask(task) || isPolicyTask(task);
    }

    public static List<QuotationPart> eligibleParts(
            List<QuotationPart> parts, Collection<JobTask> tasks) {
        Set<UUID> eligibleTaskIds = tasks == null ? Set.of() : tasks.stream()
                .filter(QuotationLineEligibility::isEligibleTask)
                .map(JobTask::getId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toSet());
        return parts == null ? List.of() : parts.stream()
                .filter(part -> part != null
                        && (part.getTaskId() == null || eligibleTaskIds.contains(part.getTaskId())))
                .toList();
    }

    public static List<QuotationPart> reservableParts(
            List<QuotationPart> parts, Collection<JobTask> tasks) {
        Set<UUID> reservableTaskIds = tasks == null ? Set.of() : tasks.stream()
                .filter(QuotationLineEligibility::isReservableTask)
                .map(JobTask::getId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toSet());
        return parts == null ? List.of() : parts.stream()
                .filter(part -> part != null
                        && (part.getTaskId() == null || reservableTaskIds.contains(part.getTaskId())))
                .toList();
    }
}
