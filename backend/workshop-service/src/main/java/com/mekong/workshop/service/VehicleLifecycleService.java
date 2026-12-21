package com.mekong.workshop.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.VehicleLifecycleDTO;
import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.PreDeliveryAccessoryRequest;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.VehicleOwnershipHistory;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyReturnedPart;
import com.mekong.workshop.entity.WorkshopDeliverySyncRecord;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.VehicleOwnershipHistoryRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncRecordRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.util.WorkshopAnalyticsDateRange;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class VehicleLifecycleService {

    public static final String SORT_ORDER_DESC = "DESC";
    private static final ZoneId VIETNAM_ZONE = WorkshopAnalyticsDateRange.VIETNAM_ZONE;
    private static final List<String> APPROVED_QUOTATION_STATUSES = List.of("APPROVED", "PARTIALLY_APPROVED");
    private static final Set<String> HANDOVER_STATUSES = Set.of("COMPLETED", "INSPECTION_COMPLETED");

    private final CustomerVehicleRepository customerVehicleRepository;
    private final WarrantyPolicySummaryService warrantyPolicySummaryService;
    private final WorkshopDeliverySyncRecordRepository deliverySyncRecordRepository;
    private final PreDeliveryAccessoryRequestRepository preDeliveryRepository;
    private final VehicleOwnershipHistoryRepository ownershipHistoryRepository;
    private final AppointmentRepository appointmentRepository;
    private final JobCardRepository jobCardRepository;
    private final ServiceQuotationRepository serviceQuotationRepository;
    private final RecallCampaignVinRepository recallCampaignVinRepository;
    private final RecallCampaignRepository recallCampaignRepository;
    private final WarrantyClaimRepository warrantyClaimRepository;
    private final WarrantyReturnedPartRepository warrantyReturnedPartRepository;
    private final QcInspectionRepository qcInspectionRepository;
    private final JobCardStatusHistoryRepository jobCardStatusHistoryRepository;
    private final JobTaskRepository jobTaskRepository;
    private final ReceptionRepository receptionRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final WorkshopPersonnelRepository workshopPersonnelRepository;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    @Autowired
    public VehicleLifecycleService(
            CustomerVehicleRepository customerVehicleRepository,
            WarrantyPolicySummaryService warrantyPolicySummaryService,
            WorkshopDeliverySyncRecordRepository deliverySyncRecordRepository,
            PreDeliveryAccessoryRequestRepository preDeliveryRepository,
            VehicleOwnershipHistoryRepository ownershipHistoryRepository,
            AppointmentRepository appointmentRepository,
            JobCardRepository jobCardRepository,
            ServiceQuotationRepository serviceQuotationRepository,
            RecallCampaignVinRepository recallCampaignVinRepository,
            RecallCampaignRepository recallCampaignRepository,
            WarrantyClaimRepository warrantyClaimRepository,
            WarrantyReturnedPartRepository warrantyReturnedPartRepository,
            QcInspectionRepository qcInspectionRepository,
            JobCardStatusHistoryRepository jobCardStatusHistoryRepository,
            JobTaskRepository jobTaskRepository,
            ReceptionRepository receptionRepository,
            ServiceBayRepository serviceBayRepository,
            WorkshopPersonnelRepository workshopPersonnelRepository,
            ObjectMapper objectMapper) {
        this(customerVehicleRepository, warrantyPolicySummaryService, deliverySyncRecordRepository,
                preDeliveryRepository, ownershipHistoryRepository, appointmentRepository, jobCardRepository,
                serviceQuotationRepository, recallCampaignVinRepository, recallCampaignRepository,
                warrantyClaimRepository, warrantyReturnedPartRepository, qcInspectionRepository,
                jobCardStatusHistoryRepository, jobTaskRepository, receptionRepository, serviceBayRepository,
                workshopPersonnelRepository, objectMapper, Clock.system(VIETNAM_ZONE));
    }

    VehicleLifecycleService(
            CustomerVehicleRepository customerVehicleRepository,
            WarrantyPolicySummaryService warrantyPolicySummaryService,
            WorkshopDeliverySyncRecordRepository deliverySyncRecordRepository,
            PreDeliveryAccessoryRequestRepository preDeliveryRepository,
            VehicleOwnershipHistoryRepository ownershipHistoryRepository,
            AppointmentRepository appointmentRepository,
            JobCardRepository jobCardRepository,
            ServiceQuotationRepository serviceQuotationRepository,
            RecallCampaignVinRepository recallCampaignVinRepository,
            RecallCampaignRepository recallCampaignRepository,
            WarrantyClaimRepository warrantyClaimRepository,
            WarrantyReturnedPartRepository warrantyReturnedPartRepository,
            QcInspectionRepository qcInspectionRepository,
            JobCardStatusHistoryRepository jobCardStatusHistoryRepository,
            JobTaskRepository jobTaskRepository,
            ReceptionRepository receptionRepository,
            ServiceBayRepository serviceBayRepository,
            WorkshopPersonnelRepository workshopPersonnelRepository,
            ObjectMapper objectMapper,
            Clock clock) {
        this.customerVehicleRepository = customerVehicleRepository;
        this.warrantyPolicySummaryService = warrantyPolicySummaryService;
        this.deliverySyncRecordRepository = deliverySyncRecordRepository;
        this.preDeliveryRepository = preDeliveryRepository;
        this.ownershipHistoryRepository = ownershipHistoryRepository;
        this.appointmentRepository = appointmentRepository;
        this.jobCardRepository = jobCardRepository;
        this.serviceQuotationRepository = serviceQuotationRepository;
        this.recallCampaignVinRepository = recallCampaignVinRepository;
        this.recallCampaignRepository = recallCampaignRepository;
        this.warrantyClaimRepository = warrantyClaimRepository;
        this.warrantyReturnedPartRepository = warrantyReturnedPartRepository;
        this.qcInspectionRepository = qcInspectionRepository;
        this.jobCardStatusHistoryRepository = jobCardStatusHistoryRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.receptionRepository = receptionRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.workshopPersonnelRepository = workshopPersonnelRepository;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public VehicleLifecycleDTO getLifecycle(String vin, UUID scopedCustomerId) {
        return getLifecycle(vin, scopedCustomerId, null, null);
    }

    public VehicleLifecycleDTO getLifecycle(
            String vin, UUID scopedCustomerId, String fromDateRaw, String toDateRaw) {
        WorkshopAnalyticsDateRange.OptionalRange filterRange =
                WorkshopAnalyticsDateRange.resolveOptional(fromDateRaw, toDateRaw);
        OffsetDateTime generatedAt = OffsetDateTime.now(clock)
                .atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();

        String normalizedVin = normalizeVin(vin);
        CustomerVehicle vehicle = customerVehicleRepository.findById(normalizedVin)
                .orElseThrow(() -> new BusinessException(
                        HttpStatus.NOT_FOUND,
                        "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe với số khung " + normalizedVin + "."));

        if (scopedCustomerId != null && !scopedCustomerId.equals(vehicle.getCustomerId())) {
            throw new BusinessException(
                    HttpStatus.FORBIDDEN,
                    "VEHICLE_ACCESS_FORBIDDEN",
                    "Bạn chỉ được xem hồ sơ vòng đời của xe thuộc quyền sở hữu hiện tại.");
        }

        WarrantyPolicyResponseDTO warranty = warrantyPolicySummaryService.forVehicle(vehicle);
        VehicleLifecycleDTO.VehicleSummary vehicleSummary = new VehicleLifecycleDTO.VehicleSummary(
                vehicle.getVin(),
                vehicle.getBrand(),
                vehicle.getModel(),
                vehicle.getVariant(),
                vehicle.getModelCode(),
                vehicle.getLicensePlate(),
                vehicle.getProductionYear(),
                vehicle.getColor(),
                vehicle.getCurrentMileage(),
                vehicle.getDeliveredAt(),
                vehicle.getCustomerId(),
                vehicle.getCustomerName(),
                vehicle.getCustomerPhone(),
                warranty);

        List<VehicleLifecycleDTO.LifecycleEvent> events = new ArrayList<>();
        appendDeliverySyncEvents(vehicle, events);
        appendPreDeliveryAccessoryEvents(vehicle.getVin(), events);
        appendOwnershipTransferEvents(vehicle.getVin(), events);
        appendAppointmentEvents(vehicle.getVin(), events);
        List<JobCard> jobCards = appendJobCardEvents(vehicle.getVin(), events);
        appendRecallEvents(vehicle.getVin(), events);
        List<WarrantyClaim> claims = appendWarrantyClaimEvents(vehicle.getVin(), events);
        appendWarrantyReturnedPartEvents(claims, jobCards, events);

        if (filterRange.isFiltered()) {
            events = events.stream()
                    .filter(event -> matchesRange(event.occurredAt(), filterRange))
                    .collect(Collectors.toCollection(ArrayList::new));
        }

        events.sort(Comparator.comparing(
                        VehicleLifecycleDTO.LifecycleEvent::occurredAt,
                        Comparator.nullsLast(Comparator.reverseOrder()))
                .thenComparing(VehicleLifecycleDTO.LifecycleEvent::eventType, Comparator.nullsLast(String::compareTo))
                .thenComparing(VehicleLifecycleDTO.LifecycleEvent::referenceId, Comparator.nullsLast(String::compareTo)));

        return new VehicleLifecycleDTO(
                generatedAt,
                filterRange.fromOffset(),
                filterRange.toOffset(),
                vehicleSummary,
                SORT_ORDER_DESC,
                events.size(),
                List.copyOf(events));
    }

    private boolean matchesRange(
            OffsetDateTime occurredAt, WorkshopAnalyticsDateRange.OptionalRange range) {
        if (occurredAt == null) {
            return false;
        }
        if (range.fromOffset() != null && occurredAt.isBefore(range.fromOffset())) {
            return false;
        }
        if (range.toExclusive() != null && !occurredAt.isBefore(range.toExclusive())) {
            return false;
        }
        return true;
    }

    private void appendDeliverySyncEvents(
            CustomerVehicle vehicle, List<VehicleLifecycleDTO.LifecycleEvent> events) {
        List<WorkshopDeliverySyncRecord> syncRecords =
                deliverySyncRecordRepository.findByVinOrderByHandoverDateDesc(vehicle.getVin());
        if (syncRecords != null && !syncRecords.isEmpty()) {
            for (WorkshopDeliverySyncRecord record : syncRecords) {
                Map<String, Object> metadata = new LinkedHashMap<>();
                metadata.put("contractId", record.getContractId());
                metadata.put("handoverId", record.getHandoverId());
                metadata.put("odometerAtHandover", record.getOdometerAtHandover());
                metadata.put("modelCode", record.getModelCode());
                metadata.put("warrantyPolicyCode", record.getWarrantyPolicyCode());
                metadata.put("warrantyEndDate", record.getWarrantyEndDate());
                metadata.put("warrantyKmLimit", record.getWarrantyKmLimit());
                metadata.put("detailReason", record.getDetailReason());

                Map<String, Object> details = new LinkedHashMap<>();
                details.put("handoverDate", normalizeOffset(record.getHandoverDate()));
                details.put("firstSyncedAt", normalizeOffset(record.getFirstSyncedAt()));
                details.put("lastSyncedAt", normalizeOffset(record.getLastSyncedAt()));
                details.put("odometerAtHandover", record.getOdometerAtHandover());
                details.put("warrantyPolicyCode", record.getWarrantyPolicyCode());

                OffsetDateTime occurredAt = normalizeOffset(
                        record.getHandoverDate() != null ? record.getHandoverDate() : record.getFirstSyncedAt());
                events.add(new VehicleLifecycleDTO.LifecycleEvent(
                        "SALES_DELIVERY_SYNC",
                        occurredAt,
                        stringify(record.getHandoverId()),
                        stringify(record.getContractId()),
                        record.getSyncStatus(),
                        "Tiếp nhận / đồng bộ bàn giao xe mới từ Sales",
                        buildDeliverySyncSummary(record),
                        metadata,
                        details));
            }
            return;
        }

        if (vehicle.getDeliveredAt() != null) {
            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("deliveredAt", vehicle.getDeliveredAt());
            metadata.put("modelCode", vehicle.getModelCode());
            metadata.put("warrantyEndDate", vehicle.getWarrantyEndDate());
            metadata.put("warrantyKmLimit", vehicle.getWarrantyKmLimit());

            Map<String, Object> details = new LinkedHashMap<>();
            details.put("deliveredAt", vehicle.getDeliveredAt());

            events.add(new VehicleLifecycleDTO.LifecycleEvent(
                    "SALES_DELIVERY_SYNC",
                    toVietnamStartOfDay(vehicle.getDeliveredAt()),
                    vehicle.getVin(),
                    vehicle.getVin(),
                    "DELIVERED",
                    "Bàn giao xe mới (hồ sơ gốc)",
                    "Xe được ghi nhận ngày bàn giao " + vehicle.getDeliveredAt(),
                    metadata,
                    details));
        }
    }

    private void appendPreDeliveryAccessoryEvents(
            String vin, List<VehicleLifecycleDTO.LifecycleEvent> events) {
        List<PreDeliveryAccessoryRequest> requests = preDeliveryRepository.findByVinOrderByCreatedAtDesc(vin);
        if (requests == null || requests.isEmpty()) {
            return;
        }
        for (PreDeliveryAccessoryRequest request : requests) {
            int shortageCount = countShortageItems(request.getShortageItems());
            OffsetDateTime requestedAt = normalizeOffset(request.getCreatedAt());
            OffsetDateTime confirmedAt = normalizeOffset(request.getConfirmedAt());
            OffsetDateTime estimatedStartAt = normalizeOffset(request.getEstimatedStartAt());
            OffsetDateTime estimatedCompletionAt = normalizeOffset(request.getEstimatedCompletionAt());
            OffsetDateTime completedAt = normalizeOffset(request.getCompletedAt());
            OffsetDateTime partsEta = normalizeOffset(request.getPartsEta());

            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("contractId", request.getContractId());
            metadata.put("requestVersion", request.getRequestVersion());
            metadata.put("confirmationStatus", request.getConfirmationStatus());
            metadata.put("executionStatus", request.getExecutionStatus());
            metadata.put("qcStatus", request.getQcStatus());
            metadata.put("jobCardId", request.getJobCardId());
            metadata.put("requestedAt", requestedAt);
            metadata.put("estimatedStartAt", estimatedStartAt);
            metadata.put("estimatedCompletionAt", estimatedCompletionAt);
            metadata.put("completedAt", completedAt);
            metadata.put("partsEta", partsEta);
            metadata.put("scheduleChangeReason", request.getScheduleChangeReason());
            metadata.put("shortageCount", shortageCount);
            metadata.put("estimatedTotalAmount", request.getEstimatedTotalAmount());

            Map<String, Object> details = new LinkedHashMap<>();
            details.put("requestedAt", requestedAt);
            details.put("confirmedAt", confirmedAt);
            details.put("estimatedStartAt", estimatedStartAt);
            details.put("estimatedCompletionAt", estimatedCompletionAt);
            details.put("completedAt", completedAt);
            details.put("shortageCount", shortageCount);
            details.put("partsEta", partsEta);
            details.put("scheduleChangeReason", request.getScheduleChangeReason());

            OffsetDateTime occurredAt = normalizeOffset(
                    firstNonNull(request.getCompletedAt(), request.getConfirmedAt(),
                            request.getUpdatedAt(), request.getCreatedAt()));
            String summary = "Xác nhận: " + request.getConfirmationStatus()
                    + " · Thi công: " + request.getExecutionStatus()
                    + (shortageCount > 0 ? " · Thiếu " + shortageCount + " SKU phụ tùng" : "");
            events.add(new VehicleLifecycleDTO.LifecycleEvent(
                    "PRE_DELIVERY_ACCESSORY",
                    occurredAt,
                    stringify(request.getSalesRequestId()),
                    request.getAgreementReference(),
                    request.getExecutionStatus(),
                    "Lắp phụ kiện trước bàn giao",
                    summary,
                    metadata,
                    details));
        }
    }

    private void appendOwnershipTransferEvents(
            String vin, List<VehicleLifecycleDTO.LifecycleEvent> events) {
        List<VehicleOwnershipHistory> histories =
                ownershipHistoryRepository.findByVinOrderByTransferredAtDescCreatedAtDesc(vin);
        if (histories == null || histories.isEmpty()) {
            return;
        }
        for (VehicleOwnershipHistory history : histories) {
            OffsetDateTime transferredAt = normalizeOffset(history.getTransferredAt() != null
                    ? history.getTransferredAt() : history.getCreatedAt());

            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("fromCustomerId", history.getFromCustomerId());
            metadata.put("fromCustomerName", history.getFromCustomerName());
            metadata.put("toCustomerId", history.getToCustomerId());
            metadata.put("toCustomerName", history.getToCustomerName());
            metadata.put("toCustomerPhone", history.getToCustomerPhone());
            metadata.put("transferredBy", history.getTransferredBy());
            metadata.put("reason", history.getReason());
            metadata.put("evidenceRef", history.getEvidenceRef());

            Map<String, Object> details = new LinkedHashMap<>();
            details.put("transferredAt", transferredAt);
            details.put("fromCustomerName", history.getFromCustomerName());
            details.put("toCustomerName", history.getToCustomerName());
            details.put("transferredBy", history.getTransferredBy());
            details.put("reason", history.getReason());

            String fromName = history.getFromCustomerName() != null
                    ? history.getFromCustomerName() : stringify(history.getFromCustomerId());
            String toName = history.getToCustomerName() != null
                    ? history.getToCustomerName() : stringify(history.getToCustomerId());
            events.add(new VehicleLifecycleDTO.LifecycleEvent(
                    "OWNERSHIP_TRANSFER",
                    transferredAt,
                    stringify(history.getId()),
                    history.getEvidenceRef(),
                    "TRANSFERRED",
                    "Chuyển nhượng chủ sở hữu xe",
                    "Từ " + fromName + " sang " + toName
                            + (history.getReason() != null ? " (" + history.getReason() + ")" : ""),
                    metadata,
                    details));
        }
    }

    private void appendAppointmentEvents(String vin, List<VehicleLifecycleDTO.LifecycleEvent> events) {
        List<Appointment> appointments = appointmentRepository.findByVin(vin);
        if (appointments == null || appointments.isEmpty()) {
            return;
        }
        for (Appointment appointment : appointments) {
            OffsetDateTime scheduledAt = toVietnamOffset(appointment.getAppointmentDate());
            OffsetDateTime checkedInAt = toVietnamOffset(appointment.getCheckedInAt());

            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("appointmentType", appointment.getServiceType());
            metadata.put("requestMode", appointment.getRequestMode());
            metadata.put("mileageMilestone", appointment.getMileageMilestone());
            metadata.put("checkedInAt", checkedInAt);
            metadata.put("inspectionPackageCode", appointment.getInspectionPackageCode());

            Map<String, Object> details = new LinkedHashMap<>();
            details.put("scheduledTime", scheduledAt);
            details.put("checkedInAt", checkedInAt);
            details.put("appointmentType", appointment.getServiceType());
            details.put("mileageMilestone", appointment.getMileageMilestone());

            events.add(new VehicleLifecycleDTO.LifecycleEvent(
                    "APPOINTMENT",
                    scheduledAt,
                    stringify(appointment.getId()),
                    appointment.getAppointmentCode(),
                    appointment.getStatus(),
                    "Lịch hẹn dịch vụ (" + appointment.getServiceType() + ")",
                    appointment.getNote() != null && !appointment.getNote().isBlank()
                            ? appointment.getNote()
                            : "Trạng thái lịch hẹn: " + appointment.getStatus(),
                    metadata,
                    details));
        }
    }

    private List<JobCard> appendJobCardEvents(String vin, List<VehicleLifecycleDTO.LifecycleEvent> events) {
        List<JobCard> jobCards = jobCardRepository.findByVin(vin);
        if (jobCards == null || jobCards.isEmpty()) {
            return List.of();
        }
        List<UUID> jobCardIds = jobCards.stream()
                .map(JobCard::getId)
                .filter(Objects::nonNull)
                .toList();

        // Batch lookups — O(1) queries per table, strictly zero N+1 queries.
        Map<UUID, BigDecimal> approvedTotalByJobCard = resolveLatestApprovedTotals(jobCardIds);
        Map<UUID, QcInspection> latestQcByCard = resolveLatestQcByCard(jobCardIds);
        Map<UUID, LocalDateTime> handoverAtByCard = resolveHandoverAtByCard(jobCardIds);
        Map<UUID, List<JobTask>> tasksByCard = resolveTasksByCard(jobCardIds);
        Map<UUID, Reception> receptionsById = resolveReceptionsById(jobCards);
        Map<Short, ServiceBay> baysById = resolveBaysById(jobCards, tasksByCard);
        Map<UUID, WorkshopPersonnel> personnelById = resolvePersonnelById(jobCards, tasksByCard);

        for (JobCard card : jobCards) {
            BigDecimal approvedTotal = approvedTotalByJobCard.getOrDefault(card.getId(), BigDecimal.ZERO);
            Reception reception = card.getReceptionId() == null ? null : receptionsById.get(card.getReceptionId());
            LocalDateTime receivedLocal = reception != null && reception.getReceivedAt() != null
                    ? reception.getReceivedAt() : card.getCreatedAt();
            QcInspection latestQc = latestQcByCard.get(card.getId());
            LocalDateTime handoverLocal = handoverAtByCard.get(card.getId());
            if (handoverLocal == null && card.getEndTime() != null
                    && Set.of("COMPLETED", "CLOSED", "INSPECTION_COMPLETED").contains(card.getStatus())) {
                handoverLocal = card.getEndTime();
            }

            OffsetDateTime receivedAt = toVietnamOffset(receivedLocal);
            OffsetDateTime startTime = toVietnamOffset(card.getStartTime());
            OffsetDateTime promisedAt = toVietnamOffset(card.getPromisedAt());
            OffsetDateTime endTime = toVietnamOffset(card.getEndTime());
            OffsetDateTime qcInspectedAt = latestQc == null ? null : toVietnamOffset(latestQc.getInspectedAt());
            String qcResult = latestQc == null ? null : latestQc.getResult();
            OffsetDateTime handoverAt = toVietnamOffset(handoverLocal);
            Long durationMinutes = computeDurationMinutes(card.getStartTime(), card.getEndTime(),
                    receivedLocal, handoverLocal);

            List<JobTask> cardTasks = tasksByCard.getOrDefault(card.getId(), List.of());
            Short bayId = resolveBayId(card, cardTasks);
            ServiceBay bay = bayId == null ? null : baysById.get(bayId);
            String bayCode = bay == null ? null : bay.getBayNumber();
            String bayName = bayCode == null ? null : "Khoang " + bayCode;

            WorkshopPersonnel advisor = card.getServiceAdvisorId() == null
                    ? null : personnelById.get(card.getServiceAdvisorId());
            String advisorName = advisor == null ? null : advisor.getFullName();
            List<String> technicianNames = resolveTechnicianNames(card, cardTasks, personnelById);

            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("serviceType", card.getServiceType());
            metadata.put("billingMode", card.getBillingMode());
            metadata.put("resolution", card.getResolution());
            metadata.put("intakeOdometer", card.getIntakeOdometer());
            metadata.put("startTime", startTime);
            metadata.put("endTime", endTime);
            metadata.put("promisedAt", promisedAt);
            metadata.put("approvedQuotationTotal", approvedTotal);
            metadata.put("recallCampaignId", card.getRecallCampaignId());
            metadata.put("warrantyClaimId", card.getWarrantyClaimId());

            Map<String, Object> details = new LinkedHashMap<>();
            details.put("receivedAt", receivedAt);
            details.put("startTime", startTime);
            details.put("promisedAt", promisedAt);
            details.put("endTime", endTime);
            details.put("qcInspectedAt", qcInspectedAt);
            details.put("qcResult", qcResult);
            details.put("handoverAt", handoverAt);
            details.put("durationMinutes", durationMinutes);
            details.put("bay", bayCode);
            details.put("bayName", bayName);
            details.put("serviceAdvisorName", advisorName);
            details.put("technicianNames", technicianNames);

            LocalDateTime eventTime = firstNonNullLocal(card.getEndTime(), card.getStartTime(), card.getCreatedAt());
            String summary = "Loại: " + card.getServiceType()
                    + " · Thanh toán: " + card.getBillingMode()
                    + " · Trạng thái: " + card.getStatus();
            events.add(new VehicleLifecycleDTO.LifecycleEvent(
                    "JOB_CARD",
                    toVietnamOffset(eventTime),
                    stringify(card.getId()),
                    card.getJobCardNumber(),
                    card.getStatus(),
                    "Lệnh sửa chữa " + card.getJobCardNumber(),
                    summary,
                    metadata,
                    details));
        }
        return jobCards;
    }

    private void appendRecallEvents(String vin, List<VehicleLifecycleDTO.LifecycleEvent> events) {
        List<RecallCampaignVin> recallVins = recallCampaignVinRepository.findByVin(vin);
        if (recallVins == null || recallVins.isEmpty()) {
            return;
        }
        List<UUID> campaignIds = recallVins.stream()
                .map(RecallCampaignVin::getCampaignId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<UUID, RecallCampaignEntity> campaignsById = campaignIds.isEmpty()
                ? Map.of()
                : recallCampaignRepository.findAllById(campaignIds).stream()
                        .collect(Collectors.toMap(RecallCampaignEntity::getId, Function.identity(), (a, b) -> a));

        for (RecallCampaignVin item : recallVins) {
            RecallCampaignEntity campaign = campaignsById.get(item.getCampaignId());
            String campaignCode = campaign != null ? campaign.getCampaignCode() : stringify(item.getCampaignId());
            String campaignTitle = campaign != null ? campaign.getTitle() : "Chiến dịch triệu hồi";
            String status = item.isResolved() ? "COMPLETED"
                    : item.getCompletionStatus() != null ? item.getCompletionStatus()
                    : item.isInvited() ? "INVITED" : "NOT_STARTED";

            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("campaignId", item.getCampaignId());
            metadata.put("campaignCode", campaignCode);
            metadata.put("campaignTitle", campaignTitle);
            metadata.put("invited", item.isInvited());
            metadata.put("invitedAt", normalizeOffset(item.getInvitedAt()));
            metadata.put("resolved", item.isResolved());
            metadata.put("completedAt", normalizeOffset(item.getCompletedAt()));
            metadata.put("jobCardNumber", item.getJobCardNumber());
            metadata.put("requiredPartCode", campaign == null ? null : campaign.getRequiredPartCode());

            Map<String, Object> details = new LinkedHashMap<>();
            details.put("invitedAt", normalizeOffset(item.getInvitedAt()));
            details.put("completedAt", normalizeOffset(item.getCompletedAt()));
            details.put("jobCardNumber", item.getJobCardNumber());
            details.put("requiredPartCode", campaign == null ? null : campaign.getRequiredPartCode());

            OffsetDateTime occurredAt = normalizeOffset(firstNonNull(
                    item.getCompletedAt(),
                    item.getInvitedAt(),
                    campaign == null ? null : campaign.getIssuedAt(),
                    campaign == null ? null : campaign.getCreatedAt()));

            events.add(new VehicleLifecycleDTO.LifecycleEvent(
                    "RECALL_CAMPAIGN",
                    occurredAt,
                    stringify(item.getId()),
                    campaignCode,
                    status,
                    "Chiến dịch triệu hồi " + campaignCode,
                    campaignTitle + " · " + (item.isResolved() ? "Đã hoàn tất xử lý" : "Chưa hoàn tất"),
                    metadata,
                    details));
        }
    }

    private List<WarrantyClaim> appendWarrantyClaimEvents(
            String vin, List<VehicleLifecycleDTO.LifecycleEvent> events) {
        List<WarrantyClaim> claims = warrantyClaimRepository.findByVin(vin);
        if (claims == null || claims.isEmpty()) {
            return List.of();
        }
        for (WarrantyClaim claim : claims) {
            String claimType = claim.getClaimType() == null ? "WARRANTY" : claim.getClaimType();
            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("claimType", claimType);
            metadata.put("jobCardId", claim.getJobCardId());
            metadata.put("oemRef", claim.getOemRef());
            metadata.put("claimedAmount", claim.getClaimedAmount());
            metadata.put("laborAmount", claim.getLaborAmount());
            metadata.put("partsAmount", claim.getPartsAmount());
            metadata.put("approvedAmount", claim.getApprovedAmount());
            metadata.put("oemSubmittedAt", normalizeOffset(claim.getOemSubmittedAt()));
            metadata.put("paidAt", normalizeOffset(claim.getPaidAt()));

            Map<String, Object> details = new LinkedHashMap<>();
            details.put("claimType", claimType);
            details.put("claimDate", toVietnamOffset(claim.getClaimDate()));
            details.put("oemSubmittedAt", normalizeOffset(claim.getOemSubmittedAt()));
            details.put("paidAt", normalizeOffset(claim.getPaidAt()));
            details.put("claimedAmount", claim.getClaimedAmount());
            details.put("approvedAmount", claim.getApprovedAmount());

            OffsetDateTime occurredAt = normalizeOffset(firstNonNull(
                    claim.getPaidAt(),
                    claim.getOemSubmittedAt(),
                    toVietnamOffset(claim.getStatusUpdatedAt()),
                    toVietnamOffset(claim.getClaimDate())));
            String title = "RECALL".equalsIgnoreCase(claimType)
                    ? "Hồ sơ claim triệu hồi #" + claim.getId()
                    : "Hồ sơ claim bảo hành #" + claim.getId();

            events.add(new VehicleLifecycleDTO.LifecycleEvent(
                    "WARRANTY_CLAIM",
                    occurredAt,
                    stringify(claim.getId()),
                    claim.getOemRef() != null ? claim.getOemRef() : "CLAIM-" + claim.getId(),
                    claim.getStatus(),
                    title,
                    claim.getIssueDescription() != null ? claim.getIssueDescription() : "Trạng thái: " + claim.getStatus(),
                    metadata,
                    details));
        }
        return claims;
    }

    private void appendWarrantyReturnedPartEvents(
            List<WarrantyClaim> claims,
            List<JobCard> jobCards,
            List<VehicleLifecycleDTO.LifecycleEvent> events) {
        Map<UUID, WarrantyReturnedPart> deduplicated = new LinkedHashMap<>();
        List<Long> claimIds = claims.stream()
                .map(WarrantyClaim::getId)
                .filter(Objects::nonNull)
                .toList();
        if (!claimIds.isEmpty()) {
            List<WarrantyReturnedPart> byClaim =
                    warrantyReturnedPartRepository.findByWarrantyClaimIdInOrderByCreatedAtDesc(claimIds);
            if (byClaim != null) {
                byClaim.forEach(part -> deduplicated.put(part.getId(), part));
            }
        }
        List<UUID> jobCardIds = jobCards.stream()
                .map(JobCard::getId)
                .filter(Objects::nonNull)
                .toList();
        if (!jobCardIds.isEmpty()) {
            List<WarrantyReturnedPart> byJobCard =
                    warrantyReturnedPartRepository.findByJobCardIdInOrderByCreatedAtDesc(jobCardIds);
            if (byJobCard != null) {
                byJobCard.forEach(part -> deduplicated.putIfAbsent(part.getId(), part));
            }
        }

        for (WarrantyReturnedPart part : deduplicated.values()) {
            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("warrantyClaimId", part.getWarrantyClaimId());
            metadata.put("jobCardId", part.getJobCardId());
            metadata.put("partNumber", part.getPartNumber());
            metadata.put("partName", part.getPartName());
            metadata.put("quantity", part.getQuantity());
            metadata.put("trackingNumber", part.getTrackingNumber());
            metadata.put("handledBy", part.getHandledBy());
            metadata.put("note", part.getNote());

            Map<String, Object> details = new LinkedHashMap<>();
            details.put("createdAt", normalizeOffset(part.getCreatedAt()));
            details.put("updatedAt", normalizeOffset(part.getUpdatedAt()));
            details.put("partNumber", part.getPartNumber());
            details.put("quantity", part.getQuantity());
            details.put("trackingNumber", part.getTrackingNumber());

            events.add(new VehicleLifecycleDTO.LifecycleEvent(
                    "WARRANTY_RETURNED_PART",
                    normalizeOffset(part.getUpdatedAt() != null ? part.getUpdatedAt() : part.getCreatedAt()),
                    stringify(part.getId()),
                    part.getPartNumber(),
                    part.getReturnStatus(),
                    "Phụ tùng thu hồi bảo hành/triệu hồi (" + part.getPartNumber() + ")",
                    part.getPartName() + " x" + part.getQuantity() + " · " + part.getReturnStatus(),
                    metadata,
                    details));
        }
    }

    private Map<UUID, BigDecimal> resolveLatestApprovedTotals(List<UUID> jobCardIds) {
        if (jobCardIds.isEmpty()) {
            return Map.of();
        }
        List<ServiceQuotation> approved =
                serviceQuotationRepository.findByJobCardIdInAndStatusIn(jobCardIds, APPROVED_QUOTATION_STATUSES);
        if (approved == null || approved.isEmpty()) {
            return Map.of();
        }
        Map<UUID, ServiceQuotation> latestByCard = new LinkedHashMap<>();
        for (ServiceQuotation quotation : approved) {
            latestByCard.merge(quotation.getJobCardId(), quotation, (existing, candidate) -> {
                int existingVer = existing.getQuotationVersion() == null ? 0 : existing.getQuotationVersion();
                int candidateVer = candidate.getQuotationVersion() == null ? 0 : candidate.getQuotationVersion();
                return candidateVer >= existingVer ? candidate : existing;
            });
        }
        Map<UUID, BigDecimal> totals = new LinkedHashMap<>();
        latestByCard.forEach((cardId, quotation) ->
                totals.put(cardId, quotation.getGrandTotal() == null ? BigDecimal.ZERO : quotation.getGrandTotal()));
        return totals;
    }

    private Map<UUID, QcInspection> resolveLatestQcByCard(List<UUID> jobCardIds) {
        if (jobCardIds.isEmpty()) {
            return Map.of();
        }
        List<QcInspection> inspections =
                qcInspectionRepository.findByJobCardIdInOrderByInspectedAtAscIdAsc(jobCardIds);
        if (inspections == null || inspections.isEmpty()) {
            return Map.of();
        }
        Map<UUID, QcInspection> latest = new LinkedHashMap<>();
        for (QcInspection inspection : inspections) {
            if (inspection.getJobCardId() != null) {
                latest.put(inspection.getJobCardId(), inspection);
            }
        }
        return latest;
    }

    private Map<UUID, LocalDateTime> resolveHandoverAtByCard(List<UUID> jobCardIds) {
        if (jobCardIds.isEmpty()) {
            return Map.of();
        }
        List<JobCardStatusHistory> histories =
                jobCardStatusHistoryRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(jobCardIds);
        if (histories == null || histories.isEmpty()) {
            return Map.of();
        }
        Map<UUID, LocalDateTime> handoverMap = new LinkedHashMap<>();
        for (JobCardStatusHistory history : histories) {
            if (history.getJobCardId() != null
                    && history.getStatus() != null
                    && HANDOVER_STATUSES.contains(history.getStatus().toUpperCase(Locale.ROOT))) {
                handoverMap.put(history.getJobCardId(), history.getChangedAt());
            }
        }
        return handoverMap;
    }

    private Map<UUID, List<JobTask>> resolveTasksByCard(List<UUID> jobCardIds) {
        if (jobCardIds.isEmpty()) {
            return Map.of();
        }
        List<JobTask> tasks = jobTaskRepository.findByJobCardIdIn(jobCardIds);
        if (tasks == null || tasks.isEmpty()) {
            return Map.of();
        }
        return tasks.stream()
                .filter(task -> task.getJobCardId() != null)
                .collect(Collectors.groupingBy(JobTask::getJobCardId));
    }

    private Map<UUID, Reception> resolveReceptionsById(List<JobCard> jobCards) {
        List<UUID> receptionIds = jobCards.stream()
                .map(JobCard::getReceptionId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (receptionIds.isEmpty()) {
            return Map.of();
        }
        List<Reception> receptions = receptionRepository.findAllById(receptionIds);
        if (receptions == null || receptions.isEmpty()) {
            return Map.of();
        }
        return receptions.stream()
                .collect(Collectors.toMap(Reception::getId, Function.identity(), (a, b) -> a));
    }

    private Map<Short, ServiceBay> resolveBaysById(
            List<JobCard> jobCards, Map<UUID, List<JobTask>> tasksByCard) {
        Set<Short> bayIds = new LinkedHashSet<>();
        for (JobCard card : jobCards) {
            if (card.getPrimaryBayId() != null) {
                bayIds.add(card.getPrimaryBayId());
            }
            for (JobTask task : tasksByCard.getOrDefault(card.getId(), List.of())) {
                if (task.getBayId() != null) {
                    bayIds.add(task.getBayId());
                }
            }
        }
        if (bayIds.isEmpty()) {
            return Map.of();
        }
        List<ServiceBay> bays = serviceBayRepository.findAllById(bayIds);
        if (bays == null || bays.isEmpty()) {
            return Map.of();
        }
        return bays.stream()
                .collect(Collectors.toMap(ServiceBay::getId, Function.identity(), (a, b) -> a));
    }

    private Map<UUID, WorkshopPersonnel> resolvePersonnelById(
            List<JobCard> jobCards, Map<UUID, List<JobTask>> tasksByCard) {
        Set<UUID> personnelIds = new LinkedHashSet<>();
        for (JobCard card : jobCards) {
            if (card.getServiceAdvisorId() != null) {
                personnelIds.add(card.getServiceAdvisorId());
            }
            if (card.getLeadTechnicianId() != null) {
                personnelIds.add(card.getLeadTechnicianId());
            }
            if (card.getHelperTechnicianId() != null) {
                personnelIds.add(card.getHelperTechnicianId());
            }
            for (JobTask task : tasksByCard.getOrDefault(card.getId(), List.of())) {
                if (task.getTechnicianId() != null) {
                    personnelIds.add(task.getTechnicianId());
                }
            }
        }
        if (personnelIds.isEmpty()) {
            return Map.of();
        }
        List<WorkshopPersonnel> personnel = workshopPersonnelRepository.findAllById(personnelIds);
        if (personnel == null || personnel.isEmpty()) {
            return Map.of();
        }
        return personnel.stream()
                .collect(Collectors.toMap(WorkshopPersonnel::getId, Function.identity(), (a, b) -> a));
    }

    private Short resolveBayId(JobCard card, List<JobTask> tasks) {
        if (card.getPrimaryBayId() != null) {
            return card.getPrimaryBayId();
        }
        for (JobTask task : tasks) {
            if (task.getBayId() != null && !"CANCELLED".equalsIgnoreCase(task.getStatus())) {
                return task.getBayId();
            }
        }
        return null;
    }

    private List<String> resolveTechnicianNames(
            JobCard card, List<JobTask> tasks, Map<UUID, WorkshopPersonnel> personnelById) {
        Set<UUID> techIds = new LinkedHashSet<>();
        if (card.getLeadTechnicianId() != null) {
            techIds.add(card.getLeadTechnicianId());
        }
        if (card.getHelperTechnicianId() != null) {
            techIds.add(card.getHelperTechnicianId());
        }
        for (JobTask task : tasks) {
            if (task.getTechnicianId() != null && !"CANCELLED".equalsIgnoreCase(task.getStatus())) {
                techIds.add(task.getTechnicianId());
            }
        }
        List<String> names = new ArrayList<>();
        for (UUID techId : techIds) {
            WorkshopPersonnel person = personnelById.get(techId);
            if (person != null && person.getFullName() != null && !person.getFullName().isBlank()) {
                names.add(person.getFullName());
            }
        }
        return List.copyOf(names);
    }

    private Long computeDurationMinutes(
            LocalDateTime startTime, LocalDateTime endTime,
            LocalDateTime receivedAt, LocalDateTime handoverAt) {
        if (startTime != null && endTime != null && !endTime.isBefore(startTime)) {
            return Duration.between(startTime, endTime).toMinutes();
        }
        if (receivedAt != null && handoverAt != null && !handoverAt.isBefore(receivedAt)) {
            return Duration.between(receivedAt, handoverAt).toMinutes();
        }
        return null;
    }

    private int countShortageItems(String json) {
        if (json == null || json.isBlank()) {
            return 0;
        }
        try {
            List<Map<String, Object>> list = objectMapper.readValue(json, new TypeReference<>() {
            });
            return list == null ? 0 : list.size();
        } catch (Exception ignored) {
            return 0;
        }
    }

    private String buildDeliverySyncSummary(WorkshopDeliverySyncRecord record) {
        StringBuilder sb = new StringBuilder("Trạng thái đồng bộ: ").append(record.getSyncStatus());
        if (record.getOdometerAtHandover() != null) {
            sb.append(" · ODO bàn giao: ").append(record.getOdometerAtHandover()).append(" km");
        }
        if (record.getWarrantyPolicyCode() != null) {
            sb.append(" · Bảo hành: ").append(record.getWarrantyPolicyCode());
        }
        return sb.toString();
    }

    private String normalizeVin(String vin) {
        String normalized = vin == null ? "" : vin.trim().toUpperCase(Locale.ROOT);
        if (normalized.isEmpty()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_VIN", "Thiếu số khung (VIN).");
        }
        return normalized;
    }

    private OffsetDateTime toVietnamOffset(LocalDateTime localDateTime) {
        return localDateTime == null ? null : localDateTime.atZone(VIETNAM_ZONE).toOffsetDateTime();
    }

    private OffsetDateTime toVietnamStartOfDay(LocalDate localDate) {
        return localDate == null ? null : localDate.atStartOfDay(VIETNAM_ZONE).toOffsetDateTime();
    }

    private OffsetDateTime normalizeOffset(OffsetDateTime value) {
        return value == null ? null : value.atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();
    }

    @SafeVarargs
    private static <T> T firstNonNull(T... values) {
        for (T value : values) {
            if (value != null) {
                return value;
            }
        }
        return null;
    }

    private static LocalDateTime firstNonNullLocal(LocalDateTime... values) {
        for (LocalDateTime value : values) {
            if (value != null) {
                return value;
            }
        }
        return null;
    }

    private static String stringify(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
