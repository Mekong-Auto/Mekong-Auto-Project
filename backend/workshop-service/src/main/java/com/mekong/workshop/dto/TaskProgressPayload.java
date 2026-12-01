package com.mekong.workshop.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.mekong.workshop.entity.JobTask;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public record TaskProgressPayload(
        @JsonProperty("task_id") UUID taskId,
        @JsonProperty("job_card_id") UUID jobCardId,
        @JsonProperty("bay_id") Short bayId,
        @JsonProperty("technician_id") UUID technicianId,
        @JsonProperty("task_name") String taskName,
        @JsonProperty("standard_labor_hours") BigDecimal standardLaborHours,
        @JsonProperty("hourly_rate") BigDecimal hourlyRate,
        String status,
        @JsonProperty("started_at") LocalDateTime startedAt,
        @JsonProperty("finished_at") LocalDateTime finishedAt,
        @JsonProperty("bay_number") String bayNumber) {

    public static TaskProgressPayload from(JobTask task) {
        return new TaskProgressPayload(task.getId(), task.getJobCardId(), task.getBayId(),
                task.getTechnicianId(), task.getTaskName(), task.getStandardLaborHours(),
                task.getHourlyRate(), task.getStatus(), task.getStartedAt(), task.getFinishedAt(),
                task.getBayNumber());
    }
}
