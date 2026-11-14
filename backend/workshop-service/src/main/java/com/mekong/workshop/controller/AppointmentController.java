package com.mekong.workshop.controller;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.service.AppointmentService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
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
    public ResponseEntity<Appointment> createAppointment(@RequestBody Appointment appointment) {
        Appointment savedAppointment = appointmentService.createAppointment(appointment);
        return ResponseEntity.ok(savedAppointment);
    }

    // API: Tra cứu danh sách lịch hẹn (có thể lọc theo VIN nếu muốn)
    @GetMapping
    public ResponseEntity<List<Appointment>> getAppointments(
            @RequestParam(required = false) String vin) {
        if (vin != null && !vin.trim().isEmpty()) {
            return ResponseEntity.ok(appointmentService.getAppointmentsByVin(vin));
        }
        return ResponseEntity.ok(appointmentService.getAllAppointments());
    }

    @PatchMapping("/{id}/status")
    public Appointment updateStatus(@PathVariable UUID id, @RequestParam String status) {
        return appointmentService.updateStatus(id, status);
    }
}