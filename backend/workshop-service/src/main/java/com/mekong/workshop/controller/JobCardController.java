package com.mekong.workshop.controller;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.config.WorkshopCustomerIdentity;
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

@RestController
@RequestMapping("/api/v1/services/job-cards")
public class JobCardController {

    private final JobCardService jobCardService;

    public JobCardController(JobCardService jobCardService) {
        this.jobCardService = jobCardService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public JobCard create(@RequestBody JobCard jobCard) {
        return jobCardService.create(jobCard);
    }

    @PostMapping("/from-appointment/{appointmentId}")
    @ResponseStatus(HttpStatus.CREATED)
    public JobCard createFromAppointment(@PathVariable UUID appointmentId, @RequestBody JobCard jobCard) {
        return jobCardService.createFromAppointment(appointmentId, jobCard);
    }

    @GetMapping
    public List<JobCard> getAll(@RequestParam(required = false) String vin, Authentication authentication) {
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        if (customerId != null) {
            return vin == null || vin.isBlank()
                    ? jobCardService.getByCustomerId(customerId)
                    : jobCardService.getByCustomerIdAndVin(customerId, vin);
        }
        return vin == null || vin.isBlank() ? jobCardService.getAll() : jobCardService.getByVin(vin);
    }

    @GetMapping("/{id}")
    public JobCard get(@PathVariable UUID id, Authentication authentication) {
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        return customerId == null ? jobCardService.get(id) : jobCardService.get(id, customerId);
    }

    @PatchMapping("/{id}/status")
    public JobCard updateStatus(@PathVariable UUID id, @RequestParam String status) {
        return jobCardService.updateStatus(id, status);
    }

    @PostMapping("/{id}/checkout")
    public InvoiceDTO checkout(@PathVariable UUID id) {
        return jobCardService.checkout(id);
    }

    @PatchMapping("/{id}/assignment")
    public JobCard assignPersonnel(@PathVariable UUID id,
                                   @RequestParam(required = false) UUID serviceAdvisorId,
                                   @RequestParam(required = false) UUID foremanId) {
        return jobCardService.assignPersonnel(id, serviceAdvisorId, foremanId);
    }

}
