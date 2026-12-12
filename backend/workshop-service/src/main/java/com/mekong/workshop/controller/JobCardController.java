package com.mekong.workshop.controller;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.JobCardIntakeResult;
import com.mekong.workshop.dto.JobCardFromReceptionRequest;
import com.mekong.workshop.dto.JobCardDispatchRequest;
import com.mekong.workshop.dto.JobCardDispatchResponse;
import com.mekong.workshop.dto.JobCardUpdateRequest;
import com.mekong.workshop.service.JobCardResponseMapper;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.service.JobTaskService;
import com.mekong.workshop.config.WorkshopCustomerIdentity;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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
import jakarta.validation.Valid;

import java.util.List;
import java.util.UUID;
import jakarta.servlet.http.HttpServletResponse;

@RestController
@RequestMapping("/api/v1/services/job-cards")
public class JobCardController {

    private final JobCardService jobCardService;
    private final JobCardResponseMapper jobCardResponseMapper;
    private final JobTaskService jobTaskService;

    public JobCardController(JobCardService jobCardService, JobCardResponseMapper jobCardResponseMapper,
                             JobTaskService jobTaskService) {
        this.jobCardService = jobCardService;
        this.jobCardResponseMapper = jobCardResponseMapper;
        this.jobTaskService = jobTaskService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public JobCardResponse create(@RequestBody JobCard jobCard, Authentication authentication) {
        return jobCardResponseMapper.toResponse(jobCardService.createDraft(jobCard, authentication.getName()));
    }

    @PostMapping("/from-appointment/{appointmentId}")
    public ResponseEntity<JobCardResponse> createFromAppointment(
            @PathVariable UUID appointmentId, @RequestBody JobCard jobCard, Authentication authentication) {
        JobCardIntakeResult result = jobCardService.createFromAppointmentResult(
                appointmentId, jobCard, authentication.getName());
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(jobCardResponseMapper.toResponse(result.jobCard()));
    }

    @PostMapping("/from-reception/{receptionId}")
    public ResponseEntity<JobCardResponse> createFromReception(
            @PathVariable(name = "receptionId") UUID receptionId,
            @Valid @RequestBody(required = false) JobCardFromReceptionRequest request,
            Authentication authentication) {
        JobCardIntakeResult result = jobCardService.createFromReception(
                receptionId, request == null ? null : request.foremanId(), authentication.getName());
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(jobCardResponseMapper.toResponse(result.jobCard()));
    }

    @PatchMapping("/{id}/dispatch")
    public JobCardDispatchResponse dispatch(
            @PathVariable(name = "id") UUID id,
            @Valid @RequestBody JobCardDispatchRequest request,
            Authentication authentication) {
        return jobCardService.dispatch(id, request, authentication.getName());
    }

    @GetMapping("/technician-tasks")
    public List<com.mekong.workshop.entity.JobTask> getTechnicianTasks(
            @RequestParam(required = false) UUID technicianId,
            Authentication authentication) {
        return jobTaskService.getByTechnician(technicianId, authentication);
    }

    @GetMapping
    public List<JobCardResponse> getAll(
            @RequestParam(required = false) String vin,
            @RequestParam(required = false) String status,
            Authentication authentication) {
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        if (customerId != null) {
            List<JobCard> jobCards = vin == null || vin.isBlank()
                    ? jobCardService.getByCustomerId(customerId)
                    : jobCardService.getByCustomerIdAndVin(customerId, vin);
            if (status != null && !status.isBlank()) {
                jobCards = jobCards.stream()
                        .filter(jobCard -> status.equalsIgnoreCase(jobCard.getStatus()))
                        .toList();
            }
            return jobCardResponseMapper.toResponses(jobCards);
        }
        List<JobCard> jobCards = jobCardService.getVisibleToStaff(authentication);
        if (status != null && !status.isBlank()) {
            jobCards = jobCards.stream()
                    .filter(jobCard -> status.equalsIgnoreCase(jobCard.getStatus()))
                    .toList();
        }
        if (vin != null && !vin.isBlank()) {
            jobCards = jobCards.stream().filter(jobCard -> vin.equals(jobCard.getVin())).toList();
        }
        return jobCardResponseMapper.toResponses(jobCards);
    }

    public List<JobCardResponse> getAll(String vin, Authentication authentication) {
        return getAll(vin, null, authentication);
    }

    @GetMapping("/{id}")
    public JobCardResponse get(@PathVariable UUID id, Authentication authentication,
                               HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        JobCard jobCard = customerId == null
                ? jobCardService.getVisibleToStaff(id, authentication) : jobCardService.get(id, customerId);
        return jobCardResponseMapper.toResponse(jobCard);
    }

    @PatchMapping("/{id}")
    public JobCardResponse updateDetails(@PathVariable UUID id,
                                         @Valid @RequestBody JobCardUpdateRequest request,
                                         Authentication authentication) {
        return jobCardResponseMapper.toResponse(
                jobCardService.updateDetails(id, request, authentication.getName()));
    }

    @GetMapping("/{id}/change-logs")
    public List<com.mekong.workshop.entity.JobCardChangeLog> getChangeLogs(
            @PathVariable UUID id, Authentication authentication) {
        return jobCardService.getChangeLogs(
                id, WorkshopCustomerIdentity.customerId(authentication), authentication);
    }

    @PatchMapping("/{id}/status")
    public JobCardResponse updateStatus(
            @PathVariable UUID id, @RequestParam String status, Authentication authentication) {
        return jobCardResponseMapper.toResponse(
                jobCardService.updateStatus(id, status, authentication.getName()));
    }

    @PostMapping("/{id}/checkout")
    public InvoiceDTO checkout(@PathVariable UUID id, Authentication authentication) {
        return jobCardService.checkout(id, authentication.getName());
    }

    @PatchMapping("/{id}/cancel")
    public JobCardResponse cancel(@PathVariable UUID id,
                                  @RequestParam(required = false) String reason,
                                  Authentication authentication) {
        return jobCardResponseMapper.toResponse(
                jobCardService.cancel(id, reason, authentication.getName()));
    }

    @PatchMapping({"/{id}/handover", "/{id}/complete"})
    public JobCardResponse handover(@PathVariable UUID id, Authentication authentication) {
        return jobCardResponseMapper.toResponse(
                jobCardService.handover(id, authentication.getName()));
    }

    @PatchMapping("/{id}/assignment")
    public JobCardResponse assignPersonnel(@PathVariable UUID id,
                                   @RequestParam(required = false) UUID serviceAdvisorId,
                                   @RequestParam(required = false) UUID foremanId) {
        return jobCardResponseMapper.toResponse(
                jobCardService.assignPersonnel(id, serviceAdvisorId, foremanId));
    }

}
