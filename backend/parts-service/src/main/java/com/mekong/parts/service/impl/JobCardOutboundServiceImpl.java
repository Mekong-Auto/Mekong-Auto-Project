package com.mekong.parts.service.impl;

import com.mekong.parts.common.exception.PartReservationConflictException;
import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartPreviewItemDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.dto.PartReservationConflictResponseDTO;
import com.mekong.parts.dto.PartReservationItemRequestDTO;
import com.mekong.parts.dto.PartReservationItemResponseDTO;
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
 * Hiện thực hóa nghiệp vụ tra cứu, xem trước cấp phát và giữ chỗ phụ tùng cho Lệnh sửa chữa (Workshop Stock Outbound).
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

    @org.springframework.beans.factory.annotation.Autowired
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

        // 1. Kiểm tra Idempotent: Nếu cùng (quotationId, quotationVersion) đã giữ thành công ACTIVE -> trả về kết quả hiện tại
        Optional<PartReservation> existingSameVersion = partReservationRepository
                .findByQuotationIdAndQuotationVersion(quotationId, quotationVersion);
        if (existingSameVersion.isPresent()) {
            PartReservation res = existingSameVersion.get();
            if (res.getStatus() == PartReservationStatus.ACTIVE) {
                return buildReservationResponse(res);
            }
        }

        // 2. Kiểm tra nếu đã có reservation ACTIVE khác cho quotationId hoặc jobCardId (phiên bản khác)
        List<PartReservation> activeForQuotation = partReservationRepository
                .findByQuotationIdAndStatus(quotationId, PartReservationStatus.ACTIVE);
        for (PartReservation oldRes : activeForQuotation) {
            if (!oldRes.getQuotationVersion().equals(quotationVersion)) {
                throw new PartReservationConflictException(
                        "Đã tồn tại giữ chỗ (ACTIVE) cho Báo giá này ở phiên bản " + oldRes.getQuotationVersion() +
                        ". Thay thế phiên bản giữ chỗ tự động sẽ được hỗ trợ trong phiên bản V03D. " +
                        "Vui lòng hủy/giải phóng (Release) phiên bản cũ trước.");
            }
        }

        List<PartReservation> activeForJobCard = partReservationRepository
                .findByJobCardIdAndStatus(jobCardId, PartReservationStatus.ACTIVE);
        for (PartReservation oldRes : activeForJobCard) {
            if (!oldRes.getQuotationId().equals(quotationId)) {
                throw new PartReservationConflictException(
                        "Lệnh sửa chữa này đã tồn tại giữ chỗ (ACTIVE) thuộc Báo giá khác (" + oldRes.getQuotationId() +
                        "). Vui lòng hủy/giải phóng (Release) trước khi giữ chỗ cho báo giá mới.");
            }
        }

        // 3. Gom nhóm (aggregate) các items theo partNumber để tránh trùng dòng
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

        // 4. Tra cứu phụ tùng Part từ CSDL
        List<PartReservationShortageDTO> shortages = new ArrayList<>();
        Map<String, Part> partByNumber = new LinkedHashMap<>();
        for (String pNum : aggregatedQuantities.keySet()) {
            Optional<Part> partOpt = partRepository.findByPartNumber(pNum);
            if (partOpt.isEmpty()) {
                shortages.add(PartReservationShortageDTO.builder()
                        .partNumber(pNum)
                        .partName("Không xác định")
                        .quantityRequested(aggregatedQuantities.get(pNum))
                        .quantityAvailable(0)
                        .shortageQuantity(aggregatedQuantities.get(pNum))
                        .reason("Mã phụ tùng '" + pNum + "' không tồn tại trong danh mục phụ tùng")
                        .build());
            } else {
                partByNumber.put(pNum, partOpt.get());
            }
        }

        // 5. Khóa bi quan (PESSIMISTIC_WRITE) theo thứ tự định danh PartId tăng dần để triệt tiêu Deadlock
        List<Part> sortedParts = partByNumber.values().stream()
                .sorted(Comparator.comparing(Part::getPartId))
                .collect(Collectors.toList());

        Map<UUID, PartInventory> lockedInventories = new LinkedHashMap<>();
        for (Part part : sortedParts) {
            Optional<PartInventory> invOpt = partInventoryRepository.findByPartIdForUpdate(part.getPartId());
            PartInventory inventory = invOpt.orElse(null);
            lockedInventories.put(part.getPartId(), inventory);

            int onHand = (inventory != null && inventory.getQuantityOnHand() != null) ? inventory.getQuantityOnHand() : 0;
            int reserved = (inventory != null && inventory.getQuantityReserved() != null) ? inventory.getQuantityReserved() : 0;
            int available = Math.max(0, onHand - reserved);
            int requested = aggregatedQuantities.get(part.getPartNumber());

            if (available < requested) {
                shortages.add(PartReservationShortageDTO.builder()
                        .partId(part.getPartId())
                        .partNumber(part.getPartNumber())
                        .partName(part.getPartName())
                        .quantityRequested(requested)
                        .quantityAvailable(available)
                        .shortageQuantity(requested - available)
                        .reason("Tồn kho khả dụng không đủ (cần: " + requested + ", khả dụng: " + available + ")")
                        .build());
            }
        }

        // 6. Quy tắc All-or-Nothing: Nếu có bất kỳ món nào thiếu -> Rollback toàn bộ, trả HTTP 409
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

        // 7. Cả danh sách ĐỦ hàng -> Tiến hành tăng quantity_reserved trong PartInventory
        LocalDateTime now = LocalDateTime.now();
        List<PartReservationItemResponseDTO> itemResponses = new ArrayList<>();
        int totalQty = 0;

        PartReservation reservation = PartReservation.builder()
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(quotationVersion)
                .status(PartReservationStatus.ACTIVE)
                .notes(request.getNotes())
                .createdAt(now)
                .build();

        for (Part part : sortedParts) {
            int requested = aggregatedQuantities.get(part.getPartNumber());
            totalQty += requested;

            PartInventory inventory = lockedInventories.get(part.getPartId());
            if (inventory == null) {
                throw new IllegalStateException("Không tìm thấy bản ghi kho cho phụ tùng " + part.getPartNumber());
            }

            int currentReserved = inventory.getQuantityReserved() != null ? inventory.getQuantityReserved() : 0;
            int newReserved = currentReserved + requested;
            inventory.setQuantityReserved(newReserved);
            partInventoryRepository.save(inventory);

            int onHand = inventory.getQuantityOnHand() != null ? inventory.getQuantityOnHand() : 0;
            int availableAfter = Math.max(0, onHand - newReserved);

            PartReservationItem resItem = PartReservationItem.builder()
                    .partId(part.getPartId())
                    .partNumber(part.getPartNumber())
                    .quantityReserved(requested)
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
                    .quantityReservedTotal(newReserved)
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
