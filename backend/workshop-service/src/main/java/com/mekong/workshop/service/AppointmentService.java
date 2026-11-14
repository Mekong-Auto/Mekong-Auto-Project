package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;

@Service
public class AppointmentService {

    @Autowired
    private AppointmentRepository appointmentRepository;

    @Autowired
    private CustomerVehicleRepository customerVehicleRepository;

    // Tạo lịch hẹn mới
    public Appointment createAppointment(Appointment appointment) {
        if (appointment.getCustomerId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Customer ID is required");
        }
        if (appointment.getAppointmentDate() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Appointment date is required");
        }
        if (appointment.getServiceType() == null || appointment.getServiceType().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Service type is required");
        }
        validateVin(appointment.getVin());
        // Gán trạng thái mặc định theo constraint của cơ sở dữ liệu.
        if (appointment.getStatus() == null || appointment.getStatus().isEmpty()) {
            appointment.setStatus("BOOKED");
        }
        return appointmentRepository.save(appointment);
    }

    // Lấy danh sách toàn bộ lịch hẹn
    public List<Appointment> getAllAppointments() {
        return appointmentRepository.findAll();
    }

    // Lấy danh sách lịch hẹn theo số VIN xe
    public List<Appointment> getAppointmentsByVin(String vin) {
        return appointmentRepository.findByVin(vin);
    }

    public Appointment updateStatus(java.util.UUID id, String status) {
        Appointment appointment = appointmentRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Appointment not found"));
        if (status == null || status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status is required");
        }
        String normalizedStatus = status.toUpperCase(Locale.ROOT);
        if (!List.of("CANCELLED", "RESCHEDULED").contains(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Appointment status must be CANCELLED or RESCHEDULED");
        }
        if ("CANCELLED".equals(appointment.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cancelled appointment cannot be changed");
        }
        appointment.setStatus(normalizedStatus);
        return appointmentRepository.save(appointment);
    }

    private void validateVin(String vin) {
        if (vin == null || vin.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN is required");
        }
        if (vin.length() != 17) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must contain exactly 17 characters");
        }
        if (!customerVehicleRepository.existsById(vin)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN not found in workshop customer vehicles");
        }
    }
}