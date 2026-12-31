package com.mekong.workshop.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.AdminMasterDataRequests;
import com.mekong.workshop.entity.*;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.*;
import com.mekong.workshop.util.VehicleModelCodes;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class AdminMasterDataService {
    private static final String DEFAULT_BAY_TYPE = "QUICK_SERVICE";
    private static final Set<String> BAY_TYPES = Set.of(
            "QUICK_SERVICE", "HEAVY_REPAIR", "PAINT_BODY", "WASH");
    private static final Set<String> RECALL_STATUSES = Set.of("ACTIVE", "INACTIVE", "CLOSED", "COMPLETED");
    private static final List<String> ACTIVE_JOB_CARD_STATUSES =
            List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED");
    private static final UUID NO_EXCLUDED_JOB_CARD = new UUID(0L, 0L);
    private static final Set<String> REMEDY_TYPES = Set.of(
            "REPLACE_ALL", "INSPECT_AND_REPLACE", "SOFTWARE_UPDATE", "INSPECT_ONLY");

    private final ServiceBayRepository bays;
    private final WorkshopPersonnelRepository personnel;
    private final ServiceOperationRepository operations;
    private final MaintenancePackageRepository maintenancePackages;
    private final MaintenancePackageOperationRepository packageOperations;
    private final MaintenancePackageModelPriceRepository modelPrices;
    private final InspectionPackageRepository inspectionPackages;
    private final InspectionGroupRepository inspectionGroups;
    private final WarrantyPolicyRepository warrantyPolicies;
    private final RecallCampaignRepository recallCampaigns;
    private final RecallCampaignVinRepository recallVins;
    private final JobCardRepository jobCards;
    private final JobTaskRepository jobTasks;
    private final ObjectMapper objectMapper;

    public AdminMasterDataService(
            ServiceBayRepository bays,
            WorkshopPersonnelRepository personnel,
            ServiceOperationRepository operations,
            MaintenancePackageRepository maintenancePackages,
            MaintenancePackageOperationRepository packageOperations,
            MaintenancePackageModelPriceRepository modelPrices,
            InspectionPackageRepository inspectionPackages,
            InspectionGroupRepository inspectionGroups,
            WarrantyPolicyRepository warrantyPolicies,
            RecallCampaignRepository recallCampaigns,
            RecallCampaignVinRepository recallVins,
            JobCardRepository jobCards,
            JobTaskRepository jobTasks,
            ObjectMapper objectMapper) {
        this.bays = bays;
        this.personnel = personnel;
        this.operations = operations;
        this.maintenancePackages = maintenancePackages;
        this.packageOperations = packageOperations;
        this.modelPrices = modelPrices;
        this.inspectionPackages = inspectionPackages;
        this.inspectionGroups = inspectionGroups;
        this.warrantyPolicies = warrantyPolicies;
        this.recallCampaigns = recallCampaigns;
        this.recallVins = recallVins;
        this.jobCards = jobCards;
        this.jobTasks = jobTasks;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public List<ServiceBay> listBays() {
        return bays.findAllByOrderByIdAsc();
    }

    @Transactional
    public ServiceBay saveBay(Short id, AdminMasterDataRequests.ServiceBayRequest request) {
        require(request != null, HttpStatus.BAD_REQUEST, "SERVICE_BAY_REQUIRED", "Thông tin khoang là bắt buộc.");
        ServiceBay bay = id == null ? new ServiceBay() : bays.findById(id)
                .orElseThrow(() -> missing("SERVICE_BAY_NOT_FOUND", "Không tìm thấy khoang dịch vụ."));
        String number = requiredText(request.bayNumber(), 16, "BAY_NUMBER_REQUIRED", "Mã khoang là bắt buộc.");
        bays.findAll().stream()
                .filter(item -> !Objects.equals(item.getId(), id))
                .filter(item -> item.getBayNumber().equalsIgnoreCase(number))
                .findAny()
                .ifPresent(item -> fail(HttpStatus.CONFLICT, "BAY_NUMBER_EXISTS", "Mã khoang đã tồn tại."));
        String bayType = resolveBayType(request.bayType(), id == null ? null : bay.getBayType());
        if (id != null && Boolean.FALSE.equals(request.active())) {
            ensureBayCanBeDeactivated(id);
        }
        bay.setBayNumber(number);
        bay.setBayType(bayType);
        bay.setActive(request.active() == null || request.active());
        return bays.save(bay);
    }

    private String resolveBayType(String requestedBayType, String existingBayType) {
        if (requestedBayType == null || requestedBayType.isBlank()) {
            if (existingBayType != null && !existingBayType.isBlank()) {
                return existingBayType;
            }
            return DEFAULT_BAY_TYPE;
        }
        String normalized = requestedBayType.trim().toUpperCase(Locale.ROOT);
        require(BAY_TYPES.contains(normalized), HttpStatus.BAD_REQUEST, "BAY_TYPE_INVALID",
                "Loại khoang không hợp lệ. Chỉ chấp nhận: QUICK_SERVICE, HEAVY_REPAIR, PAINT_BODY, WASH.");
        return normalized;
    }

    @Transactional
    public ServiceBay setBayActive(Short id, boolean active) {
        ServiceBay bay = bays.findById(id)
                .orElseThrow(() -> missing("SERVICE_BAY_NOT_FOUND", "Không tìm thấy khoang dịch vụ."));
        if (!active) {
            ensureBayCanBeDeactivated(id);
        }
        bay.setActive(active);
        return bays.save(bay);
    }

    private void ensureBayCanBeDeactivated(Short id) {
        boolean assignedToActiveJobCard =
                jobCards.countActiveJobCardsUsingBay(id, NO_EXCLUDED_JOB_CARD, ACTIVE_JOB_CARD_STATUSES) > 0;
        boolean assignedToActiveTask =
                jobTasks.existsByBayIdAndStatusIn(id, List.of("DISPATCHED", "IN_PROGRESS", "PAUSED"));
        if (assignedToActiveJobCard || assignedToActiveTask) {
            throw new BusinessException(HttpStatus.CONFLICT, "SERVICE_BAY_IN_USE",
                    "Không thể ngừng hoạt động khoang đang được Job Card hoặc công việc đang hoạt động sử dụng.");
        }
    }

    @Transactional(readOnly = true)
    public List<WorkshopPersonnel> listPersonnel() {
        return personnel.findByRoleCodeOrderByFullNameAsc("TECHNICIAN");
    }

    @Transactional
    public WorkshopPersonnel saveTechnician(UUID id, AdminMasterDataRequests.TechnicianRequest request) {
        require(request != null, HttpStatus.BAD_REQUEST, "TECHNICIAN_REQUIRED",
                "Thông tin kỹ thuật viên là bắt buộc.");
        String role = normalize(request.roleCode());
        require("TECHNICIAN".equals(role), HttpStatus.BAD_REQUEST,
                "PERSONNEL_ROLE_INVALID", "Endpoint này chỉ quản lý nhân sự có vai trò kỹ thuật viên.");
        WorkshopPersonnel item = id == null ? new WorkshopPersonnel() : personnel.findById(id)
                .orElseThrow(() -> missing("PERSONNEL_NOT_FOUND", "Không tìm thấy nhân sự."));
        require(id == null || "TECHNICIAN".equalsIgnoreCase(item.getRoleCode()), HttpStatus.BAD_REQUEST,
                "PERSONNEL_ROLE_INVALID", "Chỉ có thể cập nhật nhân sự có vai trò kỹ thuật viên.");
        String login = trimToNull(request.loginUsername());
        if (login != null && personnel.findByLoginUsername(login).filter(existing ->
                !Objects.equals(existing.getId(), id)).isPresent()) {
            fail(HttpStatus.CONFLICT, "LOGIN_USERNAME_EXISTS", "Tên đăng nhập đã được gán cho nhân sự khác.");
        }
        item.setId(id == null ? UUID.randomUUID() : id);
        item.setFullName(requiredText(request.fullName(), 100, "PERSONNEL_NAME_REQUIRED",
                "Tên nhân sự là bắt buộc."));
        item.setRoleCode(role);
        item.setPhone(trimToNull(request.phone()));
        item.setLoginUsername(login);
        item.setSkillTags(normalizeTags(request.skillTags()));
        item.setActive(request.active() == null || request.active());
        return personnel.save(item);
    }

    @Transactional
    public WorkshopPersonnel setPersonnelActive(UUID id, boolean active) {
        WorkshopPersonnel item = personnel.findById(id)
                .orElseThrow(() -> missing("PERSONNEL_NOT_FOUND", "Không tìm thấy nhân sự."));
        require("TECHNICIAN".equalsIgnoreCase(item.getRoleCode()), HttpStatus.BAD_REQUEST,
                "PERSONNEL_ROLE_INVALID", "Endpoint này chỉ quản lý nhân sự có vai trò kỹ thuật viên.");
        item.setActive(active);
        return personnel.save(item);
    }

    @Transactional(readOnly = true)
    public List<ServiceOperation> listOperations() {
        return operations.findAll().stream()
                .sorted(Comparator.comparing(ServiceOperation::getOperationCode,
                        String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @Transactional
    public ServiceOperation saveOperation(UUID id, AdminMasterDataRequests.ServiceOperationRequest request) {
        require(request != null, HttpStatus.BAD_REQUEST, "SERVICE_OPERATION_REQUIRED",
                "Thông tin thao tác dịch vụ là bắt buộc.");
        ServiceOperation operation = id == null ? new ServiceOperation() : operations.findById(id)
                .orElseThrow(() -> missing("SERVICE_OPERATION_NOT_FOUND",
                        "Không tìm thấy thao tác dịch vụ."));
        String code = requiredText(request.operationCode(), 64, "OPERATION_CODE_REQUIRED",
                "Mã thao tác là bắt buộc.").toUpperCase(Locale.ROOT);
        operations.findByOperationCodeIgnoreCase(code).filter(existing ->
                !Objects.equals(existing.getId(), id)).ifPresent(existing ->
                fail(HttpStatus.CONFLICT, "OPERATION_CODE_EXISTS", "Mã thao tác đã tồn tại."));
        validateNonNegative(request.standardLaborHours(), "LABOR_HOURS_INVALID", "Giờ công không hợp lệ.");
        validateNonNegative(request.defaultHourlyRate(), "HOURLY_RATE_INVALID", "Đơn giá không hợp lệ.");
        operation.setOperationCode(code);
        operation.setName(requiredText(request.name(), 128, "OPERATION_NAME_REQUIRED",
                "Tên thao tác là bắt buộc."));
        operation.setCategory(requiredText(request.category(), 64, "OPERATION_CATEGORY_REQUIRED",
                "Nhóm thao tác là bắt buộc.").toUpperCase(Locale.ROOT));
        operation.setStandardLaborHours(request.standardLaborHours());
        operation.setDefaultHourlyRate(request.defaultHourlyRate());
        operation.setModel(VehicleModelCodes.normalize(request.model()));
        operation.setActive(request.active() == null || request.active());
        if (operation.getCreatedAt() == null) {
            operation.setCreatedAt(OffsetDateTime.now());
        }
        return operations.save(operation);
    }

    @Transactional
    public ServiceOperation setOperationActive(UUID id, boolean active) {
        ServiceOperation operation = operations.findById(id)
                .orElseThrow(() -> missing("SERVICE_OPERATION_NOT_FOUND",
                        "Không tìm thấy thao tác dịch vụ."));
        operation.setActive(active);
        return operations.save(operation);
    }

    @Transactional(readOnly = true)
    public List<MaintenancePackage> listMaintenancePackages() {
        List<MaintenancePackage> packages = maintenancePackages.findAllByOrderByMileageMilestoneAsc();
        Map<UUID, ServiceOperation> operationById = new HashMap<>();
        operations.findAll().forEach(operation -> operationById.put(operation.getId(), operation));
        packages.forEach(item -> item.setOperations(
                packageOperations.findByMaintenancePackageIdOrderBySortOrderAscOperationIdAsc(item.getId())
                        .stream().map(link -> operationById.get(link.getOperationId()))
                        .filter(Objects::nonNull).toList()));
        return packages;
    }

    @Transactional
    public MaintenancePackage saveMaintenancePackage(
            UUID id, AdminMasterDataRequests.MaintenancePackageRequest request) {
        require(request != null, HttpStatus.BAD_REQUEST, "MAINTENANCE_PACKAGE_REQUIRED",
                "Thông tin gói bảo dưỡng là bắt buộc.");
        MaintenancePackage item = id == null ? new MaintenancePackage() : maintenancePackages.findById(id)
                .orElseThrow(() -> missing("MAINTENANCE_PACKAGE_NOT_FOUND", "Không tìm thấy gói bảo dưỡng."));
        String code = requiredText(request.code(), 64, "PACKAGE_CODE_REQUIRED", "Mã gói là bắt buộc.");
        maintenancePackages.findAll().stream()
                .filter(existing -> !Objects.equals(existing.getId(), id))
                .filter(existing -> existing.getCode().equalsIgnoreCase(code))
                .findAny().ifPresent(existing ->
                        fail(HttpStatus.CONFLICT, "PACKAGE_CODE_EXISTS", "Mã gói đã tồn tại."));
        validateNonNegative(request.estimatedCost(), "PACKAGE_PRICE_INVALID", "Giá gói không hợp lệ.");
        item.setCode(code);
        item.setName(requiredText(request.name(), 128, "PACKAGE_NAME_REQUIRED", "Tên gói là bắt buộc."));
        item.setMileageMilestone(request.mileageMilestone());
        item.setDescription(request.description());
        item.setEstimatedCost(request.estimatedCost());
        item.setRecommendedItems(writeJson(request.recommendedItems() == null
                ? List.of() : request.recommendedItems()));
        item.setActive(request.active() == null || request.active());
        if (item.getCreatedAt() == null) {
            item.setCreatedAt(OffsetDateTime.now());
        }
        MaintenancePackage saved = maintenancePackages.save(item);
        if (request.operationIds() != null) {
            replacePackageOperations(saved.getId(), request.operationIds());
        }
        return listMaintenancePackages().stream().filter(pkg -> pkg.getId().equals(saved.getId()))
                .findFirst().orElse(saved);
    }

    @Transactional
    public MaintenancePackage setMaintenancePackageActive(UUID id, boolean active) {
        MaintenancePackage item = maintenancePackages.findById(id)
                .orElseThrow(() -> missing("MAINTENANCE_PACKAGE_NOT_FOUND", "Không tìm thấy gói bảo dưỡng."));
        item.setActive(active);
        return maintenancePackages.save(item);
    }

    @Transactional
    public MaintenancePackage replacePackageOperations(UUID packageId, List<UUID> operationIds) {
        MaintenancePackage item = maintenancePackages.findById(packageId)
                .orElseThrow(() -> missing("MAINTENANCE_PACKAGE_NOT_FOUND", "Không tìm thấy gói bảo dưỡng."));
        List<UUID> uniqueIds = operationIds == null ? List.of() : operationIds.stream().distinct().toList();
        if (operationIds != null && uniqueIds.size() != operationIds.size()) {
            fail(HttpStatus.BAD_REQUEST, "DUPLICATE_OPERATION", "Không được lặp thao tác trong một gói.");
        }
        List<ServiceOperation> selected = operations.findAllById(uniqueIds);
        if (selected.size() != uniqueIds.size() || selected.stream().anyMatch(op -> !op.isActive())) {
            fail(HttpStatus.UNPROCESSABLE_ENTITY, "SERVICE_OPERATION_INVALID",
                    "Danh sách có thao tác không tồn tại hoặc đã ngừng hoạt động.");
        }
        packageOperations.deleteAll(packageOperations
                .findByMaintenancePackageIdOrderBySortOrderAscOperationIdAsc(packageId));
        packageOperations.flush();
        List<MaintenancePackageOperation> links = new ArrayList<>();
        for (int i = 0; i < uniqueIds.size(); i++) {
            MaintenancePackageOperation link = new MaintenancePackageOperation();
            link.setMaintenancePackageId(packageId);
            link.setOperationId(uniqueIds.get(i));
            link.setSortOrder((i + 1) * 10);
            links.add(link);
        }
        packageOperations.saveAll(links);
        return listMaintenancePackages().stream().filter(pkg -> pkg.getId().equals(item.getId()))
                .findFirst().orElse(item);
    }

    @Transactional
    public MaintenancePackageModelPrice saveMaintenanceModelPrice(
            UUID packageId, AdminMasterDataRequests.MaintenanceModelPriceRequest request) {
        maintenancePackages.findById(packageId)
                .orElseThrow(() -> missing("MAINTENANCE_PACKAGE_NOT_FOUND", "Không tìm thấy gói bảo dưỡng."));
        validateNonNegative(request.laborCost(), "PACKAGE_PRICE_INVALID", "Tiền công không hợp lệ.");
        validateNonNegative(request.partsCost(), "PACKAGE_PRICE_INVALID", "Tiền phụ tùng không hợp lệ.");
        String modelCode = VehicleModelCodes.normalize(requiredText(request.modelCode(), 64,
                "MODEL_CODE_REQUIRED", "Model code là bắt buộc."));
        MaintenancePackageModelPrice price = modelPrices
                .findByMaintenancePackageIdInAndModelCodeIgnoreCase(List.of(packageId), modelCode)
                .stream().findFirst().orElseGet(MaintenancePackageModelPrice::new);
        price.setMaintenancePackageId(packageId);
        price.setModelCode(modelCode);
        price.setLaborCost(request.laborCost());
        price.setPartsCost(request.partsCost());
        price.setEstimatedCost(request.laborCost().add(request.partsCost()));
        price.setUpdatedAt(OffsetDateTime.now());
        return modelPrices.save(price);
    }

    @Transactional(readOnly = true)
    public List<MaintenancePackageModelPrice> listMaintenanceModelPrices(UUID packageId) {
        maintenancePackages.findById(packageId)
                .orElseThrow(() -> missing("MAINTENANCE_PACKAGE_NOT_FOUND", "Không tìm thấy gói bảo dưỡng."));
        return modelPrices.findByMaintenancePackageIdOrderByModelCodeAsc(packageId);
    }

    @Transactional
    public void deleteMaintenanceModelPrice(UUID packageId, String modelCode) {
        String normalizedModel = VehicleModelCodes.normalize(modelCode);
        String lookupModel = normalizedModel == null ? modelCode : normalizedModel;
        List<MaintenancePackageModelPrice> matches = modelPrices
                .findByMaintenancePackageIdInAndModelCodeIgnoreCase(List.of(packageId), lookupModel);
        if (matches.isEmpty()) {
            fail(HttpStatus.NOT_FOUND, "PACKAGE_MODEL_PRICE_NOT_FOUND", "Không tìm thấy giá gói theo model.");
        }
        modelPrices.deleteAll(matches);
    }

    @Transactional(readOnly = true)
    public List<InspectionPackage> listInspectionPackages() {
        return inspectionPackages.findAllByOrderByCodeAsc();
    }

    @Transactional(readOnly = true)
    public List<InspectionGroup> listInspectionGroups() {
        return inspectionGroups.findAllByOrderBySortOrderAscCodeAsc();
    }

    @Transactional
    public InspectionPackage saveInspectionPackage(
            String code, AdminMasterDataRequests.InspectionPackageRequest request) {
        require(request != null, HttpStatus.BAD_REQUEST, "INSPECTION_PACKAGE_REQUIRED",
                "Thông tin gói kiểm tra là bắt buộc.");
        String normalizedCode = requiredText(request.code(), 32, "INSPECTION_PACKAGE_CODE_REQUIRED",
                "Mã gói là bắt buộc.").toUpperCase(Locale.ROOT);
        if (code != null && !normalizedCode.equalsIgnoreCase(code)) {
            fail(HttpStatus.BAD_REQUEST, "INSPECTION_PACKAGE_CODE_IMMUTABLE",
                    "Không được đổi mã gói qua endpoint cập nhật.");
        }
        InspectionPackage item = inspectionPackages.findById(normalizedCode).orElseGet(InspectionPackage::new);
        if (code == null && inspectionPackages.existsById(normalizedCode)) {
            fail(HttpStatus.CONFLICT, "INSPECTION_PACKAGE_EXISTS", "Mã gói kiểm tra đã tồn tại.");
        }
        String selectionMode = normalize(request.selectionMode());
        require(Set.of("ALL", "SELECT").contains(selectionMode), HttpStatus.BAD_REQUEST,
                "INSPECTION_SELECTION_MODE_INVALID", "selectionMode chỉ được là ALL hoặc SELECT.");
        validateNonNegative(request.basePrice(), "INSPECTION_PRICE_INVALID", "Giá gói không hợp lệ.");
        validateNonNegative(request.extraSystemPrice(), "INSPECTION_PRICE_INVALID",
                "Phụ phí hệ thống không hợp lệ.");
        validateNonNegative(request.repairDiscountPercent(), "INSPECTION_DISCOUNT_INVALID",
                "Tỷ lệ giảm không hợp lệ.");
        require(request.repairDiscountPercent().compareTo(new BigDecimal("100")) <= 0,
                HttpStatus.BAD_REQUEST, "INSPECTION_DISCOUNT_INVALID", "Tỷ lệ giảm không được quá 100%.");
        List<String> included = normalizeTags(request.includedSystemCodes());
        if (included.stream().anyMatch(group -> !inspectionGroups.existsById(group))) {
            fail(HttpStatus.UNPROCESSABLE_ENTITY, "INSPECTION_GROUP_INVALID",
                    "Danh sách hệ thống bao gồm nhóm không tồn tại.");
        }
        if (request.activeFrom() != null && request.activeTo() != null
                && request.activeTo().isBefore(request.activeFrom())) {
            fail(HttpStatus.BAD_REQUEST, "INSPECTION_PACKAGE_PERIOD_INVALID",
                    "Ngày kết thúc không được trước ngày bắt đầu.");
        }
        item.setCode(normalizedCode);
        item.setName(requiredText(request.name(), 128, "INSPECTION_PACKAGE_NAME_REQUIRED",
                "Tên gói là bắt buộc."));
        item.setSummary(requiredText(request.summary(), 1000, "INSPECTION_PACKAGE_SUMMARY_REQUIRED",
                "Mô tả gói là bắt buộc."));
        item.setSelectionMode(selectionMode);
        item.setMinSystems(request.minSystems());
        item.setIncludedSystems(request.includedSystems());
        item.setBasePrice(request.basePrice());
        item.setExtraSystemPrice(request.extraSystemPrice());
        item.setRepairDiscountPercent(request.repairDiscountPercent());
        item.setDurationMinutes(request.durationMinutes());
        item.setIncludedSystemCodes(included);
        item.setActive(request.active() == null || request.active());
        item.setActiveFrom(request.activeFrom());
        item.setActiveTo(request.activeTo());
        return inspectionPackages.save(item);
    }

    @Transactional
    public InspectionPackage setInspectionPackageActive(String code, boolean active) {
        InspectionPackage item = inspectionPackages.findById(normalize(code))
                .orElseThrow(() -> missing("INSPECTION_PACKAGE_NOT_FOUND", "Không tìm thấy gói kiểm tra."));
        item.setActive(active);
        return inspectionPackages.save(item);
    }

    @Transactional
    public InspectionPackage setInspectionDiscount(
            String code, AdminMasterDataRequests.InspectionDiscountRequest request) {
        InspectionPackage item = inspectionPackages.findById(normalize(code))
                .orElseThrow(() -> missing("INSPECTION_PACKAGE_NOT_FOUND", "Không tìm thấy gói kiểm tra."));
        validateNonNegative(request == null ? null : request.repairDiscountPercent(),
                "INSPECTION_DISCOUNT_INVALID", "Tỷ lệ giảm không hợp lệ.");
        require(request.repairDiscountPercent().compareTo(new BigDecimal("100")) <= 0,
                HttpStatus.BAD_REQUEST, "INSPECTION_DISCOUNT_INVALID", "Tỷ lệ giảm không được quá 100%.");
        item.setRepairDiscountPercent(request.repairDiscountPercent());
        return inspectionPackages.save(item);
    }

    @Transactional
    public InspectionGroup saveInspectionGroup(String code, AdminMasterDataRequests.InspectionGroupRequest request) {
        require(request != null, HttpStatus.BAD_REQUEST, "INSPECTION_GROUP_REQUIRED",
                "Thông tin nhóm kiểm tra là bắt buộc.");
        String normalizedCode = requiredText(request.code(), 32, "INSPECTION_GROUP_CODE_REQUIRED",
                "Mã nhóm là bắt buộc.").toUpperCase(Locale.ROOT);
        if (code != null && !normalizedCode.equalsIgnoreCase(code)) {
            fail(HttpStatus.BAD_REQUEST, "INSPECTION_GROUP_CODE_IMMUTABLE",
                    "Không được đổi mã nhóm qua endpoint cập nhật.");
        }
        InspectionGroup item = inspectionGroups.findById(normalizedCode).orElseGet(InspectionGroup::new);
        if (code == null && inspectionGroups.existsById(normalizedCode)) {
            fail(HttpStatus.CONFLICT, "INSPECTION_GROUP_EXISTS", "Mã nhóm kiểm tra đã tồn tại.");
        }
        item.setCode(normalizedCode);
        item.setName(requiredText(request.name(), 128, "INSPECTION_GROUP_NAME_REQUIRED",
                "Tên nhóm là bắt buộc."));
        item.setSummary(requiredText(request.summary(), 500, "INSPECTION_GROUP_SUMMARY_REQUIRED",
                "Mô tả nhóm là bắt buộc."));
        item.setItems(writeJson(request.items() == null ? List.of() : request.items()));
        item.setSortOrder(request.sortOrder());
        item.setActive(request.active() == null || request.active());
        return inspectionGroups.save(item);
    }

    @Transactional
    public InspectionGroup setInspectionGroupActive(String code, boolean active) {
        InspectionGroup item = inspectionGroups.findById(normalize(code))
                .orElseThrow(() -> missing("INSPECTION_GROUP_NOT_FOUND", "Không tìm thấy nhóm kiểm tra."));
        item.setActive(active);
        return inspectionGroups.save(item);
    }

    @Transactional(readOnly = true)
    public List<WarrantyPolicy> listWarrantyPolicies() {
        return warrantyPolicies.findAll().stream()
                .sorted(Comparator.comparing(WarrantyPolicy::getModelCode, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @Transactional
    public WarrantyPolicy saveWarrantyPolicy(String code, AdminMasterDataRequests.WarrantyPolicyRequest request) {
        require(request != null, HttpStatus.BAD_REQUEST, "WARRANTY_POLICY_REQUIRED",
                "Thông tin chính sách bảo hành là bắt buộc.");
        String policyCode = requiredText(request.policyCode(), 64, "WARRANTY_POLICY_CODE_REQUIRED",
                "Mã chính sách là bắt buộc.").toUpperCase(Locale.ROOT);
        if (code != null && !policyCode.equalsIgnoreCase(code)) {
            fail(HttpStatus.BAD_REQUEST, "WARRANTY_POLICY_CODE_IMMUTABLE",
                    "Không được đổi mã chính sách qua endpoint cập nhật.");
        }
        String modelCode = VehicleModelCodes.normalize(requiredText(request.modelCode(), 64,
                "WARRANTY_MODEL_CODE_REQUIRED", "Model code là bắt buộc."));
        WarrantyPolicy item = warrantyPolicies.findById(policyCode).orElseGet(WarrantyPolicy::new);
        if (code == null && warrantyPolicies.existsById(policyCode)) {
            fail(HttpStatus.CONFLICT, "WARRANTY_POLICY_EXISTS", "Mã chính sách đã tồn tại.");
        }
        warrantyPolicies.findByModelCodeIgnoreCase(modelCode)
                .filter(existing -> !existing.getPolicyCode().equalsIgnoreCase(policyCode))
                .ifPresent(existing -> fail(HttpStatus.CONFLICT, "WARRANTY_MODEL_POLICY_EXISTS",
                        "Model đã có chính sách bảo hành."));
        item.setPolicyCode(policyCode);
        item.setModelCode(modelCode);
        item.setWarrantyMonths(request.warrantyMonths());
        item.setWarrantyKmLimit(request.warrantyKmLimit());
        item.setActive(request.active() == null || request.active());
        OffsetDateTime now = OffsetDateTime.now();
        if (item.getCreatedAt() == null) {
            item.setCreatedAt(now);
        }
        item.setUpdatedAt(now);
        return warrantyPolicies.save(item);
    }

    @Transactional
    public WarrantyPolicy setWarrantyPolicyActive(String code, boolean active) {
        WarrantyPolicy item = warrantyPolicies.findById(normalize(code))
                .orElseThrow(() -> missing("WARRANTY_POLICY_NOT_FOUND", "Không tìm thấy chính sách bảo hành."));
        item.setActive(active);
        item.setUpdatedAt(OffsetDateTime.now());
        return warrantyPolicies.save(item);
    }

    @Transactional(readOnly = true)
    public List<RecallCampaignEntity> listRecallCampaigns() {
        return recallCampaigns.findAll().stream()
                .sorted(Comparator.comparing(RecallCampaignEntity::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    @Transactional
    public RecallCampaignEntity saveRecallCampaign(
            UUID id, AdminMasterDataRequests.RecallCampaignRequest request) {
        require(request != null, HttpStatus.BAD_REQUEST, "RECALL_CAMPAIGN_REQUIRED",
                "Thông tin chiến dịch triệu hồi là bắt buộc.");
        RecallCampaignEntity item = id == null ? new RecallCampaignEntity() : recallCampaigns.findById(id)
                .orElseThrow(() -> missing("RECALL_CAMPAIGN_NOT_FOUND", "Không tìm thấy chiến dịch triệu hồi."));
        String code = requiredText(request.campaignCode(), 64, "RECALL_CAMPAIGN_CODE_REQUIRED",
                "Mã chiến dịch là bắt buộc.");
        recallCampaigns.findAll().stream()
                .filter(existing -> !Objects.equals(existing.getId(), id))
                .filter(existing -> existing.getCampaignCode().equalsIgnoreCase(code))
                .findAny().ifPresent(existing ->
                        fail(HttpStatus.CONFLICT, "RECALL_CAMPAIGN_CODE_EXISTS", "Mã chiến dịch đã tồn tại."));
        String status = normalize(request.status());
        require(RECALL_STATUSES.contains(status), HttpStatus.BAD_REQUEST, "RECALL_CAMPAIGN_STATUS_INVALID",
                "Trạng thái chiến dịch không hợp lệ.");
        String remedy = request.remedyType() == null ? null : normalize(request.remedyType());
        require(remedy == null || REMEDY_TYPES.contains(remedy), HttpStatus.BAD_REQUEST,
                "RECALL_REMEDY_INVALID", "Loại phương án triệu hồi không hợp lệ.");
        if (request.laborHours() != null) {
            validateNonNegative(request.laborHours(), "RECALL_LABOR_HOURS_INVALID",
                    "Giờ công chiến dịch không hợp lệ.");
        }
        item.setCampaignCode(code);
        item.setTitle(requiredText(request.title(), 255, "RECALL_CAMPAIGN_TITLE_REQUIRED",
                "Tên chiến dịch là bắt buộc."));
        item.setDescription(request.description());
        item.setDefaultTaskName(requiredText(request.defaultTaskName(), 255, "RECALL_TASK_REQUIRED",
                "Tên công việc triệu hồi là bắt buộc."));
        item.setStatus(status);
        item.setRemedyType(remedy);
        item.setRequiredPartCode(trimToNull(request.requiredPartCode()));
        item.setLaborHours(request.laborHours());
        item.setIssuedAt(request.issuedAt());
        if (item.getCreatedAt() == null) {
            item.setCreatedAt(OffsetDateTime.now());
        }
        return recallCampaigns.save(item);
    }

    @Transactional(readOnly = true)
    public List<RecallCampaignVin> listRecallVins(UUID campaignId) {
        requireRecallCampaign(campaignId);
        return recallVins.findByCampaignId(campaignId);
    }

    @Transactional
    public RecallCampaignVin addRecallVin(UUID campaignId, AdminMasterDataRequests.RecallVinRequest request) {
        requireRecallCampaign(campaignId);
        String vin = normalizeVin(request == null ? null : request.vin());
        require(vin.matches("[A-HJ-NPR-Z0-9]{17}"), HttpStatus.BAD_REQUEST,
                "INVALID_VIN_FORMAT", "VIN phải gồm đúng 17 ký tự hợp lệ.");
        if (recallVins.findByCampaignIdAndVinIgnoreCase(campaignId, vin).isPresent()) {
            fail(HttpStatus.CONFLICT, "RECALL_VIN_EXISTS", "VIN đã nằm trong chiến dịch này.");
        }
        RecallCampaignVin item = new RecallCampaignVin();
        item.setCampaignId(campaignId);
        item.setVin(vin);
        item.setCompletionStatus("NOT_STARTED");
        return recallVins.save(item);
    }

    @Transactional
    public RecallCampaignVin updateRecallVin(
            UUID campaignId, UUID vinId, AdminMasterDataRequests.RecallVinUpdateRequest request) {
        requireRecallCampaign(campaignId);
        RecallCampaignVin item = recallVins.findById(vinId)
                .filter(row -> row.getCampaignId().equals(campaignId))
                .orElseThrow(() -> missing("RECALL_VIN_NOT_FOUND", "Không tìm thấy VIN trong chiến dịch."));
        String vin = normalizeVin(request == null ? null : request.vin());
        require(vin.matches("[A-HJ-NPR-Z0-9]{17}"), HttpStatus.BAD_REQUEST,
                "INVALID_VIN_FORMAT", "VIN phải gồm đúng 17 ký tự hợp lệ.");
        if (!vin.equals(item.getVin()) && jobCards.existsByRecallCampaignVinId(vinId)) {
            fail(HttpStatus.CONFLICT, "RECALL_VIN_LINKED_TO_JOB_CARD",
                    "Không thể đổi VIN đã liên kết với Job Card.");
        }
        recallVins.findByCampaignIdAndVinIgnoreCase(campaignId, vin)
                .filter(existing -> !existing.getId().equals(vinId))
                .ifPresent(existing -> fail(HttpStatus.CONFLICT, "RECALL_VIN_EXISTS",
                        "VIN đã nằm trong chiến dịch này."));
        item.setVin(vin);
        if (request.invited() != null) {
            item.setInvited(request.invited());
            item.setInvitedAt(request.invited() ? OffsetDateTime.now() : null);
        }
        if (request.resolved() != null) {
            item.setResolved(request.resolved());
        }
        if (request.completionStatus() != null && !request.completionStatus().isBlank()) {
            item.setCompletionStatus(normalize(request.completionStatus()));
            if ("COMPLETED".equals(item.getCompletionStatus())) {
                item.setResolved(true);
                item.setCompletedAt(item.getCompletedAt() == null ? OffsetDateTime.now() : item.getCompletedAt());
            }
        }
        return recallVins.save(item);
    }

    @Transactional
    public void removeRecallVin(UUID campaignId, UUID vinId) {
        requireRecallCampaign(campaignId);
        RecallCampaignVin item = recallVins.findById(vinId)
                .filter(row -> row.getCampaignId().equals(campaignId))
                .orElseThrow(() -> missing("RECALL_VIN_NOT_FOUND", "Không tìm thấy VIN trong chiến dịch."));
        if (jobCards.existsByRecallCampaignVinId(vinId)) {
            fail(HttpStatus.CONFLICT, "RECALL_VIN_LINKED_TO_JOB_CARD",
                    "Không thể xóa VIN đã liên kết với Job Card.");
        }
        recallVins.delete(item);
    }

    private RecallCampaignEntity requireRecallCampaign(UUID id) {
        return recallCampaigns.findById(id)
                .orElseThrow(() -> missing("RECALL_CAMPAIGN_NOT_FOUND", "Không tìm thấy chiến dịch triệu hồi."));
    }

    private List<String> normalizeTags(List<String> values) {
        if (values == null) {
            return new ArrayList<>();
        }
        LinkedHashSet<String> tags = new LinkedHashSet<>();
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                tags.add(value.trim().toUpperCase(Locale.ROOT));
            }
        }
        return new ArrayList<>(tags);
    }

    private String normalizeVin(String value) {
        return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_JSON_VALUE",
                    "Không thể ghi dữ liệu danh mục.", exception);
        }
    }

    private String requiredText(String value, int maxLength, String code, String message) {
        if (value == null || value.isBlank() || value.trim().length() > maxLength) {
            fail(HttpStatus.BAD_REQUEST, code, message);
        }
        return value.trim();
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
    }

    private void validateNonNegative(BigDecimal value, String code, String message) {
        require(value != null && value.signum() >= 0, HttpStatus.BAD_REQUEST, code, message);
    }

    private void require(boolean valid, HttpStatus status, String code, String message) {
        if (!valid) {
            fail(status, code, message);
        }
    }

    private void fail(HttpStatus status, String code, String message) {
        throw new BusinessException(status, code, message);
    }

    private BusinessException missing(String code, String message) {
        return new BusinessException(HttpStatus.NOT_FOUND, code, message);
    }
}
