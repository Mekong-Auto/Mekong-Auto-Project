package com.mekong.parts.service.impl;

import com.mekong.parts.common.exception.PartReservationConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartPreviewItemDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.ReservationPartResponse;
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
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.JobCardPartRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartReservationItemRepository;
import com.mekong.parts.repository.PartReservationRepository;
import com.mekong.parts.service.JobCardOutboundService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import lombok.extern.slf4j.Slf4j;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Hiện thực hóa nghiệp vụ tra cứu, xem trước cấp phát, giữ chỗ và giải phóng phụ tùng cho Lệnh sửa chữa (Workshop Stock Outbound & Reservation).
 */
@Slf4j
@Service
@Transactional(readOnly = true)
public class JobCardOutboundServiceImpl implements JobCardOutboundService {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(JobCardOutboundServiceImpl.class);

    private final JobCardPartRepository jobCardPartRepository;
    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;
    private final PartReservationRepository partReservationRepository;
    private final PartReservationItemRepository partReservationItemRepository;
    private final com.mekong.parts.repository.PartStockTransactionRepository partStockTransactionRepository;
    private final com.mekong.parts.repository.PartOutboundIssueRepository partOutboundIssueRepository;
    private final com.mekong.parts.repository.PartOutboundIssueItemRepository partOutboundIssueItemRepository;

    @PersistenceContext
    private EntityManager entityManager;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.mekong.parts.repository.PartBackorderHoldRepository partBackorderHoldRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.mekong.parts.repository.PartBackorderHoldAllocationRepository partBackorderHoldAllocationRepository;

    private void acquireAdvisoryLock(String lockKey) {
        if (entityManager == null || lockKey == null) {
            return;
        }
        try {
            entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(hashtext(:lockKey))")
                    .setParameter("lockKey", lockKey)
                    .getSingleResult();
            log.debug("Đã khóa pg_advisory_xact_lock thành công cho key: {}", lockKey);
        } catch (Exception ex) {
            log.warn("Không thể khóa pg_advisory_xact_lock cho key: {} - {}", lockKey, ex.getMessage());
        }
    }

    public JobCardOutboundServiceImpl(JobCardPartRepository jobCardPartRepository,
                                     PartRepository partRepository,
                                     PartInventoryRepository partInventoryRepository) {
        this(jobCardPartRepository, partRepository, partInventoryRepository, null, null, null, null, null);
    }

    public JobCardOutboundServiceImpl(JobCardPartRepository jobCardPartRepository,
                                     PartRepository partRepository,
                                     PartInventoryRepository partInventoryRepository,
                                     PartReservationRepository partReservationRepository,
                                     PartReservationItemRepository partReservationItemRepository) {
        this(jobCardPartRepository, partRepository, partInventoryRepository, partReservationRepository, partReservationItemRepository, null, null, null);
    }

    @Autowired
    public JobCardOutboundServiceImpl(JobCardPartRepository jobCardPartRepository,
                                     PartRepository partRepository,
                                     PartInventoryRepository partInventoryRepository,
                                     PartReservationRepository partReservationRepository,
                                     PartReservationItemRepository partReservationItemRepository,
                                     com.mekong.parts.repository.PartStockTransactionRepository partStockTransactionRepository,
                                     com.mekong.parts.repository.PartOutboundIssueRepository partOutboundIssueRepository,
                                     com.mekong.parts.repository.PartOutboundIssueItemRepository partOutboundIssueItemRepository) {
        this.jobCardPartRepository = jobCardPartRepository;
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
        this.partReservationRepository = partReservationRepository;
        this.partReservationItemRepository = partReservationItemRepository;
        this.partStockTransactionRepository = partStockTransactionRepository;
        this.partOutboundIssueRepository = partOutboundIssueRepository;
        this.partOutboundIssueItemRepository = partOutboundIssueItemRepository;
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
    public List<ReservationPartResponse> getReservationParts(UUID jobCardId, UUID quotationId, int version) {
        return partReservationRepository
                .findByJobCardIdAndQuotationIdAndQuotationVersion(jobCardId, quotationId, version)
                .map(this::reservationRows)
                .orElseGet(List::of);
    }

    private List<ReservationPartResponse> reservationRows(PartReservation reservation) {
        List<PartReservationItem> items = reservation.getItems();
        var ids = items.stream().map(PartReservationItem::getPartId).distinct().toList();
        var parts = partRepository.findAllById(ids).stream().collect(Collectors.toMap(Part::getPartId, p -> p));
        return items.stream().map(item -> {
            Part part = parts.get(item.getPartId());
            int requested = item.getQuantityReserved();
            int issued = item.getQuantityIssued();
            return new ReservationPartResponse(item.getItemId(), reservation.getJobCardId(),
                    reservation.getQuotationId(), reservation.getQuotationVersion(),
                    item.getPartId(), item.getPartNumber(), part == null ? null : part.getPartName(),
                    requested, issued, reservationStatus(reservation.getStatus(), requested, issued));
        }).toList();
    }

    private static ReservationPartResponse.Status reservationStatus(
            PartReservationStatus status, int requested, int issued) {
        // Releasing the remaining balance does not undo a physical issue.
        if (issued == requested) return ReservationPartResponse.Status.ISSUED;
        if (issued > 0 && issued < requested) return ReservationPartResponse.Status.PARTIALLY_ISSUED;
        if (issued != 0 || status == PartReservationStatus.FULFILLED) {
            throw new IllegalStateException("Số lượng xuất không khớp phiếu giữ chỗ");
        }
        return status == PartReservationStatus.ACTIVE
                ? ReservationPartResponse.Status.RESERVED : ReservationPartResponse.Status.RELEASED;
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

        // Cấp độ 0 trong hệ thống khóa: Khóa Advisory Lock trên Job Card để tuần tự hóa các thao tác trên cùng Lệnh sửa chữa
        acquireAdvisoryLock("JC-" + jobCardId);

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
        PartReservation lockedOldRes = null;
        if (activeOldRes != null) {
            // Khóa bi quan reservation cũ trước để đồng bộ thứ tự khóa toàn hệ thống (Reservation -> Inventory), triệt tiêu deadlock với Issue
            lockedOldRes = partReservationRepository.findByIdForUpdate(activeOldRes.getReservationId())
                    .orElse(activeOldRes);

            if (lockedOldRes.getStatus() != PartReservationStatus.ACTIVE) {
                throw new PartReservationConflictException(
                        "Phiếu giữ chỗ phiên bản " + lockedOldRes.getQuotationVersion() +
                        " không còn ở trạng thái ACTIVE (" + lockedOldRes.getStatus() + "). Không thể thay thế.");
            }

            List<PartReservationItem> oldItems = partReservationItemRepository
                    .findByReservationReservationId(lockedOldRes.getReservationId());
            boolean hasPartialIssue = oldItems.stream()
                    .anyMatch(it -> it.getQuantityIssued() != null && it.getQuantityIssued() > 0);
            if (hasPartialIssue) {
                throw new PartReservationConflictException(
                        "Phiếu giữ chỗ phiên bản " + lockedOldRes.getQuotationVersion() +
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

        // Tra cứu các phiếu Backorder Hold đang ở trạng thái HELD cho Job Card này
        List<com.mekong.parts.entity.PartBackorderHold> activeHolds = (partBackorderHoldRepository != null)
                ? partBackorderHoldRepository.findByJobCardIdAndStatusForUpdate(jobCardId, com.mekong.parts.dto.PartBackorderHoldStatus.HELD)
                : Collections.emptyList();
        Map<UUID, List<com.mekong.parts.entity.PartBackorderHold>> holdsByPartId = activeHolds.stream()
                .collect(Collectors.groupingBy(com.mekong.parts.entity.PartBackorderHold::getPartId));

        // 8. Tính chênh lệch delta và kiểm tra tồn khả dụng theo quy tắc All-or-Nothing
        for (Part part : sortedParts) {
            String pNum = part.getPartNumber();
            int requested = aggregatedQuantities.getOrDefault(pNum, 0);
            int oldReserved = oldQuantities.getOrDefault(pNum, 0);
            int heldForThisPart = holdsByPartId.getOrDefault(part.getPartId(), Collections.emptyList()).stream()
                    .mapToInt(com.mekong.parts.entity.PartBackorderHold::getRemainingHoldQuantity)
                    .sum();
            int delta = requested - oldReserved - heldForThisPart;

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
                            .quantityAvailable(available + oldReserved + heldForThisPart)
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

        // 9.1 Cập nhật quantity_reserved trong PartInventory (không cộng trùng lượng đã giữ bởi Hold)
        for (Part part : sortedParts) {
            String pNum = part.getPartNumber();
            int requested = aggregatedQuantities.getOrDefault(pNum, 0);
            int oldReserved = oldQuantities.getOrDefault(pNum, 0);
            int heldForThisPart = holdsByPartId.getOrDefault(part.getPartId(), Collections.emptyList()).stream()
                    .mapToInt(com.mekong.parts.entity.PartBackorderHold::getRemainingHoldQuantity)
                    .sum();

            PartInventory inventory = lockedInventories.get(part.getPartId());
            if (inventory == null) {
                throw new IllegalStateException("Không tìm thấy bản ghi kho cho phụ tùng " + pNum);
            }

            int currentReserved = inventory.getQuantityReserved() != null ? inventory.getQuantityReserved() : 0;
            int deltaReserved = Math.max(0, requested - oldReserved - heldForThisPart);
            int deltaReleased = Math.max(0, oldReserved - requested);
            int newReserved = Math.max(0, currentReserved + deltaReserved - deltaReleased);
            inventory.setQuantityReserved(newReserved);
            partInventoryRepository.save(inventory);
        }

        // 9.2 Chuyển reservation cũ sang CANCELLED
        if (lockedOldRes != null) {
            lockedOldRes.setStatus(PartReservationStatus.CANCELLED);
            lockedOldRes.setNotes("Thay thế bởi phiên bản " + quotationVersion);
            lockedOldRes.setUpdatedAt(now);
            partReservationRepository.save(lockedOldRes);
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

        // Chuyển giao các phiếu Backorder Hold sang Quotation Reservation chính thức (Atomic Adoption)
        if (partBackorderHoldRepository != null && !activeHolds.isEmpty()) {
            for (Part part : sortedParts) {
                String pNum = part.getPartNumber();
                int requested = aggregatedQuantities.getOrDefault(pNum, 0);
                int oldReserved = oldQuantities.getOrDefault(pNum, 0);
                int neededFromHold = Math.max(0, requested - oldReserved);

                List<com.mekong.parts.entity.PartBackorderHold> pHolds = holdsByPartId.getOrDefault(part.getPartId(), Collections.emptyList());
                int remToAdopt = neededFromHold;
                for (com.mekong.parts.entity.PartBackorderHold h : pHolds) {
                    if (remToAdopt <= 0) break;
                    int hRem = h.getRemainingHoldQuantity();
                    int adopt = Math.min(remToAdopt, hRem);
                    h.setQuantityAdopted(h.getQuantityAdopted() + adopt);
                    if (h.getRemainingHoldQuantity() == 0) {
                        if (h.getQuantityReleased() > 0) {
                            h.setStatus(com.mekong.parts.dto.PartBackorderHoldStatus.CLOSED);
                        } else {
                            h.setStatus(com.mekong.parts.dto.PartBackorderHoldStatus.ADOPTED);
                        }
                    } else {
                        h.setStatus(com.mekong.parts.dto.PartBackorderHoldStatus.HELD);
                    }
                    h.setAdoptedAt(now);
                    h.setAdoptedReservationId(saved.getReservationId());
                    partBackorderHoldRepository.save(h);

                    if (partBackorderHoldAllocationRepository != null) {
                        partBackorderHoldAllocationRepository.save(com.mekong.parts.entity.PartBackorderHoldAllocation.builder()
                                .holdId(h.getHoldId())
                                .reservationId(saved.getReservationId())
                                .allocationType("ADOPT")
                                .quantity(adopt)
                                .reason("ADOPTED_TO_QUOTATION_RESERVATION")
                                .createdAt(now)
                                .build());
                    }
                    remToAdopt -= adopt;
                }
            }
        }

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

        // Cấp độ 0 trong hệ thống khóa: Khóa Advisory Lock trên Job Card
        acquireAdvisoryLock("JC-" + jobCardId);

        UUID quotationId = request.getQuotationId();
        Integer reqVersion = request.getQuotationVersion();

        // 1. Tìm các phiếu giữ chỗ theo jobCardId
        List<PartReservation> reservations = partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        if (reservations.isEmpty()) {
            throw new ResourceNotFoundException("Không tìm thấy thông tin giữ chỗ phụ tùng cho Lệnh sửa chữa " + jobCardId);
        }

        // 2. Tìm phiếu giữ chỗ khớp quotationId (Tuyệt đối không dùng fallback nhận vơ Báo giá khác hoặc ID giả)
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

        // 4. Khóa bi quan reservation trước để đồng bộ thứ tự khóa toàn hệ thống (Reservation -> Inventory), triệt tiêu deadlock với Issue
        PartReservation lockedReservation = partReservationRepository.findByIdForUpdate(targetReservation.getReservationId())
                .orElse(targetReservation);

        // Idempotency Check: Nếu reservation đã RELEASED hoặc CANCELLED -> không trừ tồn kho lần hai
        if (lockedReservation.getStatus() == PartReservationStatus.RELEASED ||
            lockedReservation.getStatus() == PartReservationStatus.CANCELLED) {
            return buildReleaseResponse(lockedReservation, 0, 0, Collections.emptyList(),
                    request.getReason() != null ? request.getReason() : "Đã giải phóng trước đó (Idempotent)");
        }

        // Nếu đã FULFILLED (đã xuất kho thực tế toàn bộ) -> không còn tồn giữ chỗ để giải phóng
        if (lockedReservation.getStatus() == PartReservationStatus.FULFILLED) {
            return buildReleaseResponse(lockedReservation, 0, 0, Collections.emptyList(), "Đã xuất kho toàn bộ trước đó");
        }

        // 5. Nạp danh sách items của reservation cần giải phóng
        List<PartReservationItem> items = partReservationItemRepository
                .findByReservationReservationId(lockedReservation.getReservationId());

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
        lockedReservation.setStatus(newStatus);
        lockedReservation.setUpdatedAt(LocalDateTime.now());
        if (request.getNotes() != null) {
            lockedReservation.setNotes(request.getNotes());
        }
        PartReservation saved = partReservationRepository.save(lockedReservation);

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

    @Override
    @Transactional
    public com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO issueJobCardParts(
            UUID jobCardId, com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO request) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("jobCardId không được để trống");
        }
        if (request == null) {
            throw new IllegalArgumentException("Dữ liệu yêu cầu xuất kho (request body) không được để trống");
        }
        if (request.getRequestId() == null) {
            throw new IllegalArgumentException("requestId không được để trống (khóa Idempotency chống xuất trùng)");
        }
        if (request.getQuotationId() == null) {
            throw new IllegalArgumentException("quotationId không được để trống");
        }
        if (request.getQuotationVersion() == null || request.getQuotationVersion() < 1) {
            throw new IllegalArgumentException("quotationVersion phải là số nguyên dương >= 1");
        }
        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách phụ tùng cần xuất kho không được để trống");
        }

        // Cấp độ 0 trong hệ thống khóa: Khóa Advisory Lock trên Job Card
        acquireAdvisoryLock("JC-" + jobCardId);

        // 1. Kiểm tra Idempotency bền vững qua bảng part_outbound_issues
        Optional<com.mekong.parts.entity.PartOutboundIssue> existingIssueOpt =
                partOutboundIssueRepository.findByRequestId(request.getRequestId());
        if (existingIssueOpt.isPresent()) {
            com.mekong.parts.entity.PartOutboundIssue existingIssue = existingIssueOpt.get();
            boolean matches = Objects.equals(existingIssue.getJobCardId(), jobCardId)
                    && Objects.equals(existingIssue.getQuotationId(), request.getQuotationId())
                    && Objects.equals(existingIssue.getQuotationVersion(), request.getQuotationVersion());

            if (matches) {
                List<com.mekong.parts.entity.PartOutboundIssueItem> existingItems =
                        partOutboundIssueItemRepository.findByIssueIssueId(existingIssue.getIssueId());
                if (existingItems.size() == request.getItems().size()) {
                    Map<String, Integer> reqMap = request.getItems().stream()
                            .collect(Collectors.toMap(
                                    it -> it.getPartNumber().trim().toUpperCase(),
                                    com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO::getQuantity,
                                    Integer::sum));
                    Map<String, Integer> existMap = existingItems.stream()
                            .collect(Collectors.toMap(
                                    it -> it.getPartNumber().trim().toUpperCase(),
                                    com.mekong.parts.entity.PartOutboundIssueItem::getQuantityIssued,
                                    Integer::sum));
                    if (!reqMap.equals(existMap)) {
                        matches = false;
                    }
                } else {
                    matches = false;
                }
            }

            if (!matches) {
                throw new PartReservationConflictException(
                        "requestId " + request.getRequestId() + " đã tồn tại với thông tin yêu cầu xuất kho khác (Payload Mismatch). " +
                        "Vui lòng sử dụng requestId mới cho yêu cầu mới.");
            }

            // Trả về kết quả cũ đã lưu (200 OK Idempotent response)
            return buildReplayIssueResponse(existingIssue);
        }

        // 2. Tìm danh sách phiếu giữ chỗ của Job Card
        List<PartReservation> reservations = partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        if (reservations.isEmpty()) {
            throw new ResourceNotFoundException("Không tìm thấy thông tin giữ chỗ phụ tùng cho Lệnh sửa chữa " + jobCardId);
        }

        List<PartReservation> quotationReservations = reservations.stream()
                .filter(r -> r.getQuotationId().equals(request.getQuotationId()))
                .collect(Collectors.toList());

        if (quotationReservations.isEmpty()) {
            throw new PartReservationConflictException(
                    "Báo giá " + request.getQuotationId() + " không khớp với thông tin giữ chỗ của Lệnh sửa chữa " + jobCardId);
        }

        // Tìm reservation ACTIVE
        PartReservation activeReservation = quotationReservations.stream()
                .filter(r -> r.getStatus() == PartReservationStatus.ACTIVE)
                .findFirst()
                .orElse(null);

        if (activeReservation == null) {
            PartReservation latest = quotationReservations.get(0);
            throw new PartReservationConflictException(
                    "Không thể xuất kho vì phiếu giữ chỗ cho Báo giá " + request.getQuotationId() +
                    " đang ở trạng thái " + latest.getStatus() + " (chỉ cho phép xuất từ trạng thái ACTIVE).");
        }

        // Khóa bi quan dòng reservation để đồng bộ hóa tuyệt đối các thao tác xuất kho đồng thời
        PartReservation lockedReservation = partReservationRepository.findByIdForUpdate(activeReservation.getReservationId())
                .orElse(activeReservation);

        // Double-check Idempotency bên trong khóa để xử lý trường hợp 2 request cùng requestId chạy đồng thời
        Optional<com.mekong.parts.entity.PartOutboundIssue> concurrentRecheck =
                partOutboundIssueRepository.findByRequestId(request.getRequestId());
        if (concurrentRecheck.isPresent()) {
            return buildReplayIssueResponse(concurrentRecheck.get());
        }

        if (lockedReservation.getStatus() != PartReservationStatus.ACTIVE) {
            throw new PartReservationConflictException(
                    "Không thể xuất kho vì phiếu giữ chỗ cho Báo giá " + request.getQuotationId() +
                    " vừa chuyển sang trạng thái " + lockedReservation.getStatus() + " (chỉ cho phép xuất từ trạng thái ACTIVE).");
        }

        // Kiểm tra khớp quotationVersion
        if (!Objects.equals(lockedReservation.getQuotationVersion(), request.getQuotationVersion())) {
            throw new PartReservationConflictException(
                    "Phiên bản báo giá trong yêu cầu (" + request.getQuotationVersion() +
                    ") không khớp với phiên bản đang ACTIVE (" + lockedReservation.getQuotationVersion() + ").");
        }

        // 3. Nạp danh sách items của reservation và đối soát tính hợp lệ
        List<PartReservationItem> reservationItems =
                partReservationItemRepository.findByReservationReservationId(lockedReservation.getReservationId());
        Map<String, PartReservationItem> resItemMap = reservationItems.stream()
                .collect(Collectors.toMap(it -> it.getPartNumber().trim().toUpperCase(), it -> it));

        for (com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO it : request.getItems()) {
            String pNum = it.getPartNumber() != null ? it.getPartNumber().trim().toUpperCase() : "";
            PartReservationItem resItem = resItemMap.get(pNum);
            if (resItem == null) {
                throw new PartReservationConflictException(
                        "Phụ tùng " + it.getPartNumber() + " không nằm trong danh sách giữ chỗ của Lệnh sửa chữa " + jobCardId);
            }
            if (it.getQuantity() == null || it.getQuantity() <= 0) {
                throw new IllegalArgumentException("Số lượng xuất kho cho phụ tùng " + it.getPartNumber() + " phải > 0");
            }
            int currentIssued = resItem.getQuantityIssued() != null ? resItem.getQuantityIssued() : 0;
            int remaining = resItem.getQuantityReserved() - currentIssued;
            if (it.getQuantity() > remaining) {
                throw new PartReservationConflictException(
                        "Số lượng yêu cầu xuất cho phụ tùng " + it.getPartNumber() + " (" + it.getQuantity() +
                        ") vượt quá số lượng giữ chỗ còn lại (" + remaining + "). Đã xuất: " + currentIssued + "/" + resItem.getQuantityReserved());
            }
        }

        // 4. Sắp xếp danh sách phụ tùng theo partId tăng dần để triệt tiêu Deadlock (Canonical Lock Order)
        List<com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO> sortedReqItems = request.getItems().stream()
                .sorted(Comparator.comparing(it -> resItemMap.get(it.getPartNumber().trim().toUpperCase()).getPartId()))
                .collect(Collectors.toList());

        com.mekong.parts.entity.PartOutboundIssue issue = com.mekong.parts.entity.PartOutboundIssue.builder()
                .requestId(request.getRequestId())
                .reservation(lockedReservation)
                .jobCardId(jobCardId)
                .quotationId(request.getQuotationId())
                .quotationVersion(lockedReservation.getQuotationVersion())
                .performedBy(request.getPerformedBy())
                .notes(request.getNotes())
                .totalQuantityIssued(0)
                .createdAt(LocalDateTime.now())
                .build();

        List<com.mekong.parts.dto.outbound.PartOutboundIssueItemResponseDTO> responseItems = new ArrayList<>();
        int totalQtyIssuedThisTime = 0;

        for (com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO itReq : sortedReqItems) {
            String pNum = itReq.getPartNumber().trim().toUpperCase();
            PartReservationItem resItem = resItemMap.get(pNum);
            UUID partId = resItem.getPartId();
            int issueQty = itReq.getQuantity();

            // Khóa dòng kho bi quan (Pessimistic Write Lock)
            PartInventory inventory = partInventoryRepository.findByPartIdForUpdate(partId)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thông tin tồn kho cho phụ tùng ID: " + partId));

            int onHandBefore = inventory.getQuantityOnHand() != null ? inventory.getQuantityOnHand() : 0;
            int reservedBefore = inventory.getQuantityReserved() != null ? inventory.getQuantityReserved() : 0;

            if (onHandBefore < issueQty) {
                throw new PartReservationConflictException(
                        "Tồn kho thực tế của phụ tùng " + itReq.getPartNumber() + " không đủ để xuất kho (" +
                        "Tồn kho: " + onHandBefore + ", Yêu cầu xuất: " + issueQty + ").");
            }

            int onHandAfter = onHandBefore - issueQty;
            int reservedAfter = Math.max(0, reservedBefore - issueQty);
            inventory.setQuantityOnHand(onHandAfter);
            inventory.setQuantityReserved(reservedAfter);
            partInventoryRepository.save(inventory);

            // Cập nhật số lượng đã xuất trong PartReservationItem
            int issuedBefore = resItem.getQuantityIssued() != null ? resItem.getQuantityIssued() : 0;
            int issuedAfter = issuedBefore + issueQty;
            resItem.setQuantityIssued(issuedAfter);
            partReservationItemRepository.save(resItem);

            Optional<Part> partOpt = partRepository.findById(partId);
            Part part = partOpt.orElse(null);
            String partName = part != null ? part.getPartName() : "N/A";
            String unit = part != null ? part.getUnit() : "Cái";
            BigDecimal unitCost = (part != null && part.getRetailPrice() != null) ? part.getRetailPrice() : BigDecimal.ZERO;

            // Ghi nhận nhật ký biến động kho (Audit Trail)
            String refNo = "ISSUE-" + request.getRequestId().toString();
            if (refNo.length() > 64) {
                refNo = refNo.substring(0, 64);
            }
            String txNotes = "JobCard: " + jobCardId + ", Quotation: " + request.getQuotationId() + " v" + activeReservation.getQuotationVersion();
            if (request.getNotes() != null && !request.getNotes().isBlank()) {
                txNotes += " | " + request.getNotes();
            }
            if (txNotes.length() > 255) {
                txNotes = txNotes.substring(0, 255);
            }

            PartStockTransaction transaction = PartStockTransaction.builder()
                    .transactionType(PartStockTransaction.TYPE_OUTBOUND_WORKSHOP)
                    .partId(partId)
                    .referenceNumber(refNo)
                    .quantityChanged(-issueQty)
                    .unitCost(unitCost)
                    .balanceQuantity(onHandAfter)
                    .balanceUnitCost(unitCost)
                    .warehouseLocation(inventory.getWarehouseLocation())
                    .performedBy(request.getPerformedBy())
                    .notes(txNotes)
                    .createdAt(LocalDateTime.now())
                    .build();
            PartStockTransaction savedTx = partStockTransactionRepository.save(transaction);

            // Thêm item vào phiếu xuất kho
            com.mekong.parts.entity.PartOutboundIssueItem issueItem = com.mekong.parts.entity.PartOutboundIssueItem.builder()
                    .reservationItemId(resItem.getItemId())
                    .partId(partId)
                    .partNumber(resItem.getPartNumber())
                    .quantityIssued(issueQty)
                    .unitCost(unitCost)
                    .createdAt(LocalDateTime.now())
                    .build();
            issue.addItem(issueItem);

            totalQtyIssuedThisTime += issueQty;

            int remaining = resItem.getQuantityReserved() - issuedAfter;
            int availableAfter = Math.max(0, onHandAfter - reservedAfter);

            responseItems.add(com.mekong.parts.dto.outbound.PartOutboundIssueItemResponseDTO.builder()
                    .reservationItemId(resItem.getItemId())
                    .partId(partId)
                    .partNumber(resItem.getPartNumber())
                    .partName(partName)
                    .unit(unit)
                    .quantityIssuedThisTime(issueQty)
                    .quantityReserved(resItem.getQuantityReserved())
                    .totalQuantityIssued(issuedAfter)
                    .quantityRemaining(remaining)
                    .quantityOnHandAfter(onHandAfter)
                    .quantityReservedAfter(reservedAfter)
                    .quantityAvailableAfter(availableAfter)
                    .stockTransactionId(savedTx.getTransactionId())
                    .build());
        }

        issue.setTotalQuantityIssued(totalQtyIssuedThisTime);
        com.mekong.parts.entity.PartOutboundIssue savedIssue = partOutboundIssueRepository.save(issue);

        // Gán issueItemId cho DTO
        Map<UUID, UUID> partToIssueItemId = new HashMap<>();
        if (savedIssue.getItems() != null) {
            for (com.mekong.parts.entity.PartOutboundIssueItem it : savedIssue.getItems()) {
                if (it.getPartId() != null && it.getIssueItemId() != null) {
                    partToIssueItemId.put(it.getPartId(), it.getIssueItemId());
                }
            }
        }
        responseItems.forEach(dto -> dto.setIssueItemId(partToIssueItemId.get(dto.getPartId())));

        // 5. Kiểm tra nếu toàn bộ items trong reservation đã được xuất đủ -> Chuyển sang FULFILLED
        boolean allFulfilled = reservationItems.stream()
                .allMatch(it -> (it.getQuantityIssued() != null ? it.getQuantityIssued() : 0) >= it.getQuantityReserved());

        if (allFulfilled) {
            lockedReservation.setStatus(PartReservationStatus.FULFILLED);
        }
        lockedReservation.setUpdatedAt(LocalDateTime.now());
        PartReservation savedReservation = partReservationRepository.save(lockedReservation);

        return com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO.builder()
                .issueId(savedIssue.getIssueId())
                .requestId(savedIssue.getRequestId())
                .jobCardId(savedIssue.getJobCardId())
                .quotationId(savedIssue.getQuotationId())
                .quotationVersion(savedIssue.getQuotationVersion())
                .reservationId(savedReservation.getReservationId())
                .reservationStatus(savedReservation.getStatus())
                .totalItems(responseItems.size())
                .totalQuantityIssued(totalQtyIssuedThisTime)
                .notes(savedIssue.getNotes())
                .performedBy(savedIssue.getPerformedBy())
                .issuedAt(savedIssue.getCreatedAt())
                .items(responseItems)
                .build();
    }

    private com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO buildReplayIssueResponse(
            com.mekong.parts.entity.PartOutboundIssue issue) {
        List<com.mekong.parts.entity.PartOutboundIssueItem> items =
                partOutboundIssueItemRepository.findByIssueIssueId(issue.getIssueId());
        PartReservation res = partReservationRepository.findById(issue.getReservation().getReservationId())
                .orElse(issue.getReservation());

        List<UUID> partIds = items.stream().map(com.mekong.parts.entity.PartOutboundIssueItem::getPartId).collect(Collectors.toList());
        Map<UUID, Part> partMap = partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));
        Map<UUID, PartInventory> invMap = partInventoryRepository.findByPartIdIn(partIds).stream()
                .collect(Collectors.toMap(PartInventory::getPartId, inv -> inv));

        List<PartReservationItem> resItems =
                partReservationItemRepository.findByReservationReservationId(res.getReservationId());
        Map<UUID, PartReservationItem> resItemMap = resItems.stream()
                .collect(Collectors.toMap(PartReservationItem::getPartId, it -> it, (a, b) -> a));

        List<com.mekong.parts.dto.outbound.PartOutboundIssueItemResponseDTO> itemDTOs = new ArrayList<>();
        for (com.mekong.parts.entity.PartOutboundIssueItem it : items) {
            Part part = partMap.get(it.getPartId());
            PartInventory inv = invMap.get(it.getPartId());
            PartReservationItem rItem = resItemMap.get(it.getPartId());

            int onHand = (inv != null && inv.getQuantityOnHand() != null) ? inv.getQuantityOnHand() : 0;
            int reserved = (inv != null && inv.getQuantityReserved() != null) ? inv.getQuantityReserved() : 0;
            int available = Math.max(0, onHand - reserved);
            int totalIssued = (rItem != null && rItem.getQuantityIssued() != null) ? rItem.getQuantityIssued() : it.getQuantityIssued();
            int rQty = rItem != null ? rItem.getQuantityReserved() : it.getQuantityIssued();
            int remaining = Math.max(0, rQty - totalIssued);

            itemDTOs.add(com.mekong.parts.dto.outbound.PartOutboundIssueItemResponseDTO.builder()
                    .issueItemId(it.getIssueItemId())
                    .reservationItemId(it.getReservationItemId())
                    .partId(it.getPartId())
                    .partNumber(it.getPartNumber())
                    .partName(part != null ? part.getPartName() : "N/A")
                    .unit(part != null ? part.getUnit() : "Cái")
                    .quantityIssuedThisTime(it.getQuantityIssued())
                    .quantityReserved(rQty)
                    .totalQuantityIssued(totalIssued)
                    .quantityRemaining(remaining)
                    .quantityOnHandAfter(onHand)
                    .quantityReservedAfter(reserved)
                    .quantityAvailableAfter(available)
                    .stockTransactionId(null)
                    .build());
        }

        return com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO.builder()
                .issueId(issue.getIssueId())
                .requestId(issue.getRequestId())
                .jobCardId(issue.getJobCardId())
                .quotationId(issue.getQuotationId())
                .quotationVersion(issue.getQuotationVersion())
                .reservationId(res.getReservationId())
                .reservationStatus(res.getStatus())
                .totalItems(itemDTOs.size())
                .totalQuantityIssued(issue.getTotalQuantityIssued())
                .notes(issue.getNotes())
                .performedBy(issue.getPerformedBy())
                .issuedAt(issue.getCreatedAt())
                .items(itemDTOs)
                .build();
    }

    @Override
    @Transactional
    public com.mekong.parts.dto.PartBackorderHoldReleaseResponseDTO releaseBackorderHold(
            UUID jobCardId,
            com.mekong.parts.dto.PartBackorderHoldReleaseRequestDTO request) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("jobCardId không được để trống");
        }
        if (request == null) {
            throw new IllegalArgumentException("request không được để trống");
        }
        if (request.getRequestId() == null) {
            throw new IllegalArgumentException("requestId không được để trống (khóa Idempotency)");
        }

        // Cấp độ 0: Advisory lock trên Job Card
        acquireAdvisoryLock("JC-" + jobCardId);

        // Kiểm tra Idempotency qua bảng allocation audit ledger
        if (partBackorderHoldAllocationRepository != null &&
                partBackorderHoldAllocationRepository.existsByReasonContaining(request.getRequestId().toString())) {
            log.info("Phát hiện request giải phóng Backorder Hold lặp lại cùng requestId: {}", request.getRequestId());
            return com.mekong.parts.dto.PartBackorderHoldReleaseResponseDTO.builder()
                    .jobCardId(jobCardId)
                    .status("ALREADY_RELEASED")
                    .totalQuantityReleased(0)
                    .releasedAt(LocalDateTime.now(ZoneOffset.UTC))
                    .reason(request.getReason() != null ? request.getReason() : "IDEMPOTENT_REPLAY")
                    .notes(request.getNotes())
                    .items(Collections.emptyList())
                    .build();
        }

        if (partBackorderHoldRepository == null) {
            throw new IllegalStateException("PartBackorderHoldRepository chưa được cấu hình");
        }

        // Cấp độ 2: Khóa bi quan các phiếu hold của Job Card
        List<com.mekong.parts.entity.PartBackorderHold> holds =
                partBackorderHoldRepository.findByJobCardIdAndStatusForUpdate(jobCardId, com.mekong.parts.dto.PartBackorderHoldStatus.HELD);

        if (request.getHoldId() != null) {
            holds = holds.stream().filter(h -> Objects.equals(h.getHoldId(), request.getHoldId())).toList();
        }
        if (request.getPartId() != null) {
            holds = holds.stream().filter(h -> Objects.equals(h.getPartId(), request.getPartId())).toList();
        }

        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);

        if (holds.isEmpty()) {
            return com.mekong.parts.dto.PartBackorderHoldReleaseResponseDTO.builder()
                    .jobCardId(jobCardId)
                    .status("ALREADY_RELEASED")
                    .totalQuantityReleased(0)
                    .releasedAt(now)
                    .reason(request.getReason() != null ? request.getReason() : "NO_ACTIVE_HOLDS")
                    .notes(request.getNotes())
                    .items(Collections.emptyList())
                    .build();
        }

        // Sắp xếp partId tăng dần để triệt tiêu Deadlock (Level 3 Canonical Lock)
        List<UUID> partIds = holds.stream()
                .map(com.mekong.parts.entity.PartBackorderHold::getPartId)
                .distinct()
                .sorted()
                .toList();

        Map<UUID, PartInventory> invMap = new HashMap<>();
        Map<UUID, Part> partMap = new HashMap<>();
        for (UUID pid : partIds) {
            PartInventory inv = partInventoryRepository.findByPartIdForUpdate(pid)
                    .orElseThrow(() -> new IllegalStateException("Không tìm thấy tồn kho cho partId: " + pid));
            invMap.put(pid, inv);
            partRepository.findById(pid).ifPresent(p -> partMap.put(pid, p));
        }

        int totalReleased = 0;
        int requestedReleaseQty = (request.getQuantity() != null && request.getQuantity() > 0) ? request.getQuantity() : Integer.MAX_VALUE;
        int remainingToRelease = requestedReleaseQty;

        List<com.mekong.parts.dto.PartBackorderHoldReleaseItemDTO> itemDTOs = new ArrayList<>();

        for (com.mekong.parts.entity.PartBackorderHold h : holds) {
            if (remainingToRelease <= 0) break;
            int remHeld = h.getRemainingHoldQuantity();
            if (remHeld <= 0) continue;

            int toRel = Math.min(remainingToRelease, remHeld);
            h.setQuantityReleased(h.getQuantityReleased() + toRel);
            if (h.getRemainingHoldQuantity() == 0) {
                if (h.getQuantityAdopted() > 0) {
                    h.setStatus(com.mekong.parts.dto.PartBackorderHoldStatus.CLOSED);
                } else {
                    h.setStatus(com.mekong.parts.dto.PartBackorderHoldStatus.RELEASED);
                }
            } else {
                h.setStatus(com.mekong.parts.dto.PartBackorderHoldStatus.HELD);
            }
            h.setReleasedAt(now);
            partBackorderHoldRepository.save(h);

            if (partBackorderHoldAllocationRepository != null) {
                partBackorderHoldAllocationRepository.save(com.mekong.parts.entity.PartBackorderHoldAllocation.builder()
                        .holdId(h.getHoldId())
                        .allocationType("RELEASE")
                        .quantity(toRel)
                        .reason("RELEASE:" + request.getRequestId() + ":" + (request.getReason() != null ? request.getReason() : "BACKORDER_HOLD_RELEASED"))
                        .createdAt(now)
                        .build());
            }

            PartInventory inv = invMap.get(h.getPartId());
            int prevReserved = inv.getQuantityReserved() != null ? inv.getQuantityReserved() : 0;
            inv.setQuantityReserved(Math.max(0, prevReserved - toRel));
            partInventoryRepository.save(inv);

            totalReleased += toRel;
            remainingToRelease -= toRel;

            Part p = partMap.get(h.getPartId());
            itemDTOs.add(com.mekong.parts.dto.PartBackorderHoldReleaseItemDTO.builder()
                    .holdId(h.getHoldId())
                    .partId(h.getPartId())
                    .partNumber(p != null ? p.getPartNumber() : null)
                    .quantityReleased(toRel)
                    .remainingHeldQuantity(h.getRemainingHoldQuantity())
                    .status(h.getStatus())
                    .build());
        }

        return com.mekong.parts.dto.PartBackorderHoldReleaseResponseDTO.builder()
                .jobCardId(jobCardId)
                .status("RELEASED")
                .totalQuantityReleased(totalReleased)
                .releasedAt(now)
                .reason(request.getReason() != null ? request.getReason() : "MANUAL_OR_JOB_CARD_CANCELLED")
                .notes(request.getNotes())
                .items(itemDTOs)
                .build();
    }
}
