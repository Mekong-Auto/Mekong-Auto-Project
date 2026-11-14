package com.mekong.parts.service.impl;

import com.mekong.parts.common.exception.PartReservationConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartPreviewItemDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.dto.PartReservationConflictResponseDTO;
import com.mekong.parts.dto.PartReservationItemRequestDTO;
import com.mekong.parts.dto.PartReservationItemResponseDTO;
import com.mekong.parts.dto.PartReservationReleaseItemDTO;
import com.mekong.parts.dto.PartReservationReleaseRequestDTO;
import com.mekong.parts.dto.PartReservationReleaseResponseDTO;
import com.mekong.parts.dto.PartReservationRequestDTO;
import com.mekong.parts.dto.PartReservationResponseDTO;
import com.mekong.parts.dto.PartReservationShortageDTO;
import com.mekong.parts.dto.PartReservationStatus;
import com.mekong.parts.entity.JobCardPart;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartReservation;
import com.mekong.parts.entity.PartReservationItem;
import com.mekong.parts.repository.JobCardPartRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartReservationItemRepository;
import com.mekong.parts.repository.PartReservationRepository;
import com.mekong.parts.service.JobCardOutboundService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Hiện thực hóa nghiệp vụ tra cứu, xem trước cấp phát, giữ chỗ và giải phóng phụ tùng cho Lệnh sửa chữa (Workshop Stock Outbound & Reservation).
 */
@Service
@Transactional(readOnly = true)
public class JobCardOutboundServiceImpl implements JobCardOutboundService {

    private final JobCardPartRepository jobCardPartRepository;
    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;
    private final PartReservationRepository partReservationRepository;
    private final PartReservationItemRepository partReservationItemRepository;

    public JobCardOutboundServiceImpl(JobCardPartRepository jobCardPartRepository,
                                     PartRepository partRepository,
                                     PartInventoryRepository partInventoryRepository) {
        this(jobCardPartRepository, partRepository, partInventoryRepository, null, null);
    }

    @Autowired
    public JobCardOutboundServiceImpl(JobCardPartRepository jobCardPartRepository,
                                     PartRepository partRepository,
                                     PartInventoryRepository partInventoryRepository,
                                     PartReservationRepository partReservationRepository,
                                     PartReservationItemRepository partReservationItemRepository) {
        this.jobCardPartRepository = jobCardPartRepository;
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
        this.partReservationRepository = partReservationRepository;
        this.partReservationItemRepository = partReservationItemRepository;
    }

    @Override
    public List<JobCardPartResponseDTO> getJobCardParts(UUID jobCardId) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("jobCardId không được để trống");
        }

        List<JobCardPart> items = jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId);
        if (items.isEmpty()) {
            return Collections.emptyList();
        }

        List<UUID> partIds = items.stream()
                .map(JobCardPart::getPartId)
                .distinct()
                .collect(Collectors.toList());

        Map<UUID, Part> partMap = partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));

        return items.stream().map(item -> {
            Part part = partMap.get(item.getPartId());
            String partNumber = (part != null) ? part.getPartNumber() : null;
            String partName = (part != null) ? part.getPartName() : null;
            String unit = (part != null) ? part.getUnit() : null;

            BigDecimal totalAmount = BigDecimal.ZERO;
            if (item.getUnitPrice() != null && item.getQuantityRequested() != null) {
                totalAmount = item.getUnitPrice().multiply(BigDecimal.valueOf(item.getQuantityRequested()));
            }

            return JobCardPartResponseDTO.builder()
                    .itemId(item.getItemId())
                    .jobCardId(item.getJobCardId())
                    .partId(item.getPartId())
                    .partNumber(partNumber)
                    .partName(partName)
                    .unit(unit)
                    .quantityRequested(item.getQuantityRequested())
                    .quantityIssued(item.getQuantityIssued())
                    .unitPrice(item.getUnitPrice())
                    .totalAmount(totalAmount)
                    .status(item.getStatus())
                    .issuedBy(item.getIssuedBy())
                    .issuedAt(item.getIssuedAt())
                    .build();
        }).collect(Collectors.toList());
    }

    @Override
    public JobCardOutboundPreviewDTO previewOutbound(UUID jobCardId) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("jobCardId không được để trống");
        }

        List<JobCardPart> items = jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId);
        if (items.isEmpty()) {
            return JobCardOutboundPreviewDTO.builder()
                    .jobCardId(jobCardId)
                    .totalItems(0)
                    .eligibleItemsCount(0)
                    .sufficientItemsCount(0)
                    .insufficientItemsCount(0)
                    .completedItemsCount(0)
                    .allSufficient(true)
                    .canProceedToIssue(false)
                    .items(Collections.emptyList())
                    .previewAt(LocalDateTime.now())
                    .note("Lệnh sửa chữa này hiện chưa có phụ tùng/vật tư nào được đăng ký")
                    .build();
        }

        List<UUID> partIds = items.stream()
                .map(JobCardPart::getPartId)
                .distinct()
                .collect(Collectors.toList());

        Map<UUID, Part> partMap = partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));

        Map<UUID, PartInventory> inventoryMap = partInventoryRepository.findByPartIdIn(partIds).stream()
                .collect(Collectors.toMap(PartInventory::getPartId, inv -> inv));

        List<JobCardPartPreviewItemDTO> previewItems = new ArrayList<>();
        int eligibleItemsCount = 0;
        int sufficientItemsCount = 0;
        int insufficientItemsCount = 0;
        int completedItemsCount = 0;

        for (JobCardPart item : items) {
            Part part = partMap.get(item.getPartId());
            PartInventory inventory = inventoryMap.get(item.getPartId());

            String partNumber = (part != null) ? part.getPartNumber() : "N/A";
            String partName = (part != null) ? part.getPartName() : "N/A";
            String unit = (part != null) ? part.getUnit() : "Cái";

            int requested = item.getQuantityRequested() != null ? item.getQuantityRequested() : 0;
            int issued = item.getQuantityIssued() != null ? item.getQuantityIssued() : 0;
            int remaining = Math.max(0, requested - issued);

            int onHand = (inventory != null && inventory.getQuantityOnHand() != null) ? inventory.getQuantityOnHand() : 0;
            int reserved = (inventory != null && inventory.getQuantityReserved() != null) ? inventory.getQuantityReserved() : 0;
            int available = 0;
            if (inventory != null) {
                if (inventory.getQuantityAvailable() != null) {
                    available = Math.max(0, inventory.getQuantityAvailable());
                } else {
                    available = Math.max(0, onHand - reserved);
                }
            }

            JobCardPartStatus status = item.getStatus();
            String fulfillmentStatus;
            int shortage = 0;
            boolean canFulfill = false;
            String message;

            if (remaining == 0 || status == JobCardPartStatus.ISSUED) {
                fulfillmentStatus = "ALREADY_COMPLETED";
                completedItemsCount++;
                canFulfill = false;
                shortage = 0;
                message = "Phụ tùng đã được cấp phát đầy đủ (" + issued + "/" + requested + " " + unit + ")";
            } else if (status != JobCardPartStatus.APPROVED && status != JobCardPartStatus.RESERVED && status != JobCardPartStatus.OUT_OF_STOCK) {
                fulfillmentStatus = "NOT_ALLOWED_STATUS";
                canFulfill = false;
                shortage = 0;
                message = "Trạng thái '" + status + "' chưa được phép cấp phát (cần phê duyệt sang APPROVED hoặc RESERVED)";
            } else {
                eligibleItemsCount++;
                if (available >= remaining) {
                    fulfillmentStatus = "SUFFICIENT_STOCK";
                    sufficientItemsCount++;
                    canFulfill = true;
                    shortage = 0;
                    message = "Đủ tồn kho khả dụng để cấp phát (khả dụng: " + available + ", cần: " + remaining + " " + unit + ")";
                } else {
                    fulfillmentStatus = "INSUFFICIENT_STOCK";
                    insufficientItemsCount++;
                    canFulfill = false;
                    shortage = remaining - available;
                    message = "Thiếu " + shortage + " " + unit + " trong kho (khả dụng: " + available + ", cần: " + remaining + ")";
                }
            }

            JobCardPartPreviewItemDTO previewItem = JobCardPartPreviewItemDTO.builder()
                    .itemId(item.getItemId())
                    .jobCardId(item.getJobCardId())
                    .partId(item.getPartId())
                    .partNumber(partNumber)
                    .partName(partName)
                    .unit(unit)
                    .unitPrice(item.getUnitPrice())
                    .quantityRequested(requested)
                    .quantityIssued(issued)
                    .quantityRemaining(remaining)
                    .quantityOnHand(onHand)
                    .quantityReserved(reserved)
                    .quantityAvailable(available)
                    .status(status)
                    .fulfillmentStatus(fulfillmentStatus)
                    .shortageQuantity(shortage)
                    .canFulfill(canFulfill)
                    .message(message)
                    .build();

            previewItems.add(previewItem);
        }

        boolean allSufficient = (insufficientItemsCount == 0);
        boolean canProceedToIssue = (eligibleItemsCount > 0 && sufficientItemsCount > 0);

        String note = "Lưu ý: Kết quả xem trước phản ánh tồn kho tại thời điểm kiểm tra, không đảm bảo số lượng sẽ còn khi thực hiện xuất kho chính thức.";

        return JobCardOutboundPreviewDTO.builder()
                .jobCardId(jobCardId)
                .totalItems(items.size())
                .eligibleItemsCount(eligibleItemsCount)
                .sufficientItemsCount(sufficientItemsCount)
                .insufficientItemsCount(insufficientItemsCount)
                .completedItemsCount(completedItemsCount)
                .allSufficient(allSufficient)
                .canProceedToIssue(canProceedToIssue)
                .items(previewItems)
                .previewAt(LocalDateTime.now())
                .note(note)
                .build();
    }

    @Override
    @Transactional
    public PartReservationResponseDTO reserveJobCardParts(UUID jobCardId, PartReservationRequestDTO request) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("jobCardId không được để trống");
        }
        if (request == null) {
            throw new IllegalArgumentException("Dữ liệu yêu cầu giữ chỗ (request body) không được để trống");
        }
        if (request.getQuotationId() == null) {
            throw new IllegalArgumentException("quotationId không được để trống");
        }
        if (request.getQuotationVersion() == null || request.getQuotationVersion() < 1) {
            throw new IllegalArgumentException("quotationVersion phải là số nguyên dương >= 1");
        }
        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách phụ tùng cần giữ chỗ không được để trống");
        }

        UUID quotationId = request.getQuotationId();
        Integer quotationVersion = request.getQuotationVersion();

        // 1. Gom nhóm (aggregate) các items theo partNumber để tránh trùng dòng
        Map<String, Integer> aggregatedQuantities = new LinkedHashMap<>();
        for (PartReservationItemRequestDTO item : request.getItems()) {
            if (item.getPartNumber() == null || item.getPartNumber().trim().isEmpty()) {
                throw new IllegalArgumentException("Mã phụ tùng (partNumber) không được để trống");
            }
            if (item.getQuantity() == null || item.getQuantity() <= 0) {
                throw new IllegalArgumentException("Số lượng giữ chỗ của mã '" + item.getPartNumber() + "' phải > 0");
            }
            String pNum = item.getPartNumber().trim();
            aggregatedQuantities.put(pNum, aggregatedQuantities.getOrDefault(pNum, 0) + item.getQuantity());
        }

        // 2. Kiểm tra Idempotent: Nếu cùng (quotationId, quotationVersion) đã tồn tại -> kiểm tra trạng thái và payload
        Optional<PartReservation> existingSameVersion = partReservationRepository
                .findByQuotationIdAndQuotationVersion(quotationId, quotationVersion);
        if (existingSameVersion.isPresent()) {
            PartReservation res = existingSameVersion.get();
            if (res.getStatus() == PartReservationStatus.ACTIVE) {
                List<PartReservationItem> existingItems = partReservationItemRepository.findByReservationReservationId(res.getReservationId());
                Map<String, Integer> existingItemMap = existingItems.stream()
                        .collect(Collectors.toMap(PartReservationItem::getPartNumber, PartReservationItem::getQuantityReserved));
                if (!existingItemMap.equals(aggregatedQuantities)) {
                    throw new PartReservationConflictException(
                            "Yêu cầu giữ chỗ cho Báo giá này ở phiên bản " + quotationVersion +
                            " đã được ghi nhận với danh sách phụ tùng khác. Không thể thay đổi payload khi giữ nguyên phiên bản báo giá.");
                }
                return buildReservationResponse(res);
            } else {
                throw new PartReservationConflictException(
                        "Phiếu giữ chỗ cho Báo giá này ở phiên bản " + quotationVersion +
                        " đã ở trạng thái " + res.getStatus() +
                        ". Không thể giữ chỗ lại cho phiên bản đã kết thúc vòng đời. Vui lòng tăng quotationVersion.");
            }
        }

        // 3. Kiểm tra nếu Job Card đã có reservation ACTIVE thuộc Báo giá khác
        List<PartReservation> activeForJobCard = partReservationRepository
                .findByJobCardIdAndStatus(jobCardId, PartReservationStatus.ACTIVE);
        for (PartReservation oldRes : activeForJobCard) {
            if (!oldRes.getQuotationId().equals(quotationId)) {
                throw new PartReservationConflictException(
                        "Lệnh sửa chữa này đã tồn tại giữ chỗ (ACTIVE) thuộc Báo giá khác (" + oldRes.getQuotationId() +
                        "). Vui lòng hủy/giải phóng (Release) trước khi giữ chỗ cho báo giá mới.");
            }
        }

        // 4. Tìm reservation ACTIVE hiện tại của Báo giá này để chuẩn bị Atomic Replacement
        List<PartReservation> activeForQuotation = partReservationRepository
                .findByQuotationIdAndStatus(quotationId, PartReservationStatus.ACTIVE);
        PartReservation activeOldRes = null;
        if (!activeForQuotation.isEmpty()) {
            activeOldRes = activeForQuotation.get(0);
            if (quotationVersion < activeOldRes.getQuotationVersion()) {
                throw new PartReservationConflictException(
                        "Không thể thay thế giữ chỗ vì phiên bản yêu cầu (" + quotationVersion +
                        ") cũ hơn phiên bản đang hoạt động (" + activeOldRes.getQuotationVersion() + ").");
            }
        } else {
            // Không có ACTIVE reservation, nhưng kiểm tra xem có phiên bản lịch sử nào lớn hơn hoặc bằng không (Late-arriving older version)
            List<PartReservation> allForQuotation = partReservationRepository
                    .findByQuotationIdOrderByQuotationVersionDesc(quotationId);
            if (!allForQuotation.isEmpty()) {
                PartReservation latestHistorical = allForQuotation.get(0);
                if (quotationVersion <= latestHistorical.getQuotationVersion()) {
                    throw new PartReservationConflictException(
                            "Phiên bản báo giá " + quotationVersion +
                            " không hợp lệ vì đã tồn tại phiên bản " + latestHistorical.getQuotationVersion() +
                            " (" + latestHistorical.getStatus() + "). Yêu cầu bị từ chối để tránh ghi đè lịch sử.");
                }
            }
        }

        // 5. Kiểm tra xuất kho một phần (Partial Issue) đối với reservation cũ trước khi thay thế
        Map<String, Integer> oldQuantities = new LinkedHashMap<>();
        if (activeOldRes != null) {
            List<PartReservationItem> oldItems = partReservationItemRepository
                    .findByReservationReservationId(activeOldRes.getReservationId());
            boolean hasPartialIssue = oldItems.stream()
                    .anyMatch(it -> it.getQuantityIssued() != null && it.getQuantityIssued() > 0);
            if (hasPartialIssue) {
                throw new PartReservationConflictException(
                        "Phiếu giữ chỗ phiên bản " + activeOldRes.getQuotationVersion() +
                        " đã có phụ tùng được xuất kho một phần (quantity_issued > 0). " +
                        "Không thể tự động thay thế phiên bản khi đã phát sinh xuất kho thực tế.");
            }
            for (PartReservationItem it : oldItems) {
                oldQuantities.put(it.getPartNumber(), it.getQuantityReserved());
            }
        }

        // 6. Tập hợp tất cả mã phụ tùng tham gia (cả bộ mới và bộ cũ đang giữ)
        java.util.Set<String> allPartNumbers = new java.util.LinkedHashSet<>();
        allPartNumbers.addAll(aggregatedQuantities.keySet());
        allPartNumbers.addAll(oldQuantities.keySet());

        List<PartReservationShortageDTO> shortages = new ArrayList<>();
        Map<String, Part> partByNumber = new LinkedHashMap<>();
        for (String pNum : allPartNumbers) {
            Optional<Part> partOpt = partRepository.findByPartNumber(pNum);
            if (partOpt.isEmpty()) {
                if (aggregatedQuantities.containsKey(pNum)) {
                    shortages.add(PartReservationShortageDTO.builder()
                            .partNumber(pNum)
                            .partName("Không xác định")
                            .quantityRequested(aggregatedQuantities.get(pNum))
                            .quantityAvailable(0)
                            .shortageQuantity(aggregatedQuantities.get(pNum))
                            .reason("Mã phụ tùng '" + pNum + "' không tồn tại trong danh mục phụ tùng")
                            .build());
                }
            } else {
                partByNumber.put(pNum, partOpt.get());
            }
        }

        if (!shortages.isEmpty()) {
            PartReservationConflictResponseDTO conflictData = PartReservationConflictResponseDTO.builder()
                    .jobCardId(jobCardId)
                    .quotationId(quotationId)
                    .quotationVersion(quotationVersion)
                    .conflictType("INSUFFICIENT_STOCK_ALL_OR_NOTHING")
                    .shortages(shortages)
                    .build();
            throw new PartReservationConflictException(
                    "Không đủ tồn kho khả dụng để giữ chỗ toàn bộ danh sách phụ tùng (All-or-Nothing)",
                    conflictData);
        }

        // 7. Khóa bi quan (PESSIMISTIC_WRITE) theo thứ tự định danh PartId tăng dần để triệt tiêu Deadlock
        List<Part> sortedParts = partByNumber.values().stream()
                .sorted(Comparator.comparing(Part::getPartId))
                .collect(Collectors.toList());

        Map<UUID, PartInventory> lockedInventories = new LinkedHashMap<>();
        for (Part part : sortedParts) {
            Optional<PartInventory> invOpt = partInventoryRepository.findByPartIdForUpdate(part.getPartId());
            PartInventory inventory = invOpt.orElse(null);
            lockedInventories.put(part.getPartId(), inventory);
        }

        // Tái kiểm tra tính Idempotent bên trong khóa (Double-check inside lock)
        Optional<PartReservation> recheckSame = partReservationRepository
                .findByQuotationIdAndQuotationVersion(quotationId, quotationVersion);
        if (recheckSame.isPresent()) {
            PartReservation res = recheckSame.get();
            if (res.getStatus() == PartReservationStatus.ACTIVE) {
                List<PartReservationItem> curItems = partReservationItemRepository.findByReservationReservationId(res.getReservationId());
                Map<String, Integer> curItemMap = curItems.stream()
                        .collect(Collectors.toMap(PartReservationItem::getPartNumber, PartReservationItem::getQuantityReserved));
                if (curItemMap.equals(aggregatedQuantities)) {
                    return buildReservationResponse(res);
                } else {
                    throw new PartReservationConflictException(
                            "Yêu cầu giữ chỗ cho Báo giá này ở phiên bản " + quotationVersion +
                            " đã được ghi nhận với danh sách phụ tùng khác. Không thể thay đổi payload khi giữ nguyên phiên bản báo giá.");
                }
            }
        }

        List<PartReservation> currentActive = partReservationRepository
                .findByQuotationIdAndStatus(quotationId, PartReservationStatus.ACTIVE);
        for (PartReservation curActive : currentActive) {
            if (curActive.getQuotationVersion() > quotationVersion) {
                throw new PartReservationConflictException(
                        "Không thể thay thế giữ chỗ vì phiên bản yêu cầu (" + quotationVersion +
                        ") cũ hơn phiên bản đang hoạt động (" + curActive.getQuotationVersion() + ").");
            }
        }

        // 8. Tính chênh lệch delta và kiểm tra tồn khả dụng theo quy tắc All-or-Nothing
        for (Part part : sortedParts) {
            String pNum = part.getPartNumber();
            int requested = aggregatedQuantities.getOrDefault(pNum, 0);
            int oldReserved = oldQuantities.getOrDefault(pNum, 0);
            int delta = requested - oldReserved;

            PartInventory inventory = lockedInventories.get(part.getPartId());
            int onHand = (inventory != null && inventory.getQuantityOnHand() != null) ? inventory.getQuantityOnHand() : 0;
            int reserved = (inventory != null && inventory.getQuantityReserved() != null) ? inventory.getQuantityReserved() : 0;
            int available = Math.max(0, onHand - reserved);

            if (delta > 0) {
                if (available < delta) {
                    shortages.add(PartReservationShortageDTO.builder()
                            .partId(part.getPartId())
                            .partNumber(pNum)
                            .partName(part.getPartName())
                            .quantityRequested(requested)
                            .quantityAvailable(available + oldReserved)
                            .shortageQuantity(delta - available)
                            .reason("Tồn kho khả dụng không đủ (cần thêm: " + delta + ", khả dụng: " + available + ")")
                            .build());
                }
            }
        }

        // Quy tắc All-or-Nothing: Nếu có bất kỳ món nào thiếu -> Rollback toàn bộ, trả HTTP 409
        if (!shortages.isEmpty()) {
            PartReservationConflictResponseDTO conflictData = PartReservationConflictResponseDTO.builder()
                    .jobCardId(jobCardId)
                    .quotationId(quotationId)
                    .quotationVersion(quotationVersion)
                    .conflictType("INSUFFICIENT_STOCK_ALL_OR_NOTHING")
                    .shortages(shortages)
                    .build();
            String actionMsg = (activeOldRes != null)
                    ? "Không đủ tồn kho khả dụng để thay thế giữ chỗ toàn bộ danh sách phụ tùng (All-or-Nothing)"
                    : "Không đủ tồn kho khả dụng để giữ chỗ toàn bộ danh sách phụ tùng (All-or-Nothing)";
            throw new PartReservationConflictException(actionMsg, conflictData);
        }

        // 9. Cả danh sách ĐỦ hàng -> Tiến hành cập nhật kho và thay thế nguyên tử
        LocalDateTime now = LocalDateTime.now();

        // 9.1 Cập nhật quantity_reserved trong PartInventory cho tất cả phụ tùng tham gia
        for (Part part : sortedParts) {
            String pNum = part.getPartNumber();
            int requested = aggregatedQuantities.getOrDefault(pNum, 0);
            int oldReserved = oldQuantities.getOrDefault(pNum, 0);
            int delta = requested - oldReserved;

            PartInventory inventory = lockedInventories.get(part.getPartId());
            if (inventory == null) {
                throw new IllegalStateException("Không tìm thấy bản ghi kho cho phụ tùng " + pNum);
            }

            int currentReserved = inventory.getQuantityReserved() != null ? inventory.getQuantityReserved() : 0;
            int newReserved = Math.max(0, currentReserved + delta);
            inventory.setQuantityReserved(newReserved);
            partInventoryRepository.save(inventory);
        }

        // 9.2 Chuyển reservation cũ sang CANCELLED
        if (activeOldRes != null) {
            activeOldRes.setStatus(PartReservationStatus.CANCELLED);
            activeOldRes.setNotes("Thay thế bởi phiên bản " + quotationVersion);
            activeOldRes.setUpdatedAt(now);
            partReservationRepository.save(activeOldRes);
        }

        // 9.3 Tạo bản ghi reservation mới với trạng thái ACTIVE
        PartReservation reservation = PartReservation.builder()
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(quotationVersion)
                .status(PartReservationStatus.ACTIVE)
                .notes(request.getNotes())
                .createdAt(now)
                .build();

        List<PartReservationItemResponseDTO> itemResponses = new ArrayList<>();
        int totalQty = 0;

        for (Map.Entry<String, Integer> entry : aggregatedQuantities.entrySet()) {
            String pNum = entry.getKey();
            int requested = entry.getValue();
            totalQty += requested;

            Part part = partByNumber.get(pNum);
            PartInventory inventory = lockedInventories.get(part.getPartId());
            int onHand = inventory.getQuantityOnHand() != null ? inventory.getQuantityOnHand() : 0;
            int reserved = inventory.getQuantityReserved() != null ? inventory.getQuantityReserved() : 0;
            int availableAfter = Math.max(0, onHand - reserved);

            PartReservationItem resItem = PartReservationItem.builder()
                    .partId(part.getPartId())
                    .partNumber(part.getPartNumber())
                    .quantityReserved(requested)
                    .quantityIssued(0)
                    .createdAt(now)
                    .build();
            reservation.addItem(resItem);

            itemResponses.add(PartReservationItemResponseDTO.builder()
                    .partId(part.getPartId())
                    .partNumber(part.getPartNumber())
                    .partName(part.getPartName())
                    .unit(part.getUnit())
                    .quantityReserved(requested)
                    .quantityOnHand(onHand)
                    .quantityReservedTotal(reserved)
                    .quantityAvailable(availableAfter)
                    .build());
        }

        PartReservation saved = partReservationRepository.save(reservation);

        // Gán itemId cho từng response (an toàn với null itemId trong mock)
        Map<UUID, UUID> partToItemId = new LinkedHashMap<>();
        if (saved.getItems() != null) {
            for (PartReservationItem it : saved.getItems()) {
                if (it.getPartId() != null && it.getItemId() != null) {
                    partToItemId.put(it.getPartId(), it.getItemId());
                }
            }
        }
        itemResponses.forEach(dto -> dto.setItemId(partToItemId.get(dto.getPartId())));

        return PartReservationResponseDTO.builder()
                .reservationId(saved.getReservationId())
                .jobCardId(saved.getJobCardId())
                .quotationId(saved.getQuotationId())
                .quotationVersion(saved.getQuotationVersion())
                .status(saved.getStatus())
                .reservedAt(saved.getCreatedAt())
                .totalItems(itemResponses.size())
                .totalQuantity(totalQty)
                .notes(saved.getNotes())
                .items(itemResponses)
                .build();
    }

    @Override
    @Transactional
    public PartReservationReleaseResponseDTO releaseJobCardParts(UUID jobCardId, PartReservationReleaseRequestDTO request) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("jobCardId không được để trống");
        }
        if (request == null) {
            throw new IllegalArgumentException("Dữ liệu yêu cầu giải phóng (request body) không được để trống");
        }
        if (request.getQuotationId() == null) {
            throw new IllegalArgumentException("quotationId không được để trống");
        }

        UUID quotationId = request.getQuotationId();
        Integer reqVersion = request.getQuotationVersion();

        // 1. Tìm các phiếu giữ chỗ theo jobCardId
        List<PartReservation> reservations = partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        if (reservations.isEmpty()) {
            throw new ResourceNotFoundException("Không tìm thấy thông tin giữ chỗ phụ tùng cho Lệnh sửa chữa " + jobCardId);
        }

        // 2. Tìm phiếu giữ chỗ khớp quotationId
        List<PartReservation> matchingQuotation = reservations.stream()
                .filter(r -> r.getQuotationId().equals(quotationId))
                .collect(Collectors.toList());
        if (matchingQuotation.isEmpty()) {
            throw new IllegalArgumentException("Báo giá " + quotationId + " không khớp với thông tin giữ chỗ của Lệnh sửa chữa " + jobCardId);
        }

        // 3. Nếu request truyền quotationVersion, phải khớp chính xác version để tránh giải phóng nhầm phiên bản mới
        PartReservation targetReservation;
        if (reqVersion != null) {
            targetReservation = matchingQuotation.stream()
                    .filter(r -> r.getQuotationVersion().equals(reqVersion))
                    .findFirst()
                    .orElseThrow(() -> new PartReservationConflictException(
                            "Không tìm thấy phiếu giữ chỗ cho Báo giá " + quotationId + " ở phiên bản " + reqVersion +
                            ". Yêu cầu giải phóng bị từ chối để tránh giải phóng nhầm phiên bản mới."));
        } else {
            // Nếu không truyền version: ưu tiên reservation ACTIVE gần nhất
            targetReservation = matchingQuotation.stream()
                    .filter(r -> r.getStatus() == PartReservationStatus.ACTIVE)
                    .findFirst()
                    .orElse(matchingQuotation.get(0));
        }

        // 4. Idempotency Check: Nếu reservation đã RELEASED hoặc CANCELLED -> không trừ tồn kho lần hai
        if (targetReservation.getStatus() == PartReservationStatus.RELEASED ||
            targetReservation.getStatus() == PartReservationStatus.CANCELLED) {
            return buildReleaseResponse(targetReservation, 0, 0, Collections.emptyList(),
                    request.getReason() != null ? request.getReason() : "Đã giải phóng trước đó (Idempotent)");
        }

        // Nếu đã FULFILLED (đã xuất kho thực tế toàn bộ) -> không còn tồn giữ chỗ để giải phóng
        if (targetReservation.getStatus() == PartReservationStatus.FULFILLED) {
            return buildReleaseResponse(targetReservation, 0, 0, Collections.emptyList(), "Đã xuất kho toàn bộ trước đó");
        }

        // 5. Nạp danh sách items của reservation cần giải phóng
        List<PartReservationItem> items = partReservationItemRepository
                .findByReservationReservationId(targetReservation.getReservationId());

        // 6. Sắp xếp partId tăng dần để triệt tiêu Deadlock (Canonical Lock Order giống Reserve)
        List<PartReservationItem> sortedItems = items.stream()
                .sorted(Comparator.comparing(PartReservationItem::getPartId))
                .collect(Collectors.toList());

        List<PartReservationReleaseItemDTO> releasedItemDTOs = new ArrayList<>();
        int totalItemsReleased = 0;
        int totalQuantityReleased = 0;

        for (PartReservationItem item : sortedItems) {
            UUID partId = item.getPartId();
            Optional<PartInventory> invOpt = partInventoryRepository.findByPartIdForUpdate(partId);
            PartInventory inventory = invOpt.orElse(null);

            int reservedQty = item.getQuantityReserved() != null ? item.getQuantityReserved() : 0;
            int issuedQty = item.getQuantityIssued() != null ? item.getQuantityIssued() : 0;
            int toRelease = Math.max(0, reservedQty - issuedQty);

            int onHand = (inventory != null && inventory.getQuantityOnHand() != null) ? inventory.getQuantityOnHand() : 0;
            int reservedBefore = (inventory != null && inventory.getQuantityReserved() != null) ? inventory.getQuantityReserved() : 0;
            int reservedAfter = reservedBefore;

            if (inventory != null && toRelease > 0) {
                reservedAfter = Math.max(0, reservedBefore - toRelease);
                inventory.setQuantityReserved(reservedAfter);
                partInventoryRepository.save(inventory);

                totalItemsReleased++;
                totalQuantityReleased += toRelease;
            }

            int availableAfter = Math.max(0, onHand - reservedAfter);
            Optional<Part> partOpt = partRepository.findById(partId);
            String partName = partOpt.map(Part::getPartName).orElse("N/A");
            String unit = partOpt.map(Part::getUnit).orElse("Cái");

            releasedItemDTOs.add(PartReservationReleaseItemDTO.builder()
                    .itemId(item.getItemId())
                    .partId(partId)
                    .partNumber(item.getPartNumber())
                    .partName(partName)
                    .unit(unit)
                    .quantityReservedBefore(reservedQty)
                    .quantityIssued(issuedQty)
                    .quantityReleased(toRelease)
                    .quantityOnHand(onHand)
                    .quantityReservedAfter(reservedAfter)
                    .quantityAvailableAfter(availableAfter)
                    .build());
        }

        // 7. Cập nhật trạng thái phiếu giữ chỗ
        PartReservationStatus newStatus = PartReservationStatus.RELEASED;
        String reason = request.getReason();
        if (reason != null && (reason.toUpperCase().contains("CANCEL") || reason.equalsIgnoreCase("JOB_CARD_CANCELLED"))) {
            newStatus = PartReservationStatus.CANCELLED;
        }
        targetReservation.setStatus(newStatus);
        targetReservation.setUpdatedAt(LocalDateTime.now());
        if (request.getNotes() != null) {
            targetReservation.setNotes(request.getNotes());
        }
        PartReservation saved = partReservationRepository.save(targetReservation);

        return PartReservationReleaseResponseDTO.builder()
                .reservationId(saved.getReservationId())
                .jobCardId(saved.getJobCardId())
                .quotationId(saved.getQuotationId())
                .quotationVersion(saved.getQuotationVersion())
                .status(saved.getStatus())
                .reason(reason != null ? reason : "CUSTOMER_REJECTED")
                .releasedAt(saved.getUpdatedAt())
                .totalItemsReleased(totalItemsReleased)
                .totalQuantityReleased(totalQuantityReleased)
                .notes(saved.getNotes())
                .items(releasedItemDTOs)
                .build();
    }

    private PartReservationReleaseResponseDTO buildReleaseResponse(PartReservation res,
                                                                   int totalItemsReleased,
                                                                   int totalQuantityReleased,
                                                                   List<PartReservationReleaseItemDTO> items,
                                                                   String reason) {
        return PartReservationReleaseResponseDTO.builder()
                .reservationId(res.getReservationId())
                .jobCardId(res.getJobCardId())
                .quotationId(res.getQuotationId())
                .quotationVersion(res.getQuotationVersion())
                .status(res.getStatus())
                .reason(reason)
                .releasedAt(res.getUpdatedAt() != null ? res.getUpdatedAt() : res.getCreatedAt())
                .totalItemsReleased(totalItemsReleased)
                .totalQuantityReleased(totalQuantityReleased)
                .notes(res.getNotes())
                .items(items)
                .build();
    }

    private PartReservationResponseDTO buildReservationResponse(PartReservation res) {
        List<PartReservationItem> items = partReservationItemRepository
                .findByReservationReservationId(res.getReservationId());

        List<UUID> partIds = items.stream().map(PartReservationItem::getPartId).collect(Collectors.toList());
        Map<UUID, Part> partMap = partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));
        Map<UUID, PartInventory> invMap = partInventoryRepository.findByPartIdIn(partIds).stream()
                .collect(Collectors.toMap(PartInventory::getPartId, inv -> inv));

        int totalQty = 0;
        List<PartReservationItemResponseDTO> itemDTOs = new ArrayList<>();
        for (PartReservationItem it : items) {
            Part part = partMap.get(it.getPartId());
            PartInventory inv = invMap.get(it.getPartId());

            int onHand = (inv != null && inv.getQuantityOnHand() != null) ? inv.getQuantityOnHand() : 0;
            int reserved = (inv != null && inv.getQuantityReserved() != null) ? inv.getQuantityReserved() : 0;
            int available = Math.max(0, onHand - reserved);

            totalQty += it.getQuantityReserved();
            itemDTOs.add(PartReservationItemResponseDTO.builder()
                    .itemId(it.getItemId())
                    .partId(it.getPartId())
                    .partNumber(it.getPartNumber())
                    .partName(part != null ? part.getPartName() : "N/A")
                    .unit(part != null ? part.getUnit() : "Cái")
                    .quantityReserved(it.getQuantityReserved())
                    .quantityOnHand(onHand)
                    .quantityReservedTotal(reserved)
                    .quantityAvailable(available)
                    .build());
        }

        return PartReservationResponseDTO.builder()
                .reservationId(res.getReservationId())
                .jobCardId(res.getJobCardId())
                .quotationId(res.getQuotationId())
                .quotationVersion(res.getQuotationVersion())
                .status(res.getStatus())
                .reservedAt(res.getCreatedAt())
                .totalItems(itemDTOs.size())
                .totalQuantity(totalQty)
                .notes(res.getNotes())
                .items(itemDTOs)
                .build();
    }
}
