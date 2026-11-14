package com.mekong.parts.service.impl;

import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartPreviewItemDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.entity.JobCardPart;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.JobCardPartRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.JobCardOutboundService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Hiện thực hóa nghiệp vụ tra cứu và xem trước cấp phát phụ tùng cho Lệnh sửa chữa (Workshop Stock Outbound).
 */
@Service
@Transactional(readOnly = true)
public class JobCardOutboundServiceImpl implements JobCardOutboundService {

    private final JobCardPartRepository jobCardPartRepository;
    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;

    public JobCardOutboundServiceImpl(JobCardPartRepository jobCardPartRepository,
                                     PartRepository partRepository,
                                     PartInventoryRepository partInventoryRepository) {
        this.jobCardPartRepository = jobCardPartRepository;
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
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
                    .note("Lệnh sửa chữa này hiện chưa có phụ tùng/vật tư nào được đăng ký.")
                    .build();
        }

        List<UUID> partIds = items.stream()
                .map(JobCardPart::getPartId)
                .distinct()
                .collect(Collectors.toList());

        Map<UUID, Part> partMap = partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));
        Map<UUID, PartInventory> inventoryMap = partInventoryRepository.findByPartIdIn(partIds).stream()
                .collect(Collectors.toMap(PartInventory::getPartId, pi -> pi));

        List<JobCardPartPreviewItemDTO> previewItems = new ArrayList<>();
        int eligibleItemsCount = 0;
        int sufficientItemsCount = 0;
        int insufficientItemsCount = 0;
        int completedItemsCount = 0;

        for (JobCardPart item : items) {
            Part part = partMap.get(item.getPartId());
            PartInventory inventory = inventoryMap.get(item.getPartId());

            String partNumber = (part != null) ? part.getPartNumber() : null;
            String partName = (part != null) ? part.getPartName() : null;
            String unit = (part != null && part.getUnit() != null) ? part.getUnit() : "Cái";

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
                // Đã cấp phát đủ
                fulfillmentStatus = "ALREADY_COMPLETED";
                completedItemsCount++;
                canFulfill = false;
                shortage = 0;
                message = "Phụ tùng đã được cấp phát đầy đủ (" + issued + "/" + requested + " " + unit + ")";
            } else if (status != JobCardPartStatus.APPROVED && status != JobCardPartStatus.RESERVED && status != JobCardPartStatus.OUT_OF_STOCK) {
                // Trạng thái chưa được phép cấp phát (DRAFT, WAITING_APPROVAL, RETURNED)
                fulfillmentStatus = "NOT_ALLOWED_STATUS";
                canFulfill = false;
                shortage = 0;
                message = "Trạng thái '" + status + "' chưa được phép cấp phát (cần phê duyệt sang APPROVED hoặc RESERVED)";
            } else {
                // Dòng hợp lệ để xét cấp phát (APPROVED, RESERVED, OUT_OF_STOCK)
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
}
