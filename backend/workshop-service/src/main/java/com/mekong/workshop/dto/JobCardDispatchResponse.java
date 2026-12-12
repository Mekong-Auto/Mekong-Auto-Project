package com.mekong.workshop.dto;

import java.util.List;
import java.util.UUID;

public record JobCardDispatchResponse(
        UUID jobCardId,
        Short bayId,
        String bayNumber,
        UUID leadTechnicianId,
        String leadTechnicianName,
        UUID helperTechnicianId,
        String helperTechnicianName,
        int dispatchedTaskCount,
        List<SkippedJobTask> skippedTasks) {

    public record SkippedJobTask(UUID taskId, String taskName, String status, String approvalStatus) {
    }
}
