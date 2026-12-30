package com.mekong.sales.controller;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.ContractService;
import com.mekong.sales.service.ContractWorkflowService;
import com.mekong.sales.service.ContractWorkflowService.DownloadedDocument;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.FilterInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/contracts")
public class ContractController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER','FINANCE_CASHIER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private static final String MANAGER = "hasRole('SALES_MANAGER')";
    private static final int SIGN_BODY_MAX_BYTES = 4096;
    private final ContractService service;
    private final ContractWorkflowService workflowService;
    private final ObjectMapper objectMapper;

    public ContractController(ContractService service, ContractWorkflowService workflowService, ObjectMapper objectMapper) {
        this.service = service;
        this.workflowService = workflowService;
        this.objectMapper = objectMapper;
    }

    @PostMapping @ResponseStatus(HttpStatus.CREATED) @PreAuthorize(WRITE)
    public ApiResponse<ContractResponse> create(@Valid @RequestBody CreateContractRequest request) {
        return ApiResponse.of(service.create(request));
    }

    @GetMapping @PreAuthorize(READ)
    public ApiResponse<List<ContractResponse>> list(@Valid @ModelAttribute ContractListRequest request) {
        return service.list(request);
    }

    @GetMapping("/{id}") @PreAuthorize(READ)
    public ApiResponse<ContractResponse> get(@PathVariable("id") String id) {
        return ApiResponse.of(service.get(parseId(id)));
    }

    @PatchMapping("/{id}") @PreAuthorize(WRITE)
    public ApiResponse<ContractResponse> patch(@PathVariable("id") String id, @Valid @RequestBody PatchContractRequest request) {
        return ApiResponse.of(service.patch(parseId(id), request));
    }

    @PostMapping("/{id}/cancel") @PreAuthorize(WRITE)
    public ApiResponse<CancelContractResponse> cancel(@PathVariable("id") String id,
            @Valid @RequestBody CancelContractRequest request) {
        return ApiResponse.of(service.cancel(parseId(id), request.getReason()));
    }

    @GetMapping("/review-queue") @PreAuthorize(MANAGER)
    public ApiResponse<List<ContractReviewQueueItem>> reviewQueue() {
        return ApiResponse.of(workflowService.reviewQueue());
    }

    @GetMapping("/{id}/workflow") @PreAuthorize(READ)
    public ApiResponse<ContractWorkflowResponse> workflow(@PathVariable("id") String id) {
        return ApiResponse.of(workflowService.get(parseId(id)));
    }

    @PostMapping("/{id}/workflow/submit") @PreAuthorize(WRITE)
    public ApiResponse<ContractWorkflowResponse> submit(@PathVariable("id") String id) {
        return ApiResponse.of(workflowService.submit(parseId(id)));
    }

    @PostMapping("/{id}/workflow/review") @PreAuthorize(MANAGER)
    public ApiResponse<ContractWorkflowResponse> review(
            @PathVariable("id") String id,
            @Valid @RequestBody ContractWorkflowReviewRequest request) {
        return ApiResponse.of(workflowService.review(parseId(id), request));
    }

    @PostMapping(path = "/{id}/workflow/signed-document", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public ApiResponse<ContractWorkflowResponse> uploadSignedDocument(
            @PathVariable("id") String id,
            @RequestPart("file") MultipartFile file) {
        return ApiResponse.of(workflowService.uploadSignedDocument(parseId(id), file));
    }

    @GetMapping("/{id}/workflow/documents/{documentId}") @PreAuthorize(READ)
    public ResponseEntity<InputStreamResource> downloadSignedDocument(
            @PathVariable("id") String id,
            @PathVariable("documentId") String documentId) {
        DownloadedDocument document = workflowService.openDocument(parseId(id), parseId(documentId));
        var content = document.content();
        String extension = switch (content.metadata().contentType()) {
            case "application/pdf" -> ".pdf";
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            default -> throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR);
        };
        String safeName = document.contractNumber().replaceAll("[^A-Za-z0-9._-]", "_") + "-signed" + extension;
        InputStreamResource body = new InputStreamResource(new FilterInputStream(content.stream()) {
            @Override
            public void close() throws IOException {
                try {
                    super.close();
                } finally {
                    content.close();
                }
            }
        });
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(content.metadata().contentType()))
                .contentLength(content.metadata().sizeBytes())
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + safeName + "\"; filename*=UTF-8''"
                                + java.net.URLEncoder.encode(safeName, StandardCharsets.UTF_8).replace("+", "%20"))
                .body(body);
    }

    @PostMapping("/{id}/workflow/signature-resubmission") @PreAuthorize(MANAGER)
    public ApiResponse<ContractWorkflowResponse> requestDocumentResubmission(
            @PathVariable("id") String id,
            @Valid @RequestBody ContractDocumentDecisionRequest request) {
        return ApiResponse.of(workflowService.requestDocumentResubmission(parseId(id), request));
    }

    @PostMapping("/{id}/workflow/verify") @PreAuthorize(MANAGER)
    public ApiResponse<ContractWorkflowResponse> verifySignature(@PathVariable("id") String id) {
        return ApiResponse.of(workflowService.verifySignature(parseId(id)));
    }

    @PostMapping("/{id}/sign") @PreAuthorize(WRITE)
    public ApiResponse<ContractResponse> sign(@PathVariable("id") String id, HttpServletRequest httpRequest) {
        requireEmptyOrEmptyObjectBody(httpRequest);
        workflowService.verifySignature(parseId(id));
        return ApiResponse.of(service.get(parseId(id)));
    }

    private void requireEmptyOrEmptyObjectBody(HttpServletRequest httpRequest) {
        byte[] rawBody;
        try {
            rawBody = httpRequest.getInputStream().readNBytes(SIGN_BODY_MAX_BYTES + 1);
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (rawBody.length > SIGN_BODY_MAX_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (rawBody.length == 0) {
            return;
        }
        try {
            Object parsed = objectMapper.readerFor(Object.class)
                    .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                    .readValue(rawBody);
            if (!(parsed instanceof Map<?, ?> map) || !map.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            }
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }

    private static UUID parseId(String id) {
        try {
            return CurrentActor.parseUserId(id);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }
}
