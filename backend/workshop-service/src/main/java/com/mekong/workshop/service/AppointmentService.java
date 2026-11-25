package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.entity.CustomerVehicle;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.time.format.DateTimeFormatter;
import java.time.ZoneId;

@Service
public class AppointmentService {

    @Autowired
    private AppointmentRepository appointmentRepository;

    @Autowired
    private CustomerVehicleRepository customerVehicleRepository;

    @Autowired
    private ServiceBayRepository serviceBayRepository;

    // Tạo lịch hẹn mới
    public Appointment createAppointment(Appointment appointment) {
        return createAppointment(appointment, null);
    }

    public Appointment createAppointment(Appointment appointment, UUID customerId) {
        appointment.setId(null);
        if (customerId != null) {
            appointment.setCustomerId(customerId);
            appointment.setServiceAdvisorId(null);
            appointment.setStatus("BOOKED");
        }
        if (appointment.getAppointmentCode() == null || appointment.getAppointmentCode().isBlank()) {
            appointment.setAppointmentCode("APT-" + LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).format(DateTimeFormatter.BASIC_ISO_DATE)
                    + "-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase(Locale.ROOT));
        }
        if (appointment.getCustomerId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Customer ID is required");
        }
        if (appointment.getAppointmentDate() == null
                || !appointment.getAppointmentDate().isAfter(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Appointment date must be in the future");
        }
        if (!List.of("PERIODIC_MAINTENANCE", "RECALL", "GENERAL_REPAIR")
                .contains(appointment.getServiceType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid appointment service type");
        }
        if (appointment.getVin() == null || appointment.getVin().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN is required");
        }
        appointment.setVin(appointment.getVin().trim().toUpperCase(Locale.ROOT));
        if (customerId != null) {
            validateVinOwnership(appointment.getVin(), customerId);
        } else {
            validateVin(appointment.getVin());
        }
        // Gán trạng thái mặc định theo constraint của cơ sở dữ liệu.
        if (appointment.getStatus() == null || appointment.getStatus().isEmpty()) {
            appointment.setStatus("BOOKED");
        }
        if (serviceBayRepository != null) {
            LocalDateTime slotStart = appointment.getAppointmentDate()
                    .withMinute(appointment.getAppointmentDate().getMinute() < 30 ? 0 : 30)
                    .withSecond(0)
                    .withNano(0);
            LocalDateTime slotEnd = slotStart.plusMinutes(30);
            long capacity = serviceBayRepository.countByActiveTrue();
            if (capacity <= 0) {
                throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "WORKSHOP_NOT_READY",
                        "Xưởng hiện chưa có khoang dịch vụ hoạt động. Vui lòng liên hệ quản trị viên.");
            }
            long activeAppointments = appointmentRepository
                    .countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndStatusNot(
                            slotStart, slotEnd, "CANCELLED");
            if (activeAppointments >= capacity) {
                throw new BusinessException(HttpStatus.CONFLICT, "SLOT_FULL",
                        "Khung giờ bạn chọn đã đầy. Vui lòng chọn khung giờ khác.");
            }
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

    public Page<Appointment> getByCustomerId(UUID customerId, Pageable pageable) {
        if (customerId == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Customer account is not linked to a vehicle owner");
        }
        return appointmentRepository.findByCustomerId(customerId, pageable);
    }

    public Appointment cancel(UUID id, UUID customerId) {
        Appointment appointment = appointmentRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Appointment not found"));
        if (customerId == null || !customerId.equals(appointment.getCustomerId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Appointment not found");
        }
        if (!"BOOKED".equals(appointment.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only BOOKED appointments can be cancelled");
        }
        appointment.setStatus("CANCELLED");
        return appointmentRepository.save(appointment);
    }

    public Appointment updateStatus(UUID id, String status) {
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
        if (vin == null || !vin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must be a valid 17-character VIN");
        }
        if (!customerVehicleRepository.existsById(vin)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN not found in workshop customer vehicles");
        }
    }

    private void validateVinOwnership(String vin, UUID customerId) {
        if (vin == null || !vin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must be a valid 17-character VIN");
        }
        CustomerVehicle vehicle = customerVehicleRepository.findById(vin)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe này trong tài khoản của bạn."));
        if (!customerId.equals(vehicle.getCustomerId())) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe này trong tài khoản của bạn.");
        }
    }
}