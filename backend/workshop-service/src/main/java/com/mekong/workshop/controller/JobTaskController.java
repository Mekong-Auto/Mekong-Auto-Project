package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.service.JobTaskService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;
import jakarta.servlet.http.HttpServletResponse;

@RestController
@RequestMapping("/api/v1/services/job-cards/{jobCardId}/tasks")
public class JobTaskController {

    private final JobTaskService jobTaskService;
    private final JobCardService jobCardService;

    public JobTaskController(JobTaskService jobTaskService, JobCardService jobCardService) {
        this.jobTaskService = jobTaskService;
        this.jobCardService = jobCardService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public JobTask create(@PathVariable UUID jobCardId, @RequestBody JobTask task) {
        return jobTaskService.create(jobCardId, task);
    }

    @GetMapping
    public List<JobTask> getAll(@PathVariable UUID jobCardId, Authentication authentication,
                                HttpServletResponse response) {
        if (response != null) response.setHeader("Cache-Control", "no-store");
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        if (customerId != null) {
            jobCardService.get(jobCardId, customerId);
            return jobTaskService.getByJobCard(jobCardId);
        }
        return jobTaskService.getByJobCard(jobCardId, authentication);
    }

    public List<JobTask> getAll(UUID jobCardId, Authentication authentication) {
        return getAll(jobCardId, authentication, null);
    }

    @PatchMapping("/{taskId}/status")
    public JobTask updateStatus(@PathVariable UUID jobCardId,
                                @PathVariable UUID taskId,
                                @RequestParam String status,
                                Authentication authentication) {
        return jobTaskService.updateStatus(jobCardId, taskId, status, authentication);
    }

    @PatchMapping("/{taskId}/complete")
    public JobTask complete(@PathVariable UUID jobCardId, @PathVariable UUID taskId,
                            Authentication authentication) {
        return jobTaskService.complete(jobCardId, taskId, authentication);
    }

    @PatchMapping("/{taskId}/assignment")
    public JobTask assign(@PathVariable UUID jobCardId,
                          @PathVariable UUID taskId,
                          @RequestParam(required = false) UUID technicianId,
                          @RequestParam(required = false) Short bayId,
                          Authentication authentication) {
        return jobTaskService.assign(jobCardId, taskId, technicianId, bayId, authentication.getName());
    }
}
