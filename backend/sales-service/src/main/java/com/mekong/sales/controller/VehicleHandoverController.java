package com.mekong.sales.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.dto.request.HandoverListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.HandoverResponse;
import com.mekong.sales.dto.response.HandoverSignedDocumentResponse;
import com.mekong.sales.exception.HandoverException;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.VehicleHandoverService;
import jakarta.validation.Valid;
import java.io.FilterInputStream;
import java.util.List;
import java.util.UUID;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/sales")
public class VehicleHandoverController {
    private static final String READ =
            "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER','FINANCE_CASHIER','CUSTOMER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private final VehicleHandoverService service;

    public VehicleHandoverController(VehicleHandoverService service) { this.service = service; }

    @GetMapping("/vehicle-handovers")
    @PreAuthorize(READ)
    public ApiResponse<List<HandoverResponse>> list(@Valid @ModelAttribute HandoverListRequest request) {
        return service.list(request);
    }

    @GetMapping("/vehicle-handovers/{handoverId}")
    @PreAuthorize(READ)
    public ApiResponse<HandoverResponse> get(@PathVariable("handoverId") String id) {
        return ApiResponse.of(service.get(parseId(id)));
    }

    @PostMapping("/contracts/{contractId}/vehicle-handover")
    @PreAuthorize(WRITE)
    public ResponseEntity<ApiResponse<HandoverResponse>> create(@PathVariable("contractId") String contractId,
            @RequestBody ObjectNode body) {
        var result = service.create(parseId(contractId), body);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(ApiResponse.of(result.response()));
    }

    @PatchMapping("/vehicle-handovers/{handoverId}")
    @PreAuthorize(WRITE)
    public ApiResponse<HandoverResponse> patch(@PathVariable("handoverId") String id, @RequestBody ObjectNode body) {
        return ApiResponse.of(service.patch(parseId(id), body));
    }

    @PostMapping("/vehicle-handovers/{handoverId}/complete")
    @PreAuthorize(WRITE)
    public ApiResponse<HandoverResponse> complete(@PathVariable("handoverId") String id,
            @RequestBody(required = false) ObjectNode body) {
        if (body != null && !body.isEmpty()) throw new HandoverException(400, "INVALID_REQUEST");
        return ApiResponse.of(service.complete(parseId(id)));
    }

    @PostMapping(path = "/vehicle-handovers/{handoverId}/signed-document", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public ApiResponse<HandoverSignedDocumentResponse> uploadSignedDocument(@PathVariable("handoverId") String id,
            @RequestPart("file") MultipartFile file) {
        return ApiResponse.of(service.uploadSignedDocument(parseId(id), file));
    }

    @GetMapping("/vehicle-handovers/{handoverId}/signed-document")
    @PreAuthorize(READ)
    public ResponseEntity<InputStreamResource> downloadSignedDocument(@PathVariable("handoverId") String id) {
        var handoverId = parseId(id);
        var content = service.openSignedDocument(handoverId);
        var metadata = content.metadata();
        String extension = switch (metadata.contentType()) {
            case MediaType.APPLICATION_PDF_VALUE -> ".pdf";
            case MediaType.IMAGE_JPEG_VALUE -> ".jpg";
            case MediaType.IMAGE_PNG_VALUE -> ".png";
            default -> {
                content.close();
                throw new HandoverException(503, "CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE");
            }
        };
        var stream = new InputStreamResource(new FilterInputStream(content.stream()) {
            @Override public void close() {
                content.close();
            }
        });
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(metadata.contentType()))
                .contentLength(metadata.sizeBytes())
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename("bien-ban-ban-giao-" + handoverId + extension).build().toString())
                .body(stream);
    }

    private static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException exception) {
            throw new HandoverException(400, "INVALID_REQUEST");
        }
    }
}
