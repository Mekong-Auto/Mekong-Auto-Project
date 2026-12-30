package com.mekong.workshop.controller;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.JobCardChangeLogDTO;
import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.JobCardListResponse;
import com.mekong.workshop.dto.TechnicianTaskListResponse;
import com.mekong.workshop.dto.JobCardIntakeResult;
import com.mekong.workshop.dto.JobCardFromReceptionRequest;
import com.mekong.workshop.dto.JobCardDispatchRequest;
import com.mekong.workshop.dto.JobCardDispatchResponse;
import com.mekong.workshop.dto.JobCardUpdateRequest;
import com.mekong.workshop.dto.InspectionSelectionRequest;
import com.mekong.workshop.dto.PolicyPartsRequest;
import com.mekong.workshop.service.JobCardResponseMapper;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.service.JobTaskService;
import com.mekong.workshop.config.WorkshopCustomerIdentity;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.Authentication;
import org.springframework.security.access.prepost.PreAuthorize;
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
import java.time.LocalDate;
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
                appointmentId, jobCard, authentication);
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(jobCardResponseMapper.toResponse(result.jobCard()));
    }

    @PostMapping("/from-reception/{receptionId}")
    public ResponseEntity<JobCardResponse> createFromReception(
            @PathVariable(name = "receptionId") UUID receptionId,
            @Valid @RequestBody(required = false) JobCardFromReceptionRequest request,
            Authentication authentication) {
        JobCardIntakeResult result = jobCardService.createFromReception(
                receptionId, request, authentication);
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

    @PatchMapping("/{id}/inspection-selection")
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC')")
    public JobCardResponse updateInspectionSelection(
            @PathVariable(name = "id") UUID id,
            @Valid @RequestBody InspectionSelectionRequest request,
            Authentication authentication) {
        return jobCardResponseMapper.toResponse(
                jobCardService.updateInspectionSelection(id, request, authentication.getName()));
    }

    @GetMapping("/technician-tasks")
    public List<TechnicianTaskListResponse> getTechnicianTasks(
            @RequestParam(name = "technicianId", required = false) UUID technicianId,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "fromDate", required = false) LocalDate fromDate,
            @RequestParam(name = "toDate", required = false) LocalDate toDate,
            @RequestParam(name = "includeHistorical", defaultValue = "false") boolean includeHistorical,
            @RequestParam(name = "includeFinished", defaultValue = "false") boolean includeFinished,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "50") int size,
            Authentication authentication,
            HttpServletResponse response) {
        Pageable pageable = listPage(page, size);
        Page<TechnicianTaskListResponse> result = jobTaskService.getTechnicianTasksForList(
                technicianId, status, fromDate, toDate, includeHistorical, includeFinished, pageable, authentication);
        setPageHeaders(response, result);
        return result.getContent();
    }

    @GetMapping
    public List<JobCardListResponse> getAll(
            @RequestParam(name = "vin", required = false) String vin,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "fromDate", required = false) LocalDate fromDate,
            @RequestParam(name = "toDate", required = false) LocalDate toDate,
            @RequestParam(name = "includeHistorical", defaultValue = "false") boolean includeHistorical,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "50") int size,
            Authentication authentication,
            HttpServletResponse response) {
        Pageable pageable = listPage(page, size);
        Page<JobCard> jobCards = jobCardService.getVisibleForList(
                authentication, vin, status, fromDate, toDate, includeHistorical, pageable);
        Page<JobCardListResponse> result = jobCardResponseMapper.toListResponses(jobCards);
        setPageHeaders(response, result);
        return result.getContent();
    }

    public record SettlementJob(UUID id, String jobCardNumber, String vin, String customerName) { }
    public record SettlementPage(List<SettlementJob> items, boolean hasNext) { }
    public record SettlementSource(UUID id, String jobCardNumber, UUID customerId, String status, UUID currentQuotationId) { }

    @GetMapping("/settlement-queue")
    @PreAuthorize("hasRole('FINANCE_CASHIER')")
    public SettlementPage settlementQueue(@RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size, HttpServletResponse response) {
        Pageable bounds = listPage(page, size);
        var jobs = jobCardService.listForSettlement(PageRequest.of(bounds.getPageNumber(), bounds.getPageSize(),
                Sort.by(Sort.Direction.DESC, "createdAt", "id")));
        var result = jobCardResponseMapper.toListResponses(jobs);
        response.setHeader("Cache-Control", "no-store");
        return new SettlementPage(result.map(row -> new SettlementJob(row.id(), row.jobCardNumber(), row.vin(), row.customerName()))
                .getContent(), result.hasNext());
    }

    @GetMapping("/{id}")
    public Object get(@PathVariable UUID id, Authentication authentication,
                               HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        JobCard jobCard = customerId == null
                ? jobCardService.getVisibleToStaff(id, authentication) : jobCardService.get(id, customerId);
        JobCardResponse result = jobCardResponseMapper.toResponse(jobCard);
        if (authentication.getAuthorities().stream().anyMatch(role -> "ROLE_FINANCE_CASHIER".equals(role.getAuthority()))) {
            return new SettlementSource(result.id(), result.jobCardNumber(), result.customerId(), result.status(), result.currentQuotationId());
        }
        return result;
    }

    @PatchMapping("/{id}")
    public JobCardResponse updateDetails(@PathVariable UUID id,
                                         @Valid @RequestBody JobCardUpdateRequest request,
                                         Authentication authentication) {
        return jobCardResponseMapper.toResponse(
                jobCardService.updateDetails(id, request, authentication.getName()));
    }

    @GetMapping("/{id}/change-logs")
    public List<JobCardChangeLogDTO> getChangeLogs(
            @PathVariable UUID id, Authentication authentication) {
        return jobCardResponseMapper.toChangeLogResponses(jobCardService.getChangeLogs(
                id, WorkshopCustomerIdentity.customerId(authentication), authentication));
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

    @GetMapping("/{id}/invoice")
    public InvoiceDTO getInvoice(@PathVariable UUID id, Authentication authentication,
                                 HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        if (customerId == null) {
            jobCardService.getVisibleToStaff(id, authentication);
        } else {
            jobCardService.get(id, customerId);
        }
        return jobCardService.getInvoice(id);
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

    @PostMapping("/{id}/policy-parts/reserve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC','WARRANTY_SPECIALIST',"
            + "'SERVICE_MANAGER','ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public void reservePolicyParts(
            @PathVariable("id") UUID id,
            @RequestBody(required = false) PolicyPartsRequest request,
            Authentication authentication) {
        jobCardService.reservePolicyParts(id, request, authentication.getName());
    }

    @PostMapping("/{id}/policy-parts/issue")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC','WARRANTY_SPECIALIST',"
            + "'SERVICE_MANAGER','ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public void issuePolicyParts(
            @PathVariable("id") UUID id,
            @RequestBody(required = false) PolicyPartsRequest request,
            Authentication authentication) {
        jobCardService.issuePolicyParts(id, request, authentication.getName());
    }

    @PatchMapping("/{id}/assignment")
    public JobCardResponse assignPersonnel(@PathVariable UUID id,
                                   @RequestParam(required = false) UUID serviceAdvisorId,
                                   @RequestParam(required = false) UUID foremanId) {
        return jobCardResponseMapper.toResponse(
                jobCardService.assignPersonnel(id, serviceAdvisorId, foremanId));
    }

    private Pageable listPage(int page, int size) {
        if (page < 0 || size < 1 || size > 200) {
            throw new org.springframework.web.server.ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "page must be >= 0 and size must be between 1 and 200");
        }
        return PageRequest.of(page, size);
    }

    private void setPageHeaders(HttpServletResponse response, Page<?> page) {
        if (response == null) {
            return;
        }
        response.setHeader("X-Total-Count", Long.toString(page.getTotalElements()));
        response.setHeader("X-Page", Integer.toString(page.getNumber()));
        response.setHeader("X-Page-Size", Integer.toString(page.getSize()));
        response.setHeader("X-Total-Pages", Integer.toString(page.getTotalPages()));
    }

}
