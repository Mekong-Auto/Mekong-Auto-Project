package com.mekong.workshop.controller;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.AppointmentResponseDTO;
import com.mekong.workshop.dto.AppointmentScheduleRequest;
import com.mekong.workshop.service.AppointmentService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/appointments")
public class AppointmentController {

    @Autowired
    private AppointmentService appointmentService;

    // API: Tạo lịch hẹn mới
    @PostMapping
    public ResponseEntity<Appointment> createAppointment(
            @RequestBody Appointment appointment, Authentication authentication) {
        Appointment savedAppointment = appointmentService.createAppointment(
                appointment, WorkshopCustomerIdentity.customerId(authentication));
        return ResponseEntity.ok(savedAppointment);
    }

    @GetMapping("/mine")
    public Page<Appointment> getMyAppointments(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication authentication) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.max(1, Math.min(size, 100));
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by("appointmentDate").ascending());
        return appointmentService.getByCustomerId(
                WorkshopCustomerIdentity.customerId(authentication), pageable);
    }

    // API: Tra cứu danh sách lịch hẹn (có thể lọc theo VIN nếu muốn)
    @GetMapping
    public ResponseEntity<List<AppointmentResponseDTO>> getAppointments(
            @RequestParam(required = false) String vin) {
        return ResponseEntity.ok(appointmentService.getAppointmentViews(vin));
    }

    @PatchMapping("/{id}/status")
    public Appointment updateStatus(@PathVariable UUID id, @RequestParam String status) {
        return appointmentService.updateStatus(id, status);
    }

    @PatchMapping("/{id}/schedule")
    public Appointment reschedule(@PathVariable UUID id, @RequestBody AppointmentScheduleRequest request) {
        return appointmentService.reschedule(id, request == null ? null : request.appointmentDate());
    }

    @PatchMapping("/{id}/cancel")
    public Appointment cancel(@PathVariable UUID id, Authentication authentication) {
        return appointmentService.cancel(
                id, WorkshopCustomerIdentity.customerId(authentication));
    }
}