package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.dto.AppointmentResponseDTO;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.time.format.DateTimeFormatter;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AppointmentService {
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final List<String> SLOT_STATUSES = List.of("BOOKED", "RESCHEDULED");

    @Autowired
    private AppointmentRepository appointmentRepository;

    @Autowired
    private CustomerVehicleRepository customerVehicleRepository;

    @Autowired
    private ServiceBayRepository serviceBayRepository;

    // Tạo lịch hẹn mới
    @Transactional
    public Appointment createAppointment(Appointment appointment) {
        return createAppointment(appointment, null);
    }

    @Transactional
    public Appointment createAppointment(Appointment appointment, UUID customerId) {
        if (appointment == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "APPOINTMENT_INVALID_STATE",
                    "Thông tin lịch hẹn không hợp lệ.");
        }
        appointment.setId(null);
        if (customerId != null) {
            appointment.setCustomerId(customerId);
            appointment.setServiceAdvisorId(null);
        }
        appointment.setStatus("BOOKED");
        if (appointment.getAppointmentCode() == null || appointment.getAppointmentCode().isBlank()) {
            appointment.setAppointmentCode("APT-" + LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).format(DateTimeFormatter.BASIC_ISO_DATE)
                    + "-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase(Locale.ROOT));
        }
        if (appointment.getCustomerId() == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "CUSTOMER_ID_REQUIRED",
                    "Vui lòng cung cấp khách hàng cho lịch hẹn.");
        }
        if (appointment.getAppointmentDate() == null
                || !appointment.getAppointmentDate().isAfter(LocalDateTime.now(VIETNAM_ZONE))) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "APPOINTMENT_PAST_DATE",
                    "Thời gian hẹn phải nằm trong tương lai.");
        }
        validateSlot(appointment.getAppointmentDate());
        if (!List.of("PERIODIC_MAINTENANCE", "RECALL", "GENERAL_REPAIR")
                .contains(appointment.getServiceType())) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_SERVICE_TYPE",
                    "Loại dịch vụ đặt hẹn không hợp lệ.");
        }
        if (appointment.getVin() == null || appointment.getVin().isBlank()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "VIN_REQUIRED",
                    "Vui lòng cung cấp số VIN.");
        }
        appointment.setVin(appointment.getVin().trim().toUpperCase(Locale.ROOT));
        if (customerId != null) {
            validateVinOwnership(appointment.getVin(), customerId);
        } else {
            validateVin(appointment.getVin());
        }
        ensureSlotAvailable(appointment.getAppointmentDate(), null);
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

    public List<AppointmentResponseDTO> getAppointmentViews(String vin) {
        List<Appointment> appointments = vin == null || vin.isBlank()
                ? appointmentRepository.findAll()
                : appointmentRepository.findByVin(vin.trim().toUpperCase(Locale.ROOT));
        if (appointments.isEmpty()) {
            return List.of();
        }
        Map<String, CustomerVehicle> vehiclesByVin = customerVehicleRepository.findByVinIn(
                        appointments.stream().map(Appointment::getVin).distinct().toList())
                .stream().collect(Collectors.toMap(CustomerVehicle::getVin, Function.identity()));
        return appointments.stream().map(appointment -> {
            CustomerVehicle vehicle = vehiclesByVin.get(appointment.getVin());
            String vehicleModel = vehicle == null ? null : vehicle.getBrand() + " " + vehicle.getModel();
            return new AppointmentResponseDTO(
                    appointment.getId(), appointment.getVin(), appointment.getCustomerId(),
                    appointment.getServiceAdvisorId(), appointment.getAppointmentDate(),
                    appointment.getMileageMilestone(), appointment.getServiceType(), appointment.getStatus(),
                    appointment.getNote(), appointment.getLicensePlate(), appointment.getAppointmentCode(),
                    appointment.getCheckedInAt(),
                    vehicle == null ? null : vehicle.getCustomerName(),
                    vehicle == null ? null : vehicle.getCustomerPhone(), vehicleModel);
        }).toList();
    }

    public Page<Appointment> getByCustomerId(UUID customerId, Pageable pageable) {
        if (customerId == null) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "CUSTOMER_ID_REQUIRED",
                    "Tài khoản khách hàng chưa được liên kết với chủ xe.");
        }
        return appointmentRepository.findByCustomerId(customerId, pageable);
    }

    @Transactional
    public Appointment cancel(UUID id, UUID customerId) {
        Appointment appointment = findForUpdate(id);
        if (customerId == null || !customerId.equals(appointment.getCustomerId())) {
            throw appointmentNotFound();
        }
        rejectArrived(appointment);
        if (!"BOOKED".equals(appointment.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "APPOINTMENT_INVALID_STATE",
                    "Chỉ lịch hẹn đang BOOKED mới được hủy.");
        }
        appointment.setStatus("CANCELLED");
        return appointmentRepository.save(appointment);
    }

    @Transactional
    public Appointment updateStatus(UUID id, String status) {
        Appointment appointment = findForUpdate(id);
        rejectArrived(appointment);
        if (status == null || status.isBlank()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "APPOINTMENT_INVALID_STATE",
                    "Trạng thái lịch hẹn là bắt buộc.");
        }
        String normalizedStatus = status.toUpperCase(Locale.ROOT);
        if (!List.of("CANCELLED", "RESCHEDULED").contains(normalizedStatus)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "APPOINTMENT_INVALID_STATE",
                    "Trạng thái lịch hẹn chỉ được là CANCELLED hoặc RESCHEDULED.");
        }
        if ("CANCELLED".equals(appointment.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "APPOINTMENT_CANCELLED",
                    "Lịch hẹn đã hủy không thể thay đổi.");
        }
        appointment.setStatus(normalizedStatus);
        return appointmentRepository.save(appointment);
    }

    @Transactional
    public Appointment reschedule(UUID id, LocalDateTime appointmentDate) {
        Appointment appointment = findForUpdate(id);
        if (!List.of("BOOKED", "RESCHEDULED").contains(appointment.getStatus())) {
            rejectArrived(appointment);
            throw new BusinessException(HttpStatus.CONFLICT, "APPOINTMENT_INVALID_STATE",
                    "Chỉ lịch BOOKED hoặc RESCHEDULED mới được đổi lịch.");
        }
        if (appointmentDate == null || !appointmentDate.isAfter(LocalDateTime.now(VIETNAM_ZONE))) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "APPOINTMENT_PAST_DATE",
                    "Thời gian hẹn phải nằm trong tương lai.");
        }
        validateSlot(appointmentDate);
        ensureSlotAvailable(appointmentDate, id);
        appointment.setAppointmentDate(appointmentDate);
        appointment.setStatus("RESCHEDULED");
        return appointmentRepository.save(appointment);
    }

    private Appointment findForUpdate(UUID id) {
        return appointmentRepository.findByIdForUpdate(id).orElseThrow(this::appointmentNotFound);
    }

    private BusinessException appointmentNotFound() {
        return new BusinessException(HttpStatus.NOT_FOUND, "APPOINTMENT_NOT_FOUND",
                "Không tìm thấy lịch hẹn.");
    }

    private void rejectArrived(Appointment appointment) {
        if ("ARRIVED".equals(appointment.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "APPOINTMENT_INVALID_STATE",
                    "Xe đã đến xưởng nên lịch hẹn không thể hủy hoặc đổi lịch.");
        }
    }

    private void validateSlot(LocalDateTime appointmentDate) {
        int minute = appointmentDate.getMinute();
        if ((minute != 0 && minute != 30) || appointmentDate.getSecond() != 0
                || appointmentDate.getNano() != 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_SLOT",
                    "Khung giờ chỉ nhận phút 00 hoặc 30.");
        }
    }

    private void ensureSlotAvailable(LocalDateTime appointmentDate, UUID excludedAppointmentId) {
        if (serviceBayRepository == null) {
            return;
        }
        List<ServiceBay> activeBays = serviceBayRepository.lockActiveBays();
        long capacity = activeBays.size();
        if (capacity == 0) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "WORKSHOP_NOT_READY",
                    "Xưởng hiện chưa có khoang dịch vụ hoạt động. Vui lòng liên hệ quản trị viên.");
        }
        LocalDateTime slotStart = appointmentDate.withSecond(0).withNano(0);
        LocalDateTime slotEnd = slotStart.plusMinutes(30);
        long activeAppointments = excludedAppointmentId == null
                ? appointmentRepository.countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndStatusIn(
                        slotStart, slotEnd, SLOT_STATUSES)
                : appointmentRepository
                        .countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndIdNotAndStatusIn(
                                slotStart, slotEnd, excludedAppointmentId, SLOT_STATUSES);
        if (activeAppointments >= capacity) {
            throw new BusinessException(HttpStatus.CONFLICT, "SLOT_FULL",
                    "Khung giờ bạn chọn đã đầy. Vui lòng chọn khung giờ khác.");
        }
    }

    private void validateVin(String vin) {
        if (vin == null || vin.isBlank()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "VIN_REQUIRED", "Vui lòng cung cấp số VIN.");
        }
        if (vin == null || !vin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_VIN_FORMAT",
                    "VIN phải gồm đúng 17 ký tự hợp lệ.");
        }
        if (!customerVehicleRepository.existsById(vin)) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe trong dữ liệu xưởng.");
        }
    }

    private void validateVinOwnership(String vin, UUID customerId) {
        if (vin == null || !vin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_VIN_FORMAT",
                    "VIN phải gồm đúng 17 ký tự hợp lệ.");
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