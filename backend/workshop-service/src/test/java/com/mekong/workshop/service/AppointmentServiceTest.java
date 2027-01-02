package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.AppointmentActionRequest;
import com.mekong.workshop.dto.AppointmentAvailabilityRequest;
import com.mekong.workshop.dto.AppointmentDayAvailabilityRequest;
import com.mekong.workshop.dto.AppointmentCreateRequest;
import com.mekong.workshop.dto.AppointmentItemRequest;
import com.mekong.workshop.dto.AppointmentRescheduleRequest;
import com.mekong.workshop.dto.AppointmentReminderRequest;
import com.mekong.workshop.dto.AppointmentRequestMode;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.AppointmentHistory;
import com.mekong.workshop.entity.AppointmentReminder;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.MaintenancePackageOperation;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.entity.WorkshopBusinessHours;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentHistoryRepository;
import com.mekong.workshop.repository.AppointmentItemRepository;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.AppointmentReminderRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.MaintenancePackageOperationRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.WorkshopBusinessHoursRepository;
import com.mekong.workshop.repository.WorkshopHolidayRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AppointmentServiceTest {
    private static final UUID CUSTOMER_ID =
            UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final String VIN = "RL4BZ3CDX00000001";

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private CustomerVehicleRepository customerVehicleRepository;
    @Mock private ServiceBayRepository serviceBayRepository;
    @Mock private AppointmentItemRepository appointmentItemRepository;
    @Mock private AppointmentHistoryRepository appointmentHistoryRepository;
    @Mock private AppointmentReminderRepository appointmentReminderRepository;
    @Mock private MaintenancePackageRepository maintenancePackageRepository;
    @Mock private MaintenancePackageOperationRepository maintenancePackageOperationRepository;
    @Mock private ServiceOperationRepository serviceOperationRepository;
    @Mock private WorkshopBusinessHoursRepository businessHoursRepository;
    @Mock private WorkshopHolidayRepository holidayRepository;
    @Mock private WorkshopPersonnelRepository workshopPersonnelRepository;
    @Spy private ObjectMapper objectMapper = new ObjectMapper();

    @InjectMocks
    private AppointmentService appointmentService;

    @BeforeEach
    void setUp() {
        lenient().when(appointmentRepository.save(any(Appointment.class))).thenAnswer(invocation -> {
            Appointment appointment = invocation.getArgument(0);
            if (appointment.getId() == null) {
                appointment.setId(UUID.randomUUID());
            }
            return appointment;
        });
        lenient().when(customerVehicleRepository.findById(VIN))
                .thenReturn(Optional.of(vehicle()));
        lenient().when(serviceBayRepository.lockActiveBays())
                .thenReturn(List.of(new ServiceBay()));
        ServiceBay availabilityBay = activeBay();
        lenient().when(serviceBayRepository.findAll()).thenReturn(List.of(availabilityBay));
        lenient().when(appointmentRepository.existsOverlappingAppointmentForVin(
                eq(VIN), any(LocalDateTime.class), any(LocalDateTime.class), anyList(), eq(null)))
                .thenReturn(false);
        lenient().when(appointmentRepository.countOverlappingAppointments(
                any(LocalDateTime.class), any(LocalDateTime.class), anyList(), eq(null)))
                .thenReturn(0L);
        lenient().when(holidayRepository.existsById(any(LocalDate.class))).thenReturn(false);
        for (short weekday = 1; weekday <= 7; weekday++) {
            WorkshopBusinessHours hours = new WorkshopBusinessHours();
            hours.setWeekday(weekday);
            hours.setOpen(weekday != 7);
            hours.setOpenAt(weekday == 7 ? null : LocalTime.of(8, 0));
            hours.setCloseAt(weekday == 7 ? null : LocalTime.of(17, 30));
            lenient().when(businessHoursRepository.findById(weekday)).thenReturn(Optional.of(hours));
        }
    }

    @Test
    void customerBookingStartsPendingAndSnapshotsCatalogDuration() {
        ServiceOperation operation = operation("BRAKE_INSPECTION", "COROLLA-ALTIS", "0.50");
        when(serviceOperationRepository.findByOperationCodeAndActiveTrue("BRAKE_INSPECTION"))
                .thenReturn(Optional.of(operation));
        AppointmentCreateRequest request = request(List.of(new AppointmentItemRequest("OPERATION",
                "BRAKE_INSPECTION")), futureSlot());

        var result = appointmentService.createAppointment(request, customerAuthentication());

        assertEquals("PENDING_CONFIRMATION", result.status());
        assertEquals(30, result.estimatedDurationMinutes());
        assertEquals("BRAKE_INSPECTION", result.items().get(0).code());
        verify(appointmentItemRepository).save(any());
        verify(appointmentHistoryRepository).save(any(AppointmentHistory.class));
    }

    @Test
    void customerCanBookRecallServiceType() {
        AppointmentCreateRequest request = new AppointmentCreateRequest(
                VIN, CUSTOMER_ID, futureSlot(), 15000, "RECALL", "Recall inspection", null, List.of());

        var result = appointmentService.createAppointment(request, customerAuthentication());

        assertEquals("RECALL", result.serviceType());
        assertEquals("PENDING_CONFIRMATION", result.status());
    }

    @Test
    void inspectionRequestRequiresModeAndAddsCatalogInspectionFee() {
        BusinessException missingMode = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(new AppointmentCreateRequest(
                        VIN, CUSTOMER_ID, futureSlot(), 15000, "GENERAL_REPAIR", "inspection", null,
                        List.of()), customerAuthentication()));
        assertEquals("REQUEST_MODE_REQUIRED", missingMode.getCode());

        ServiceOperation fee = operation("INSPECTION_FEE", null, "1.00");
        when(serviceOperationRepository.findByOperationCodeAndActiveTrue("INSPECTION_FEE"))
                .thenReturn(Optional.of(fee));
        AppointmentCreateRequest inspection = new AppointmentCreateRequest(
                VIN, CUSTOMER_ID, futureSlot(), 15000, "GENERAL_REPAIR", "inspection", null,
                List.of(), AppointmentRequestMode.INSPECTION);

        var result = appointmentService.createAppointment(inspection, customerAuthentication());

        assertEquals("INSPECTION", result.requestMode());
        assertEquals("INSPECTION_FEE", result.items().get(0).code());
        assertEquals(60, result.estimatedDurationMinutes());
    }

    @Test
    void customerAppointmentPageUsesBatchVehicleAndItemLookups() {
        org.springframework.test.util.ReflectionTestUtils.setField(
                appointmentService, "noShowGraceMinutes", 23);
        org.springframework.test.util.ReflectionTestUtils.setField(
                appointmentService, "arrivalToleranceMinutes", 7);
        UUID appointmentId = UUID.randomUUID();
        Pageable pageable = PageRequest.of(0, 10);
        Appointment appointment = appointment(appointmentId, "CONFIRMED");
        when(appointmentRepository.findByCustomerId(CUSTOMER_ID, pageable))
                .thenReturn(new PageImpl<>(List.of(appointment), pageable, 1));
        when(customerVehicleRepository.findByVinIn(List.of(VIN))).thenReturn(List.of(vehicle()));
        when(appointmentItemRepository.findByAppointmentIdInOrderByAppointmentIdAscIdAsc(
                List.of(appointmentId))).thenReturn(List.of());

        var result = appointmentService.getByCustomerId(CUSTOMER_ID, pageable);

        assertEquals(1, result.getTotalElements());
        assertEquals(appointmentId, result.getContent().get(0).id());
        assertEquals(23, result.getContent().get(0).noShowGraceMinutes());
        assertEquals(7, result.getContent().get(0).arrivalToleranceMinutes());
        verify(customerVehicleRepository).findByVinIn(List.of(VIN));
        verify(appointmentItemRepository)
                .findByAppointmentIdInOrderByAppointmentIdAscIdAsc(List.of(appointmentId));
        verify(customerVehicleRepository, never()).findById(VIN);
        verify(appointmentItemRepository, never()).findByAppointmentIdOrderById(appointmentId);
    }

    @Test
    void advisorBookingStartsConfirmedAndUsesAuthenticatedPersonnelIdentity() {
        UUID advisorId = UUID.randomUUID();
        WorkshopPersonnel advisor = new WorkshopPersonnel(advisorId, "Advisor", "SERVICE_ADVISOR", "advisor.login");
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "advisor.login", "SERVICE_ADVISOR")).thenReturn(Optional.of(advisor));
        AppointmentCreateRequest request = request(List.of(), futureSlot());

        var result = appointmentService.createAppointment(request, advisorAuthentication());

        assertEquals("CONFIRMED", result.status());
        assertEquals(advisorId, result.serviceAdvisorId());
        assertEquals(30, result.estimatedDurationMinutes());
    }

    @Test
    void rejectsVehicleModelOutsideCanonicalCatalog() {
        CustomerVehicle vehicle = vehicle();
        vehicle.setModelCode("LANDCRUISER");
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(request(List.of(), futureSlot()),
                        customerAuthentication()));

        assertEquals("UNSUPPORTED_VEHICLE_MODEL", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void rejectsBookingOutsideWorkingHoursAndInsideLeadTime() {
        BusinessException outsideHours = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(
                        request(List.of(), futureSlot().withHour(17).withMinute(30)),
                        customerAuthentication()));
        assertEquals("OUTSIDE_BUSINESS_HOURS", outsideHours.getCode());

        BusinessException leadTime = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(
                        request(List.of(), LocalDateTime.now(VIETNAM_ZONE).plusMinutes(15)
                                .withSecond(0).withNano(0).withMinute(0)),
                        customerAuthentication()));
        assertEquals("MINIMUM_LEAD_TIME", leadTime.getCode());
    }

    @Test
    void rejectsHolidayAndNonHalfHourAppointmentTimes() {
        when(holidayRepository.existsById(futureSlot().toLocalDate())).thenReturn(true);
        var holiday = appointmentService.checkAvailability(
                new AppointmentAvailabilityRequest(VIN, null, futureSlot(), List.of()),
                customerAuthentication());
        assertEquals("UNAVAILABLE", holiday.status());
        assertEquals("WORKSHOP_HOLIDAY", holiday.reason());

        BusinessException invalidSlot = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(
                        request(List.of(), futureSlot().withMinute(15)), customerAuthentication()));
        assertEquals("INVALID_SLOT", invalidSlot.getCode());
    }

    @Test
    void maintenancePackageDurationUsesOnlyOperationsApplicableToVehicleModel() {
        UUID packageId = UUID.randomUUID();
        UUID altisOperationId = UUID.randomUUID();
        UUID crossOperationId = UUID.randomUUID();
        MaintenancePackage maintenancePackage = new MaintenancePackage();
        maintenancePackage.setId(packageId);
        maintenancePackage.setCode("MAINT-10000");
        maintenancePackage.setName("Bảo dưỡng 10.000 km");
        when(maintenancePackageRepository.findByCodeIgnoreCaseAndActiveTrue("MAINT-10000"))
                .thenReturn(Optional.of(maintenancePackage));
        MaintenancePackageOperation altisLink = packageLink(packageId, altisOperationId, 10);
        MaintenancePackageOperation crossLink = packageLink(packageId, crossOperationId, 20);
        when(maintenancePackageOperationRepository
                .findByMaintenancePackageIdOrderBySortOrderAscOperationIdAsc(packageId))
                .thenReturn(List.of(altisLink, crossLink));
        ServiceOperation altisOperation = operation("ALTIS_AC_CHECK", "COROLLA-ALTIS", "0.50");
        altisOperation.setId(altisOperationId);
        ServiceOperation crossOperation = operation("CROSS_UNDERBODY", "COROLLA-CROSS", "3.00");
        crossOperation.setId(crossOperationId);
        when(serviceOperationRepository.findAllById(List.of(altisOperationId, crossOperationId)))
                .thenReturn(List.of(altisOperation, crossOperation));
        AppointmentCreateRequest request = new AppointmentCreateRequest(
                VIN, CUSTOMER_ID, futureSlot(), 10000, "PERIODIC_MAINTENANCE", null, null,
                List.of(new AppointmentItemRequest("MAINTENANCE_PACKAGE", "MAINT-10000")));

        var result = appointmentService.createAppointment(request, customerAuthentication());

        assertEquals(30, result.estimatedDurationMinutes());
        assertEquals(30, result.items().get(0).estimatedDurationMinutes());
    }

    @Test
    void rejectsDuplicateVehicleBookingAndSlotAtCapacity() {
        when(appointmentRepository.existsOverlappingAppointmentForVin(
                eq(VIN), any(LocalDateTime.class), any(LocalDateTime.class), anyList(), eq(null)))
                .thenReturn(true);
        BusinessException vehicleConflict = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(request(List.of(), futureSlot()),
                        customerAuthentication()));
        assertEquals(HttpStatus.CONFLICT, vehicleConflict.getStatus());
        assertEquals("VEHICLE_ALREADY_BOOKED", vehicleConflict.getCode());

        when(appointmentRepository.existsOverlappingAppointmentForVin(
                eq(VIN), any(LocalDateTime.class), any(LocalDateTime.class), anyList(), eq(null)))
                .thenReturn(false);
        when(appointmentRepository.countOverlappingAppointments(
                any(LocalDateTime.class), any(LocalDateTime.class), anyList(), eq(null)))
                .thenReturn(1L);
        BusinessException full = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(request(List.of(), futureSlot()),
                        customerAuthentication()));
        assertEquals(HttpStatus.CONFLICT, full.getStatus());
        assertEquals("SLOT_FULL", full.getCode());
    }

    @Test
    void availabilityReportsFullWithoutAttemptingAWrite() {
        when(appointmentRepository.countOverlappingAppointments(
                any(LocalDateTime.class), any(LocalDateTime.class), anyList(), eq(null)))
                .thenReturn(1L);
        var result = appointmentService.checkAvailability(
                new AppointmentAvailabilityRequest(VIN, null, futureSlot(), List.of()),
                customerAuthentication());

        assertEquals("FULL", result.status());
        assertEquals("SLOT_FULL", result.reason());
        assertEquals(1, result.capacity());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void dayAvailabilityReturnsEveryHalfHourSlotForTheBusinessDay() {
        LocalDate date = futureSlot().toLocalDate();

        var result = appointmentService.checkDayAvailability(
                new AppointmentDayAvailabilityRequest(VIN, CUSTOMER_ID, date, List.of()),
                customerAuthentication());

        assertEquals(date, result.date());
        assertEquals(30, result.slotIntervalMinutes());
        assertEquals(19, result.slots().size());
        assertEquals(date.atTime(8, 0), result.slots().get(0).appointmentDate());
        assertEquals(date.atTime(17, 0), result.slots().get(18).appointmentDate());
        assertTrue(result.slots().stream().allMatch(slot -> "AVAILABLE".equals(slot.status())));
    }

    @Test
    void rescheduleKeepsStateAndAuditsOldAndNewTime() {
        UUID id = UUID.randomUUID();
        LocalDateTime oldDate = futureSlot();
        LocalDateTime candidateDate = oldDate.plusDays(1);
        LocalDateTime newDate = candidateDate.getDayOfWeek() == DayOfWeek.SUNDAY
                ? candidateDate.plusDays(1) : candidateDate;
        Appointment appointment = new Appointment();
        appointment.setId(id);
        appointment.setVin(VIN);
        appointment.setCustomerId(CUSTOMER_ID);
        appointment.setStatus("CONFIRMED");
        appointment.setAppointmentDate(oldDate);
        appointment.setEstimatedDurationMinutes(30);
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        var result = appointmentService.reschedule(id,
                new AppointmentRescheduleRequest(newDate, "Khách đề nghị đổi giờ"), customerAuthentication());

        assertEquals("CONFIRMED", result.status());
        assertEquals(newDate, result.appointmentDate());
        verify(appointmentHistoryRepository).save(org.mockito.ArgumentMatchers.argThat(history ->
                "RESCHEDULED".equals(history.getEventType())
                        && oldDate.equals(history.getPreviousScheduledTime())
                        && newDate.equals(history.getNewScheduledTime())
                        && "Khách đề nghị đổi giờ".equals(history.getReason())));
    }

    @Test
    void customerCannotRescheduleAnotherOwnersAppointment() {
        UUID id = UUID.randomUUID();
        Appointment appointment = appointment(id, "CONFIRMED");
        appointment.setCustomerId(UUID.randomUUID());
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.reschedule(id,
                        new AppointmentRescheduleRequest(futureSlot().plusDays(1), "Change"),
                        customerAuthentication()));

        assertEquals("APPOINTMENT_NOT_FOUND", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void cancelRequiresReasonAndPersistsCancelledState() {
        UUID id = UUID.randomUUID();
        Appointment appointment = appointment(id, "PENDING_CONFIRMATION");
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        var result = appointmentService.cancel(id, new AppointmentActionRequest("Khách đổi kế hoạch"),
                customerAuthentication());

        assertEquals("CANCELLED", result.status());
        verify(appointmentHistoryRepository).save(any(AppointmentHistory.class));
    }

    @Test
    void noShowCannotBeMarkedBeforeGracePeriod() {
        UUID id = UUID.randomUUID();
        Appointment appointment = appointment(id, "CONFIRMED");
        appointment.setAppointmentDate(LocalDateTime.now(VIETNAM_ZONE).minusMinutes(10));
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.markNoShow(id, new AppointmentActionRequest("Không đến"),
                        advisorAuthentication()));

        assertEquals("NO_SHOW_TOO_EARLY", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void pendingAppointmentCanBeMarkedNoShowAfterTheGracePeriod() {
        UUID id = UUID.randomUUID();
        Appointment appointment = appointment(id, "PENDING_CONFIRMATION");
        appointment.setAppointmentDate(LocalDateTime.now(VIETNAM_ZONE).minusMinutes(20));
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        var result = appointmentService.markNoShow(id,
                new AppointmentActionRequest("Không đến"), advisorAuthentication());

        assertEquals("NO_SHOW", result.status());
        verify(appointmentHistoryRepository).save(org.mockito.ArgumentMatchers.argThat(history ->
                "PENDING_CONFIRMATION".equals(history.getPreviousStatus())
                        && "NO_SHOW".equals(history.getNewStatus())));
    }

    @Test
    void noShowUsesConfiguredGracePeriod() {
        org.springframework.test.util.ReflectionTestUtils.setField(
                appointmentService, "noShowGraceMinutes", 30);
        UUID id = UUID.randomUUID();
        Appointment appointment = appointment(id, "CONFIRMED");
        appointment.setAppointmentDate(LocalDateTime.now(VIETNAM_ZONE).minusMinutes(20));
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.markNoShow(id, new AppointmentActionRequest("Không đến"),
                        advisorAuthentication()));

        assertEquals("NO_SHOW_TOO_EARLY", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void confirmsAndArrivesOnlyThroughValidTransitions() {
        UUID id = UUID.randomUUID();
        UUID advisorId = UUID.randomUUID();
        Appointment appointment = appointment(id, "PENDING_CONFIRMATION");
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "advisor.login", "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(new WorkshopPersonnel(
                        advisorId, "Advisor", "SERVICE_ADVISOR", "advisor.login")));
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        var confirmed = appointmentService.confirm(id, advisorAuthentication());
        assertEquals("CONFIRMED", confirmed.status());

        var arrived = appointmentService.markArrived(id, advisorAuthentication());
        assertEquals("ARRIVED", arrived.status());
        org.junit.jupiter.api.Assertions.assertNotNull(arrived.checkedInAt());

        BusinessException cannotConfirmTwice = assertThrows(BusinessException.class,
                () -> appointmentService.confirm(id, advisorAuthentication()));
        assertEquals("APPOINTMENT_INVALID_STATE", cannotConfirmTwice.getCode());
    }

    @Test
    void arrivalRecordsEarlyMinutesAndHistoryWithinTheConfiguredWindow() {
        UUID id = UUID.randomUUID();
        Appointment appointment = appointment(id, "CONFIRMED");
        appointment.setAppointmentDate(LocalDateTime.now(VIETNAM_ZONE).plusMinutes(40));
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        var arrived = appointmentService.markArrived(id, advisorAuthentication());

        assertEquals(arrived.checkedInAt(), arrived.arrivedAt());
        assertTrue(arrived.earlyMinutes() > 15);
        assertEquals(0, arrived.lateMinutes());
        assertEquals("EARLY", arrived.punctualityStatus());
        verify(appointmentHistoryRepository).save(org.mockito.ArgumentMatchers.argThat(history ->
                history.getEarlyMinutes() > 15
                        && history.getLateMinutes() == 0
                        && "EARLY".equals(history.getPunctualityStatus())));
    }

    @Test
    void arrivalRecordsLateMinutesAndHonorsConfiguredTolerance() {
        org.springframework.test.util.ReflectionTestUtils.setField(
                appointmentService, "arrivalToleranceMinutes", 5);
        UUID id = UUID.randomUUID();
        Appointment appointment = appointment(id, "CONFIRMED");
        appointment.setAppointmentDate(LocalDateTime.now(VIETNAM_ZONE).minusMinutes(20));
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        var arrived = appointmentService.markArrived(id, advisorAuthentication());

        assertEquals(0, arrived.earlyMinutes());
        assertTrue(arrived.lateMinutes() > 5);
        assertEquals("LATE", arrived.punctualityStatus());
    }

    @Test
    void reminderPersistsHistoryAndReturnsReminderMetadata() {
        UUID id = UUID.randomUUID();
        Appointment appointment = appointment(id, "CONFIRMED");
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));
        var summary = org.mockito.Mockito.mock(
                com.mekong.workshop.repository.AppointmentReminderSummary.class);
        when(summary.getLastRemindedAt()).thenReturn(LocalDateTime.now(VIETNAM_ZONE));
        when(summary.getLastRemindedBy()).thenReturn("advisor.login");
        when(summary.getLastReminderResult()).thenReturn("CONFIRMED");
        when(summary.getReminderCount()).thenReturn(1L);
        when(appointmentReminderRepository.findSummariesByAppointmentIds(List.of(id)))
                .thenReturn(List.of(summary));

        var response = appointmentService.remind(id, new AppointmentReminderRequest(
                AppointmentReminderRequest.Channel.PHONE,
                AppointmentReminderRequest.Result.CONFIRMED,
                "Đã xác nhận"), advisorAuthentication());

        assertEquals(1, response.reminderCount());
        assertEquals("advisor.login", response.lastRemindedBy());
        assertFalse(response.reminderDue());
        verify(appointmentReminderRepository).save(org.mockito.ArgumentMatchers.argThat(reminder ->
                reminder.getAppointmentId().equals(id)
                        && "PHONE".equals(reminder.getChannel())
                        && "CONFIRMED".equals(reminder.getResult())));
        verify(appointmentHistoryRepository).save(org.mockito.ArgumentMatchers.argThat(history ->
                "REMINDED".equals(history.getEventType())));
    }

    @Test
    void reminderIsBlockedWithinConfiguredGraceWindowWithPreviousActorDetails() {
        org.springframework.test.util.ReflectionTestUtils.setField(
                appointmentService, "reminderGraceMinutes", 90);
        UUID id = UUID.randomUUID();
        Appointment appointment = appointment(id, "PENDING_CONFIRMATION");
        AppointmentReminder previous = new AppointmentReminder();
        previous.setAppointmentId(id);
        previous.setRemindedAt(LocalDateTime.now(VIETNAM_ZONE).minusMinutes(5));
        previous.setRemindedBy("advisor.before");
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));
        when(appointmentReminderRepository.findFirstByAppointmentIdOrderByRemindedAtDescIdDesc(id))
                .thenReturn(Optional.of(previous));
        when(appointmentHistoryRepository
                .findFirstByAppointmentIdAndEventTypeOrderByChangedAtDescIdDesc(id, "RESCHEDULED"))
                .thenReturn(Optional.empty());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.remind(id, new AppointmentReminderRequest(
                        AppointmentReminderRequest.Channel.SMS,
                        AppointmentReminderRequest.Result.NO_ANSWER, null), advisorAuthentication()));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("REMINDER_RECENT", exception.getCode());
        assertEquals("advisor.before", exception.getDetails().get("lastRemindedBy"));
    }

    @Test
    void operationItemAcceptsAliasModelCodesAfterNormalization() {
        CustomerVehicle hilux = vehicle();
        hilux.setModelCode("Hilux Revo");
        ServiceOperation op = operation("OP-HILUX-DRIVE", "HILUX_REVO", "1.00");
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.of(hilux));
        when(serviceOperationRepository.findByOperationCodeAndActiveTrue("OP-HILUX-DRIVE"))
                .thenReturn(Optional.of(op));

        var availability = appointmentService.checkAvailability(
                new com.mekong.workshop.dto.AppointmentAvailabilityRequest(
                        VIN, CUSTOMER_ID, futureSlot(), List.of(new AppointmentItemRequest("OPERATION", "OP-HILUX-DRIVE"))),
                customerAuthentication());

        assertEquals("AVAILABLE", availability.status());
    }

    private AppointmentCreateRequest request(List<AppointmentItemRequest> items, LocalDateTime date) {
        return new AppointmentCreateRequest(VIN, CUSTOMER_ID, date, 15000,
                "GENERAL_REPAIR", "Brake check", null, items, AppointmentRequestMode.REPAIR_ON_REQUEST);
    }

    private Appointment appointment(UUID id, String status) {
        Appointment appointment = new Appointment();
        appointment.setId(id);
        appointment.setVin(VIN);
        appointment.setCustomerId(CUSTOMER_ID);
        appointment.setStatus(status);
        appointment.setAppointmentDate(futureSlot());
        appointment.setEstimatedDurationMinutes(30);
        return appointment;
    }

    private CustomerVehicle vehicle() {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setCustomerId(CUSTOMER_ID);
        vehicle.setBrand("Toyota");
        vehicle.setModel("Corolla Altis");
        vehicle.setModelCode("COROLLA-ALTIS");
        vehicle.setLicensePlate("51A-TEST01");
        return vehicle;
    }

    private ServiceBay activeBay() {
        ServiceBay bay = org.mockito.Mockito.mock(ServiceBay.class);
        lenient().when(bay.isActive()).thenReturn(true);
        return bay;
    }

    private ServiceOperation operation(String code, String model, String hours) {
        ServiceOperation operation = new ServiceOperation();
        operation.setOperationCode(code);
        operation.setName("Test operation");
        operation.setModel(model);
        operation.setActive(true);
        operation.setStandardLaborHours(new BigDecimal(hours));
        operation.setDefaultHourlyRate(BigDecimal.valueOf(350000));
        return operation;
    }

    private MaintenancePackageOperation packageLink(UUID packageId, UUID operationId, int sortOrder) {
        MaintenancePackageOperation link = new MaintenancePackageOperation();
        link.setMaintenancePackageId(packageId);
        link.setOperationId(operationId);
        link.setSortOrder(sortOrder);
        return link;
    }

    private UsernamePasswordAuthenticationToken customerAuthentication() {
        return UsernamePasswordAuthenticationToken.authenticated("customer", "password", List.of(
                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                new SimpleGrantedAuthority("CUSTOMER_ID_" + CUSTOMER_ID)));
    }

    private UsernamePasswordAuthenticationToken advisorAuthentication() {
        return UsernamePasswordAuthenticationToken.authenticated("advisor.login", "password",
                List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));
    }

    private LocalDateTime futureSlot() {
        LocalDate date = LocalDate.now(VIETNAM_ZONE).plusDays(1);
        while (date.getDayOfWeek() == DayOfWeek.SUNDAY) {
            date = date.plusDays(1);
        }
        return date.atTime(10, 0);
    }

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
}
