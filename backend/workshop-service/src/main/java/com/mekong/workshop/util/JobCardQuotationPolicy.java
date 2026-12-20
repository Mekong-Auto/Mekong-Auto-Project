package com.mekong.workshop.util;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;

import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Quy tắc nhất quán về điều kiện Báo giá giữa các bước Thi công (JobTask),
 * Nghiệm thu (QC) và Quyết toán (Checkout).
 */
public final class JobCardQuotationPolicy {

    private static final Set<String> POLICY_BILLING_MODES = Set.of("WARRANTY_ONLY", "RECALL_ONLY", "MIXED");
    private static final Set<String> POLICY_SERVICE_TYPES = Set.of("WARRANTY_CLAIM", "RECALL_SERVICE", "RECALL");
    private static final Set<String> POLICY_BILLING_PARTIES = Set.of("WARRANTY", "RECALL");
    private static final Set<String> MAINTENANCE_SERVICE_TYPES = Set.of("PERIODIC_MAINTENANCE", "MAINTENANCE");
    private static final Set<String> APPROVED_QUOTATION_STATUSES = Set.of("APPROVED", "PARTIALLY_APPROVED");
    private static final Set<String> APPROVED_OR_NOT_REQUIRED = Set.of("APPROVED", "NOT_REQUIRED");

    private JobCardQuotationPolicy() {
    }

    public static boolean isPolicyOnly(JobCard jobCard, List<JobTask> tasks) {
        if (jobCard == null) {
            return false;
        }
        String billingMode = normalize(jobCard.getBillingMode());
        String serviceType = normalize(jobCard.getServiceType());
        if (!POLICY_BILLING_MODES.contains(billingMode) && !POLICY_SERVICE_TYPES.contains(serviceType)) {
            return false;
        }
        if (jobCard.getInspectionFeePayable() != null && jobCard.getInspectionFeePayable().signum() > 0) {
            return false;
        }
        List<JobTask> activeTasks = activeTasks(tasks);
        boolean hasPolicyTask = activeTasks.stream()
                .anyMatch(task -> POLICY_BILLING_PARTIES.contains(normalizeBillingParty(task.getBillingParty())));
        boolean hasBillableCustomerTask = activeTasks.stream()
                .anyMatch(JobCardQuotationPolicy::isCustomerBillableTask);
        return hasPolicyTask && !hasBillableCustomerTask;
    }

    public static boolean isPackageOnlyReady(JobCard jobCard, List<JobTask> tasks) {
        if (jobCard == null || !MAINTENANCE_SERVICE_TYPES.contains(normalize(jobCard.getServiceType()))) {
            return false;
        }
        List<JobTask> activeTasks = activeTasks(tasks).stream()
                .filter(task -> !Set.of("CANCELLED", "REJECTED").contains(normalize(task.getApprovalStatus())))
                .toList();
        return !activeTasks.isEmpty()
                && activeTasks.stream().anyMatch(task -> "MAINTENANCE".equals(normalize(task.getTaskType())))
                && activeTasks.stream().allMatch(task -> "IN_PACKAGE".equals(normalize(task.getApprovalOrigin()))
                        && APPROVED_OR_NOT_REQUIRED.contains(normalize(task.getApprovalStatus())));
    }

    public static boolean hasApprovedQuotation(List<ServiceQuotation> quotations) {
        if (quotations == null || quotations.isEmpty()) {
            return false;
        }
        return quotations.stream()
                .anyMatch(quotation -> quotation != null
                        && quotation.isCurrent()
                        && APPROVED_QUOTATION_STATUSES.contains(normalize(quotation.getStatus())));
    }

    public static boolean requiresApprovedQuotation(JobCard jobCard, List<JobTask> tasks) {
        if (jobCard == null) {
            return false;
        }
        if ("INSPECTION_ONLY".equals(normalize(jobCard.getResolution()))) {
            return false;
        }
        if (isPolicyOnly(jobCard, tasks) || isPackageOnlyReady(jobCard, tasks)) {
            return false;
        }
        return true;
    }

    public static boolean isCustomerExecutionTaskRequiringQuotation(
            JobCard jobCard, JobTask task, List<JobTask> allTasks) {
        if (jobCard == null || task == null) {
            return false;
        }
        if ("DIAGNOSIS".equals(normalize(task.getTaskType()))) {
            return false;
        }
        if (!"CUSTOMER".equals(normalizeBillingParty(task.getBillingParty()))) {
            return false;
        }
        return requiresApprovedQuotation(jobCard, allTasks);
    }

    private static boolean isCustomerBillableTask(JobTask task) {
        if (task == null || "CANCELLED".equals(normalize(task.getStatus()))) {
            return false;
        }
        if (!"CUSTOMER".equals(normalizeBillingParty(task.getBillingParty()))) {
            return false;
        }
        if ("DIAGNOSIS".equals(normalize(task.getTaskType()))) {
            return false;
        }
        String approvalStatus = normalize(task.getApprovalStatus());
        return !"REJECTED".equals(approvalStatus) && !"CANCELLED".equals(approvalStatus);
    }

    private static List<JobTask> activeTasks(List<JobTask> tasks) {
        if (tasks == null || tasks.isEmpty()) {
            return List.of();
        }
        return tasks.stream()
                .filter(task -> task != null && !"CANCELLED".equals(normalize(task.getStatus())))
                .toList();
    }

    private static String normalizeBillingParty(String value) {
        String normalized = normalize(value);
        return normalized.isEmpty() ? "CUSTOMER" : normalized;
    }

    private static String normalize(String value) {
        return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
    }
}
