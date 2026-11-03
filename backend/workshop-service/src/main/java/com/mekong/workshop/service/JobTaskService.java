package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.repository.JobTaskRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class JobTaskService {

    private final JobTaskRepository jobTaskRepository;

    public JobTaskService(JobTaskRepository jobTaskRepository) {
        this.jobTaskRepository = jobTaskRepository;
    }

    public JobTask create(UUID jobCardId, JobTask task) {
        task.setJobCardId(jobCardId);
        if (task.getStatus() == null || task.getStatus().isBlank()) {
            task.setStatus("PENDING");
        }
        return jobTaskRepository.save(task);
    }

    public List<JobTask> getByJobCard(UUID jobCardId) {
        return jobTaskRepository.findByJobCardId(jobCardId);
    }

    public JobTask updateStatus(UUID taskId, String status) {
        JobTask task = jobTaskRepository.findById(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        return updateStatus(task, status);
    }

    public JobTask updateStatus(UUID jobCardId, UUID taskId, String status) {
        JobTask task = jobTaskRepository.findById(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!jobCardId.equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job task does not belong to the specified job card");
        }
        return updateStatus(task, status);
    }

    private JobTask updateStatus(JobTask task, String status) {
        if (status == null || status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status is required");
        }
        String normalizedStatus = "COMPLETED".equalsIgnoreCase(status) ? "FINISHED" : status.toUpperCase(Locale.ROOT);
        if (!List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED").contains(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid job task status: " + status);
        }
        task.setStatus(normalizedStatus);

        if ("IN_PROGRESS".equals(normalizedStatus) && task.getStartedAt() == null) {
            task.setStartedAt(LocalDateTime.now());
        }
        if ("FINISHED".equals(normalizedStatus)) {
            task.setFinishedAt(LocalDateTime.now());
        }
        return jobTaskRepository.save(task);
    }

    public JobTask complete(UUID taskId) {
        return updateStatus(taskId, "FINISHED");
    }

    public JobTask complete(UUID jobCardId, UUID taskId) {
        return updateStatus(jobCardId, taskId, "FINISHED");
    }
}
