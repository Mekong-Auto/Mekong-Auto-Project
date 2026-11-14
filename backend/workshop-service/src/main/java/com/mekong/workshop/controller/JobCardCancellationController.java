package com.mekong.workshop.controller;

import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.service.JobCardResponseMapper;
import com.mekong.workshop.service.JobCardService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/job-cards")
public class JobCardCancellationController {

    private final JobCardService jobCardService;
    private final JobCardResponseMapper jobCardResponseMapper;

    public JobCardCancellationController(JobCardService jobCardService,
                                         JobCardResponseMapper jobCardResponseMapper) {
        this.jobCardService = jobCardService;
        this.jobCardResponseMapper = jobCardResponseMapper;
    }

    @PatchMapping("/{id}/cancel")
    public JobCardResponse cancel(@PathVariable UUID id,
                                  @RequestParam(required = false) String reason,
                                  Authentication authentication) {
        return jobCardResponseMapper.toResponse(
                jobCardService.cancel(id, reason, authentication.getName()));
    }
}
