package com.mekong.sales.controller;

import com.mekong.sales.client.LicenseImageStorage.StoredImageContent;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.LicenseImageUploadResponse;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.TestDriveLicenseImageService;
import java.io.FilterInputStream;
import java.io.IOException;
import java.util.UUID;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/test-drives/license-images")
public class TestDriveLicenseImageController {
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')";

    private final TestDriveLicenseImageService service;

    public TestDriveLicenseImageController(TestDriveLicenseImageService service) {
        this.service = service;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public ApiResponse<LicenseImageUploadResponse> upload(
            @RequestParam("leadId") String leadId,
            @RequestPart("file") MultipartFile file) {
        return ApiResponse.of(service.upload(parseId(leadId), file));
    }

    @GetMapping("/{leadId}/{imageId}")
    @PreAuthorize(READ)
    public ResponseEntity<InputStreamResource> read(
            @PathVariable("leadId") String leadId,
            @PathVariable("imageId") String imageId) {
        return streamResponse(service.openImage(parseId(leadId), parseId(imageId)));
    }

    static ResponseEntity<InputStreamResource> streamResponse(StoredImageContent content) {
        MediaType mediaType = MediaType.parseMediaType(content.metadata().contentType());
        long sizeBytes = content.metadata().sizeBytes();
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
                .contentType(mediaType)
                .contentLength(sizeBytes)
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .body(body);
    }

    static UUID parseId(String value) {
        try {
            return CurrentActor.parseUserId(value);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }
}
