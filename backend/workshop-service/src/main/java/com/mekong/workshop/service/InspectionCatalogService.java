package com.mekong.workshop.service;

import com.mekong.workshop.dto.InspectionPackageQuoteRequest;
import com.mekong.workshop.dto.InspectionPackageQuoteResponse;
import com.mekong.workshop.entity.InspectionGroup;
import com.mekong.workshop.entity.InspectionPackage;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.InspectionGroupRepository;
import com.mekong.workshop.repository.InspectionPackageRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class InspectionCatalogService {
    private static final Set<String> RESOLUTIONS = Set.of("PENDING", "INSPECTION_ONLY", "REPAIR");

    private final InspectionPackageRepository packageRepository;
    private final InspectionGroupRepository groupRepository;

    public InspectionCatalogService(
            InspectionPackageRepository packageRepository,
            InspectionGroupRepository groupRepository) {
        this.packageRepository = packageRepository;
        this.groupRepository = groupRepository;
    }

    @Transactional(readOnly = true)
    public List<InspectionPackage> listPackages() {
        LocalDate today = LocalDate.now();
        return packageRepository.findByActiveTrueOrderByCodeAsc().stream()
                .filter(item -> item.getActiveFrom() == null || !item.getActiveFrom().isAfter(today))
                .filter(item -> item.getActiveTo() == null || !item.getActiveTo().isBefore(today))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InspectionGroup> listGroups() {
        return groupRepository.findByActiveTrueOrderBySortOrderAscCodeAsc();
    }

    @Transactional(readOnly = true)
    public InspectionPackageQuoteResponse quote(String code, InspectionPackageQuoteRequest request) {
        InspectionPackage inspectionPackage = packageRepository.findByCodeIgnoreCaseAndActiveTrue(
                        normalize(code))
                .filter(item -> item.getActiveFrom() == null || !item.getActiveFrom().isAfter(LocalDate.now()))
                .filter(item -> item.getActiveTo() == null || !item.getActiveTo().isBefore(LocalDate.now()))
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "INSPECTION_PACKAGE_NOT_FOUND",
                        "Không tìm thấy gói kiểm tra đang hoạt động."));
        if (request == null || request.systemCodes() == null || request.systemCodes().isEmpty()) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_SYSTEMS_REQUIRED",
                    "Cần chọn ít nhất một hệ thống kiểm tra.");
        }

        List<String> selected = request.systemCodes().stream().map(this::normalize).toList();
        Set<String> selectedCodes = new LinkedHashSet<>(selected);
        if (selectedCodes.size() != selected.size()) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_SYSTEM_DUPLICATE",
                    "Không được chọn trùng hệ thống kiểm tra.");
        }
        Set<String> activeCodes = groupRepository.findByActiveTrueOrderBySortOrderAscCodeAsc().stream()
                .map(InspectionGroup::getCode)
                .collect(java.util.stream.Collectors.toSet());
        if (!activeCodes.containsAll(selectedCodes)) {
            throw business(HttpStatus.UNPROCESSABLE_ENTITY, "INSPECTION_SYSTEM_INVALID",
                    "Danh sách có hệ thống kiểm tra không tồn tại hoặc đã ngừng hoạt động.");
        }
        if ("ALL".equals(inspectionPackage.getSelectionMode())
                && !selectedCodes.equals(activeCodes)) {
            throw business(HttpStatus.UNPROCESSABLE_ENTITY, "INSPECTION_SYSTEMS_INCOMPLETE",
                    "Gói kiểm tra tổng quát yêu cầu chọn đủ tất cả hệ thống đang hoạt động.");
        }
        if (selectedCodes.size() < inspectionPackage.getMinSystems()) {
            throw business(HttpStatus.UNPROCESSABLE_ENTITY, "INSPECTION_SYSTEMS_INSUFFICIENT",
                    "Số hệ thống được chọn chưa đạt mức tối thiểu của gói.");
        }

        String resolution = request.resolution() == null || request.resolution().isBlank()
                ? "PENDING" : normalize(request.resolution());
        if (!RESOLUTIONS.contains(resolution)) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_RESOLUTION_INVALID",
                    "resolution chỉ được là PENDING, INSPECTION_ONLY hoặc REPAIR.");
        }
        BigDecimal base = inspectionPackage.getBasePrice().setScale(2, RoundingMode.HALF_UP);
        int extraSystemCount = Math.max(0, selectedCodes.size() - inspectionPackage.getIncludedSystems());
        BigDecimal extra = inspectionPackage.getExtraSystemPrice()
                .multiply(BigDecimal.valueOf(extraSystemCount))
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal subtotal = base.add(extra).setScale(2, RoundingMode.HALF_UP);
        BigDecimal discount = "REPAIR".equals(resolution)
                ? subtotal.multiply(inspectionPackage.getRepairDiscountPercent())
                        .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal payable = subtotal.subtract(discount).setScale(2, RoundingMode.HALF_UP);
        return new InspectionPackageQuoteResponse(
                inspectionPackage.getCode(), selectedCodes.size(), base, extra, discount, payable,
                "Giảm " + inspectionPackage.getRepairDiscountPercent().stripTrailingZeros().toPlainString()
                        + "% phí kiểm tra khi resolution=REPAIR.");
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
    }

    private BusinessException business(HttpStatus status, String code, String message) {
        return new BusinessException(status, code, message);
    }
}
