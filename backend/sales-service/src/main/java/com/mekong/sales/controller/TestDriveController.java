package com.mekong.sales.controller;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.TestDriveService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/sales/test-drives")
public class TestDriveController {
    private static final String READ = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','GENERAL_MANAGER')";
    private static final String WRITE = "hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER')";
    private final TestDriveService service;
    public TestDriveController(TestDriveService service) { this.service = service; }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) @PreAuthorize(WRITE)
    public ApiResponse<TestDriveResponse> create(@Valid @RequestBody CreateTestDriveRequest request) { return ApiResponse.of(service.create(request)); }
    @GetMapping @PreAuthorize(READ)
    public ApiResponse<List<TestDriveResponse>> list(@Valid @ModelAttribute TestDriveListRequest request) { return service.list(request); }
    @GetMapping("/{id}") @PreAuthorize(READ)
    public ApiResponse<TestDriveResponse> get(@PathVariable("id") String id) { return ApiResponse.of(service.get(id(id))); }
    @PatchMapping("/{id}") @PreAuthorize(WRITE)
    public ApiResponse<TestDriveResponse> patch(@PathVariable("id") String id, @Valid @RequestBody PatchTestDriveRequest request) {
        return ApiResponse.of(service.patch(id(id), request));
    }
    @PatchMapping("/{id}/status") @PreAuthorize(WRITE)
    public ApiResponse<TestDriveResponse> status(@PathVariable("id") String id, @Valid @RequestBody TestDriveStatusRequest request) {
        return ApiResponse.of(service.status(id(id), request));
    }
    @PatchMapping("/{id}/feedback") @PreAuthorize(WRITE)
    public ApiResponse<TestDriveResponse> feedback(@PathVariable("id") String id, @Valid @RequestBody TestDriveFeedbackRequest request) {
        return ApiResponse.of(service.feedback(id(id), request));
    }
    @PatchMapping("/{id}/assignment") @PreAuthorize("hasRole('SALES_MANAGER')")
    public ApiResponse<TestDriveResponse> assignment(@PathVariable("id") String id, @Valid @RequestBody TestDriveAssignmentRequest request) {
        return ApiResponse.of(service.assignment(id(id), request));
    }
    private static UUID id(String value) {
        try { return CurrentActor.parseUserId(value); }
        catch (IllegalArgumentException exception) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST); }
    }
}
