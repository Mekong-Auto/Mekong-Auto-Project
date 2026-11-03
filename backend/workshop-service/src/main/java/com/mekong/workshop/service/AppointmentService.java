package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.repository.AppointmentRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AppointmentService {

    @Autowired
    private AppointmentRepository appointmentRepository;

    // Tạo lịch hẹn mới
    public Appointment createAppointment(Appointment appointment) {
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
}