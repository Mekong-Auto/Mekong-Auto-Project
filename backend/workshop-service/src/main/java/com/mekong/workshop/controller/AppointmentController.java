package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.AppointmentActionRequest;
import com.mekong.workshop.dto.AppointmentAvailabilityDTO;
import com.mekong.workshop.dto.AppointmentAvailabilityRequest;
import com.mekong.workshop.dto.AppointmentCreateRequest;
import com.mekong.workshop.dto.AppointmentDayAvailabilityDTO;
import com.mekong.workshop.dto.AppointmentDayAvailabilityRequest;
import com.mekong.workshop.dto.AppointmentHistoryResponseDTO;
import com.mekong.workshop.dto.AppointmentRescheduleRequest;
import com.mekong.workshop.dto.AppointmentResponseDTO;
import com.mekong.workshop.dto.AppointmentReminderRequest;
import com.mekong.workshop.service.AppointmentService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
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
@RequestMapping("/api/v1/services/appointments")
public class AppointmentController {

    private final AppointmentService appointmentService;

    public AppointmentController(AppointmentService appointmentService) {
        this.appointmentService = appointmentService;
    }

    @PostMapping("/availability")
    public AppointmentAvailabilityDTO checkAvailability(
            @Valid @RequestBody AppointmentAvailabilityRequest request,
            Authentication authentication) {
        return appointmentService.checkAvailability(request, authentication);
    }

    @PostMapping("/availability/day")
    public AppointmentDayAvailabilityDTO checkDayAvailability(
            @Valid @RequestBody AppointmentDayAvailabilityRequest request,
            Authentication authentication) {
        return appointmentService.checkDayAvailability(request, authentication);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AppointmentResponseDTO createAppointment(
            @Valid @RequestBody AppointmentCreateRequest request,
            Authentication authentication) {
        return appointmentService.createAppointment(request, authentication);
    }

    @GetMapping("/mine")
    public Page<AppointmentResponseDTO> getMyAppointments(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication authentication) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.max(1, Math.min(size, 100));
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by("appointmentDate").ascending());
        return appointmentService.getByCustomerId(
                WorkshopCustomerIdentity.customerId(authentication), pageable);
    }

    @GetMapping
    public List<AppointmentResponseDTO> getAppointments(
            @RequestParam(required = false) String vin) {
        return appointmentService.getAppointmentViews(vin);
    }

    @GetMapping("/{id}/history")
    public List<AppointmentHistoryResponseDTO> getHistory(
            @PathVariable UUID id, Authentication authentication) {
        return appointmentService.getHistory(id, authentication).stream()
                .map(AppointmentHistoryResponseDTO::from).toList();
    }

    @PatchMapping("/{id}/confirm")
    public AppointmentResponseDTO confirm(
            @PathVariable UUID id, Authentication authentication) {
        return appointmentService.confirm(id, authentication);
    }

    @PatchMapping("/{id}/arrived")
    public AppointmentResponseDTO markArrived(
            @PathVariable UUID id, Authentication authentication) {
        return appointmentService.markArrived(id, authentication);
    }

    @PatchMapping("/{id}/no-show")
    public AppointmentResponseDTO markNoShow(
            @PathVariable UUID id,
            @Valid @RequestBody AppointmentActionRequest request,
            Authentication authentication) {
        return appointmentService.markNoShow(id, request, authentication);
    }

    @PostMapping("/{id}/remind")
    public AppointmentResponseDTO remind(
            @PathVariable UUID id,
            @Valid @RequestBody AppointmentReminderRequest request,
            Authentication authentication) {
        return appointmentService.remind(id, request, authentication);
    }

    @PatchMapping("/{id}/schedule")
    public AppointmentResponseDTO reschedule(
            @PathVariable UUID id,
            @Valid @RequestBody AppointmentRescheduleRequest request,
            Authentication authentication) {
        return appointmentService.reschedule(id, request, authentication);
    }

    @PatchMapping("/{id}/cancel")
    public AppointmentResponseDTO cancel(
            @PathVariable UUID id,
            @Valid @RequestBody(required = false) AppointmentActionRequest request,
            Authentication authentication) {
        return appointmentService.cancel(id, request, authentication);
    }
}
