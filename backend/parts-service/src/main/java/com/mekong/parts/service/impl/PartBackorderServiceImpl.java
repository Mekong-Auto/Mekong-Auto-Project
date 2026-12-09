package com.mekong.parts.service.impl;

import com.mekong.parts.client.OemFactoryClient;
import com.mekong.parts.common.exception.PartBackorderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.PartReservationStatus;
import com.mekong.parts.dto.backorder.PartBackorderCancelRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderCreateRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemResponseDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveItemResponseDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveResponseDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;
import com.mekong.parts.dto.oem.OemPartsOrderResponseDTO;
import com.mekong.parts.entity.JobCardPart;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.entity.PartReservation;
import com.mekong.parts.entity.PartReservationItem;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.JobCardPartRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartReservationItemRepository;
import com.mekong.parts.repository.PartReservationRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import com.mekong.parts.service.PartBackorderService;
import com.mekong.parts.service.StockCostCalculator;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Cài đặt xử lý nghiệp vụ đơn đặt hàng bù (Backorder) cho Lệnh sửa chữa xưởng.
 * Hỗ trợ tạo đơn đặt bù (V06) và nhận hàng từng phần / toàn bộ vào kho (V07).
 */
@Service
public class PartBackorderServiceImpl implements PartBackorderService {

    private static final Logger log = LoggerFactory.getLogger(PartBackorderServiceImpl.class);
    private static final UUID SYSTEM_ACTOR_UUID = UUID.fromString("00000000-0000-0000-0000-000000000000");

    private final PartPurchaseOrderRepository purchaseOrderRepository;
    private final PartPOItemRepository poItemRepository;
    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;
    private final PartStockTransactionRepository partStockTransactionRepository;
    private final OemFactoryClient oemFactoryClient;
    private final JobCardPartRepository jobCardPartRepository;
    private final PartReservationRepository partReservationRepository;
    private final PartReservationItemRepository partReservationItemRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.mekong.parts.repository.PartBackorderHoldRepository partBackorderHoldRepository;

    @PersistenceContext
    private EntityManager entityManager;

    @org.springframework.beans.factory.annotation.Autowired
    public PartBackorderServiceImpl(PartPurchaseOrderRepository purchaseOrderRepository,
                                   PartPOItemRepository poItemRepository,
                                   PartRepository partRepository,
                                   PartInventoryRepository partInventoryRepository,
                                   PartStockTransactionRepository partStockTransactionRepository,
                                   OemFactoryClient oemFactoryClient,
                                   EntityManager entityManager,
                                   JobCardPartRepository jobCardPartRepository,
                                   PartReservationRepository partReservationRepository,
                                   PartReservationItemRepository partReservationItemRepository) {
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.poItemRepository = poItemRepository;
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
        this.partStockTransactionRepository = partStockTransactionRepository;
        this.oemFactoryClient = oemFactoryClient;
        this.entityManager = entityManager;
        this.jobCardPartRepository = jobCardPartRepository;
        this.partReservationRepository = partReservationRepository;
        this.partReservationItemRepository = partReservationItemRepository;
    }

    public PartBackorderServiceImpl(PartPurchaseOrderRepository purchaseOrderRepository,
                                   PartPOItemRepository poItemRepository,
                                   PartRepository partRepository,
                                   PartInventoryRepository partInventoryRepository,
                                   PartStockTransactionRepository partStockTransactionRepository,
                                   OemFactoryClient oemFactoryClient,
                                   EntityManager entityManager) {
        this(purchaseOrderRepository, poItemRepository, partRepository, partInventoryRepository,
                partStockTransactionRepository, oemFactoryClient, entityManager, null, null, null);
    }

    public PartBackorderServiceImpl(PartPurchaseOrderRepository purchaseOrderRepository,
                                   PartPOItemRepository poItemRepository,
                                   PartRepository partRepository,
                                   OemFactoryClient oemFactoryClient) {
        this(purchaseOrderRepository, poItemRepository, partRepository, null, null, oemFactoryClient, null, null, null, null);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PartBackorderResponseDTO createJobCardBackorder(UUID jobCardId, PartBackorderCreateRequestDTO request) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("Mã Lệnh sửa chữa (jobCardId) không được để trống");
        }
        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách phụ tùng cần đặt bù không được để trống");
        }

        // 1. Tra cứu và xác thực phụ tùng theo mã part_number
        List<String> requestedPartNumbers = request.getItems().stream()
                .map(PartBackorderItemRequestDTO::getPartNumber)
                .filter(Objects::nonNull)
                .map(String::trim)
                .distinct()
                .collect(Collectors.toList());

        List<Part> foundParts = partRepository.findByPartNumberIn(requestedPartNumbers);
        Map<String, Part> partMap = foundParts.stream()
                .collect(Collectors.toMap(Part::getPartNumber, p -> p));

        // Kiểm tra nếu có mã phụ tùng không tồn tại trong danh mục
        for (String pn : requestedPartNumbers) {
            if (!partMap.containsKey(pn)) {
                throw new ResourceNotFoundException("Mã phụ tùng không tồn tại trong danh mục: " + pn);
            }
        }

        // 2. Kiểm tra Idempotency Retry qua requestId nếu client cung cấp
        String poNumber;
        if (request.getRequestId() != null) {
            // Khóa Advisory Lock ở mức PostgreSQL Transaction để serialize các race condition của cùng requestId
            acquireAdvisoryLock("PO-" + request.getRequestId());

            poNumber = generateDeterministicPoNumber(request.getRequestId());
            Optional<PartPurchaseOrder> existingPoOpt = purchaseOrderRepository.findByPoNumber(poNumber);
            if (existingPoOpt.isPresent()) {
                PartPurchaseOrder existingPo = existingPoOpt.get();
                validateBackorderPayloadMatch(existingPo, jobCardId, request);
                log.info("Phát hiện request tạo Backorder lặp lại cùng requestId và payload: {}, trả về đơn hiện hữu: {}",
                        request.getRequestId(), poNumber);
                return mapToResponse(existingPo, jobCardId);
            }
        } else {
            poNumber = generateUniquePoNumber();
        }

        // 3. Gửi đơn đặt hàng sang hãng OEM (Best-effort integration)
        OemPartsOrderResponseDTO oemResponse = null;
        try {
            Map<String, Object> oemPayload = new HashMap<>();
            oemPayload.put("referenceId", poNumber);
            oemPayload.put("items", requestedPartNumbers);
            oemPayload.put("notes", "Đặt hàng bù cho Job Card: " + jobCardId);
            oemResponse = oemFactoryClient.placeOrder(oemPayload);
        } catch (Exception ex) {
            log.warn("Lỗi khi kết nối hoặc gửi đơn đặt hàng sang OEM Mockoon: {}", ex.getMessage());
        }

        // Kiểm tra phản hồi xác nhận từ OEM
        boolean oemConfirmed = oemResponse != null
                && "CONFIRMED".equalsIgnoreCase(oemResponse.getStatus());

        PartPurchaseOrderStatus orderStatus = oemConfirmed
                ? PartPurchaseOrderStatus.ORDERED_FACTORY
                : PartPurchaseOrderStatus.DRAFT;

        // Xác định ETA (Expected Delivery Date):
        LocalDate deliveryDate = request.getExpectedDeliveryDate();
        if (deliveryDate == null && oemConfirmed && oemResponse.getExpectedDelivery() != null) {
            try {
                deliveryDate = LocalDate.parse(oemResponse.getExpectedDelivery().trim());
            } catch (Exception ex) {
                log.debug("Không thể phân tích ngày dự kiến từ phản hồi OEM: {}", oemResponse.getExpectedDelivery());
            }
        }

        // 4. Tạo bản ghi PartPurchaseOrder
        UUID createdBy = request.getCreatedBy() != null ? request.getCreatedBy() : SYSTEM_ACTOR_UUID;
        PartPurchaseOrder purchaseOrder = PartPurchaseOrder.builder()
                .poNumber(poNumber)
                .createdBy(createdBy)
                .orderStatus(orderStatus)
                .expectedDeliveryDate(deliveryDate)
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();

        // 5. Tạo các dòng PartPOItem gắn với target_job_card_id
        for (PartBackorderItemRequestDTO itemReq : request.getItems()) {
            Part part = partMap.get(itemReq.getPartNumber().trim());
            PartPOItem poItem = PartPOItem.builder()
                    .partId(part.getPartId())
                    .quantityOrdered(itemReq.getQuantity())
                    .quantityReceived(0)
                    .targetJobCardId(jobCardId)
                    .targetPartRequestId(itemReq.getTargetPartRequestId())
                    .build();
            purchaseOrder.addItem(poItem);
        }

        // Lưu đơn đặt hàng vào database (ACID)
        try {
            PartPurchaseOrder savedPo = purchaseOrderRepository.save(purchaseOrder);
            log.info("Tạo đơn đặt hàng bù (Backorder) thành công: poNumber={}, poId={}, jobCardId={}, status={}",
                    savedPo.getPoNumber(), savedPo.getPoId(), jobCardId, savedPo.getOrderStatus());
            return mapToResponse(savedPo, jobCardId);
        } catch (DataIntegrityViolationException dive) {
            // Xử lý race condition khi 2 request cùng requestId chạy đồng thời
            if (request.getRequestId() != null) {
                Optional<PartPurchaseOrder> concurrentPo = purchaseOrderRepository.findByPoNumber(poNumber);
                if (concurrentPo.isPresent()) {
                    log.info("Race condition resolved: trả về đơn đã được tạo bởi luồng đồng thời cho poNumber: {}", poNumber);
                    return mapToResponse(concurrentPo.get(), jobCardId);
                }
            }
            throw dive;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<PartBackorderResponseDTO> getJobCardBackorders(UUID jobCardId) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("jobCardId không được để trống");
        }
        List<PartPurchaseOrder> pos = purchaseOrderRepository.findByJobCardId(jobCardId);
        return pos.stream()
                .map(po -> mapToResponse(po, jobCardId))
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<PartBackorderResponseDTO> getAllBackorders(PartPurchaseOrderStatus status) {
        List<PartPurchaseOrder> pos = purchaseOrderRepository.findAllWithFilter(status);
        return pos.stream()
                .map(po -> mapToResponse(po, null))
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public PartBackorderResponseDTO getBackorderById(UUID poId) {
        if (poId == null) {
            throw new IllegalArgumentException("poId không được để trống");
        }
        PartPurchaseOrder po = purchaseOrderRepository.findById(poId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn đặt hàng bù với ID: " + poId));
        return mapToResponse(po, null);
    }

    /**
     * Hủy đơn đặt hàng bù (Backorder) khi phụ tùng chưa về kho (Case B: DRAFT hoặc ORDERED_FACTORY).
     * Hỗ trợ Idempotent khi đơn đã ở trạng thái CANCELLED.
     * Từ chối (409 Conflict) nếu đơn đã chuyển sang IN_TRANSIT hoặc RECEIVED, hoặc không phải Backorder.
     */
    @Override
    @Transactional(rollbackFor = Exception.class)
    public PartBackorderResponseDTO cancelBackorder(UUID poId, PartBackorderCancelRequestDTO request) {
        if (poId == null) {
            throw new IllegalArgumentException("poId không được để trống");
        }

        PartPurchaseOrder po = purchaseOrderRepository.findByIdForUpdate(poId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn đặt hàng bù với ID: " + poId));

        boolean isBackorder = po.getItems() != null && po.getItems().stream()
                .anyMatch(it -> it.getTargetJobCardId() != null || it.getTargetPartRequestId() != null);
        if (!isBackorder) {
            throw new PartBackorderConflictException(
                    "Đơn đặt hàng " + po.getPoNumber() + " là đơn nhập kho thông thường (Stock Replenishment), không phải Backorder theo Job Card.");
        }

        if (po.getOrderStatus() == PartPurchaseOrderStatus.CANCELLED) {
            log.info("Đơn Backorder {} đã ở trạng thái CANCELLED, trả về kết quả Idempotent", po.getPoNumber());
            return mapToResponse(po, null);
        }

        if (po.getOrderStatus() == PartPurchaseOrderStatus.IN_TRANSIT
                || po.getOrderStatus() == PartPurchaseOrderStatus.RECEIVED) {
            throw new PartBackorderConflictException(
                    "Không thể hủy đơn Backorder " + po.getPoNumber() + " đang ở trạng thái "
                            + po.getOrderStatus() + " vì hàng đã/đang được giao về kho.");
        }

        String rawReason = request != null ? request.getCancelReason() : null;
        String trimmedReason = (rawReason != null && !rawReason.trim().isEmpty()) ? rawReason.trim() : null;
        if (trimmedReason != null && trimmedReason.length() > 500) {
            throw new IllegalArgumentException("Lý do hủy đơn Backorder không được vượt quá 500 ký tự");
        }

        po.setOrderStatus(PartPurchaseOrderStatus.CANCELLED);
        po.setCancelledAt(LocalDateTime.now(ZoneOffset.UTC));
        po.setCancelReason(trimmedReason);

        PartPurchaseOrder saved = purchaseOrderRepository.save(po);
        log.info("Đã hủy đơn Backorder {} (poId={}, cancelledBy={}, reason={})",
                saved.getPoNumber(), saved.getPoId(),
                request != null ? request.getCancelledBy() : null, trimmedReason);
        return mapToResponse(saved, null);
    }

    /**
     * Nhận hàng từ đơn Backorder về kho (hỗ trợ nhận từng phần hoặc toàn bộ).
     * Áp dụng khóa bi quan có thứ tự chống Deadlock, tính lại giá vốn bình quân gia quyền và ghi nhận stock transaction.
     */
    @Override
    @Transactional(rollbackFor = Exception.class)
    public PartBackorderReceiveResponseDTO receiveBackorder(UUID poId, PartBackorderReceiveRequestDTO request) {
        if (poId == null) {
            throw new IllegalArgumentException("poId không được để trống");
        }
        if (request == null) {
            throw new IllegalArgumentException("Dữ liệu nhận hàng (request body) không được để trống");
        }
        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách phụ tùng nhận kho không được để trống");
        }

        // 1. Kiểm tra trùng lặp các dòng phụ tùng trong request
        Set<String> uniqueIdentifiers = new HashSet<>();
        for (PartBackorderReceiveItemRequestDTO itemReq : request.getItems()) {
            String key = itemReq.getPoItemId() != null
                    ? "ID:" + itemReq.getPoItemId()
                    : (itemReq.getPartNumber() != null
                    ? "PN:" + itemReq.getPartNumber().trim().toUpperCase()
                    : (itemReq.getPartId() != null ? "PART:" + itemReq.getPartId() : null));
            if (key != null && !uniqueIdentifiers.add(key)) {
                throw new IllegalArgumentException("Trùng lặp phụ tùng trong cùng một yêu cầu nhận hàng: " + key);
            }
        }

        // 2. Khóa Advisory Lock ở mức PostgreSQL Transaction nếu có requestId
        if (request.getRequestId() != null) {
            acquireAdvisoryLock("RCV-" + request.getRequestId());

            // Kiểm tra Idempotency bền vững qua bảng part_stock_transactions
            String refNoCheck = "RCV-" + request.getRequestId();
            List<PartStockTransaction> existingTxs = partStockTransactionRepository.findByReferenceNumber(refNoCheck);
            if (!existingTxs.isEmpty()) {
                PartPurchaseOrder existingPo = purchaseOrderRepository.findById(poId)
                        .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn đặt hàng PO với ID: " + poId));
                validateReceivePayloadMatch(existingPo, existingTxs, request);
                log.info("Phát hiện request nhận hàng lặp lại cùng requestId và payload: {}, trả về kết quả đã xử lý",
                        request.getRequestId());
                return replayReceiveResponse(existingPo, existingTxs, request);
            }
        }

        // 3. Khóa bi quan PO trước (PESSIMISTIC_WRITE)
        PartPurchaseOrder po = purchaseOrderRepository.findByIdForUpdate(poId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn đặt hàng PO với ID: " + poId));

        // Kiểm tra tính hợp lệ của trạng thái đơn hàng
        if (po.getOrderStatus() == PartPurchaseOrderStatus.CANCELLED) {
            throw new PartBackorderConflictException(
                    "Đơn đặt hàng bù đã bị hủy (CANCELLED), không thể nhận hàng vào kho.");
        }
        if (po.getOrderStatus() == PartPurchaseOrderStatus.DRAFT) {
            throw new IllegalStateException(
                    "Không thể nhận hàng cho đơn đặt hàng đang ở trạng thái DRAFT. Đơn phải được gửi sang hãng (ORDERED_FACTORY hoặc IN_TRANSIT) trước khi nhận kho.");
        }
        if (po.getOrderStatus() == PartPurchaseOrderStatus.RECEIVED) {
            throw new IllegalStateException(
                    "Đơn đặt hàng đã hoàn thành nhận hàng đủ (RECEIVED), không thể nhận thêm.");
        }

        // 4. Đối chiếu các dòng chi tiết phụ tùng cần nhận với danh sách trong PO
        Map<Integer, PartPOItem> poItemById = po.getItems().stream()
                .collect(Collectors.toMap(PartPOItem::getPoItemId, it -> it));
        Map<UUID, PartPOItem> poItemByPartId = po.getItems().stream()
                .collect(Collectors.toMap(PartPOItem::getPartId, it -> it, (a, b) -> a));

        // Map phụ tùng theo part_number để hỗ trợ nhận qua partNumber
        List<String> partNumbersToLookup = request.getItems().stream()
                .map(PartBackorderReceiveItemRequestDTO::getPartNumber)
                .filter(Objects::nonNull)
                .map(String::trim)
                .toList();
        Map<String, Part> partByNumber = partNumbersToLookup.isEmpty()
                ? Collections.emptyMap()
                : partRepository.findByPartNumberIn(partNumbersToLookup).stream()
                .collect(Collectors.toMap(p -> p.getPartNumber().toUpperCase(), p -> p));

        // Cấu trúc dữ liệu nội bộ ghép cặp RequestItem với PartPOItem và Part
        record ReceiveItemPair(PartBackorderReceiveItemRequestDTO requestItem, PartPOItem poItem, Part part) {}
        List<ReceiveItemPair> pairs = new ArrayList<>();

        for (PartBackorderReceiveItemRequestDTO itemReq : request.getItems()) {
            if (itemReq.getQuantity() == null || itemReq.getQuantity() <= 0) {
                throw new IllegalArgumentException("Số lượng nhận kho phải lớn hơn 0");
            }
            if (itemReq.getUnitCost() == null || itemReq.getUnitCost().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Đơn giá vốn đợt nhập không được để trống hoặc âm");
            }

            PartPOItem matchedPoItem = null;
            if (itemReq.getPoItemId() != null) {
                matchedPoItem = poItemById.get(itemReq.getPoItemId());
            } else if (itemReq.getPartId() != null) {
                matchedPoItem = poItemByPartId.get(itemReq.getPartId());
            } else if (itemReq.getPartNumber() != null) {
                Part p = partByNumber.get(itemReq.getPartNumber().trim().toUpperCase());
                if (p != null) {
                    matchedPoItem = poItemByPartId.get(p.getPartId());
                }
            }

            if (matchedPoItem == null) {
                String identifier = itemReq.getPartNumber() != null
                        ? itemReq.getPartNumber()
                        : (itemReq.getPartId() != null ? itemReq.getPartId().toString() : String.valueOf(itemReq.getPoItemId()));
                throw new IllegalArgumentException("Phụ tùng " + identifier + " không thuộc về đơn đặt hàng PO " + po.getPoNumber());
            }

            // Kiểm tra số lượng còn lại của dòng PO: không được nhận vượt quá quantity_ordered - quantity_received
            int alreadyReceived = matchedPoItem.getQuantityReceived() != null ? matchedPoItem.getQuantityReceived() : 0;
            int remaining = matchedPoItem.getQuantityOrdered() - alreadyReceived;
            if (itemReq.getQuantity() > remaining) {
                String pn = itemReq.getPartNumber() != null ? itemReq.getPartNumber() : matchedPoItem.getPartId().toString();
                throw new IllegalArgumentException(String.format(
                        "Số lượng nhận (%d) vượt quá số lượng đặt còn lại (%d) của phụ tùng %s. Đã nhận trước đó: %d/%d.",
                        itemReq.getQuantity(), remaining, pn, alreadyReceived, matchedPoItem.getQuantityOrdered()));
            }

            // Tìm entity Part
            UUID pid = matchedPoItem.getPartId();
            Part part = partRepository.findById(pid)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + pid));

            pairs.add(new ReceiveItemPair(itemReq, matchedPoItem, part));
        }

        // Level 0 trong hệ thống khóa: Khóa Advisory Lock trên các Job Card mục tiêu theo thứ tự tăng dần
        List<UUID> targetJobCardIds = pairs.stream()
                .map(p -> p.poItem().getTargetJobCardId())
                .filter(Objects::nonNull)
                .distinct()
                .sorted()
                .toList();
        targetJobCardIds.forEach(jcId -> acquireAdvisoryLock("JC-" + jcId));

        // Level 2 trong hệ thống khóa: Khóa bi quan PartReservation ACTIVE hiện hữu của các Job Card TRƯỚC khi khóa tồn kho
        // Thứ tự khóa đồng bộ toàn hệ thống: Advisory(JobCard) -> PO -> PartReservation -> PartInventory -> Part
        Map<UUID, PartReservation> activeReservationCache = new HashMap<>();
        if (partReservationRepository != null) {
            for (UUID jcId : targetJobCardIds) {
                List<PartReservation> activeList = partReservationRepository
                        .findByJobCardIdAndStatus(jcId, PartReservationStatus.ACTIVE);
                if (!activeList.isEmpty()) {
                    PartReservation lockedRes = partReservationRepository
                            .findByIdForUpdate(activeList.get(0).getReservationId())
                            .orElse(activeList.get(0));
                    activeReservationCache.put(jcId, lockedRes);
                }
            }
        }

        // Level 3 trong hệ thống khóa: Khóa bi quan Part và PartInventory theo thứ tự partId tăng dần để triệt tiêu Deadlock
        List<UUID> distinctPartIds = pairs.stream()
                .map(p -> p.part().getPartId())
                .distinct()
                .sorted()
                .toList();

        Map<UUID, Part> lockedPartMap = new HashMap<>();
        Map<UUID, PartInventory> lockedInventoryMap = new HashMap<>();

        for (UUID pid : distinctPartIds) {
            Part lockedPart = partRepository.findByIdForUpdate(pid)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + pid));
            PartInventory lockedInventory = partInventoryRepository.findByPartIdForUpdate(pid)
                    .orElseThrow(() -> new IllegalStateException(
                            "Phụ tùng chưa có bản ghi tồn kho trong part_inventory. Cần khởi tạo tồn kho trước khi nhận hàng (part_id: " + pid + ")"));
            lockedPartMap.put(pid, lockedPart);
            lockedInventoryMap.put(pid, lockedInventory);
        }

        // 6. Thực hiện cập nhật tồn kho, tính giá vốn, Auto-Hold cho Job Card và ghi nhật ký giao dịch kho
        List<PartBackorderReceiveItemResponseDTO> responseItems = new ArrayList<>();
        int totalQtyReceivedThisTime = 0;
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);

        String refNo = request.getRequestId() != null
                ? "RCV-" + request.getRequestId()
                : (request.getReferenceNumber() != null && !request.getReferenceNumber().isBlank()
                ? request.getReferenceNumber().trim()
                : "RCV-PO-" + po.getPoNumber());
        if (refNo.length() > 64) {
            refNo = refNo.substring(0, 64);
        }

        for (ReceiveItemPair pair : pairs) {
            PartBackorderReceiveItemRequestDTO itemReq = pair.requestItem();
            PartPOItem poItem = pair.poItem();
            Part part = lockedPartMap.get(poItem.getPartId());
            PartInventory inventory = lockedInventoryMap.get(poItem.getPartId());

            int qtyThisTime = itemReq.getQuantity();
            totalQtyReceivedThisTime += qtyThisTime;

            // Tính giá vốn bình quân gia quyền mới theo chuẩn StockCostCalculator
            BigDecimal prevUnitCost = part.getUnitCost();
            BigDecimal newUnitCost = StockCostCalculator.validateAndCalculateNewCost(
                    inventory.getQuantityOnHand(),
                    prevUnitCost,
                    qtyThisTime,
                    itemReq.getUnitCost(),
                    part.getRetailPrice()
            );

            // Cập nhật giá vốn trong parts
            part.setUnitCost(newUnitCost);
            partRepository.save(part);

            // Cập nhật số lượng tồn kho (tăng quantity_on_hand)
            int prevOnHand = inventory.getQuantityOnHand();
            int newOnHand = prevOnHand + qtyThisTime;
            inventory.setQuantityOnHand(newOnHand);

            // Auto-Hold: Tự động bảo vệ hàng cho đúng Job Card mục tiêu trong cùng Transaction
            UUID targetJobCardId = poItem.getTargetJobCardId();
            UUID targetPartRequestId = poItem.getTargetPartRequestId();
            int holdQty = 0;

            if (targetJobCardId != null && partReservationRepository != null) {
                // 1. Xác định nhu cầu còn thiếu thực tế của Job Card (Không fallback quantity_ordered khi không có căn cứ)
                JobCardPart targetJobCardPart = null;
                if (targetPartRequestId != null && jobCardPartRepository != null) {
                    targetJobCardPart = jobCardPartRepository.findById(targetPartRequestId)
                            .filter(jcp -> Objects.equals(jcp.getJobCardId(), targetJobCardId) && Objects.equals(jcp.getPartId(), part.getPartId()))
                            .orElse(null);
                }
                if (targetJobCardPart == null && jobCardPartRepository != null) {
                    List<JobCardPart> jcpList = jobCardPartRepository.findByJobCardId(targetJobCardId);
                    targetJobCardPart = jcpList.stream()
                            .filter(jcp -> Objects.equals(jcp.getPartId(), part.getPartId()))
                            .findFirst()
                            .orElse(null);
                }

                // Tra cứu phiếu giữ chỗ ACTIVE hiện hữu cho Job Card (đã được khóa bi quan ở Level 2)
                PartReservation activeRes = activeReservationCache.get(targetJobCardId);

                int currentlyHeldUnissued = 0;
                PartReservationItem resItemForPart = null;
                if (activeRes != null && activeRes.getItems() != null) {
                    resItemForPart = activeRes.getItems().stream()
                            .filter(it -> Objects.equals(it.getPartId(), part.getPartId()))
                            .findFirst()
                            .orElse(null);
                    if (resItemForPart != null) {
                        int rQty = resItemForPart.getQuantityReserved() != null ? resItemForPart.getQuantityReserved() : 0;
                        int iQty = resItemForPart.getQuantityIssued() != null ? resItemForPart.getQuantityIssued() : 0;
                        currentlyHeldUnissued += Math.max(0, rQty - iQty);
                    }
                }

                // Cộng dồn lượng đã được giữ bởi các PartBackorderHold (HELD) chưa được adopt
                if (partBackorderHoldRepository != null) {
                    List<com.mekong.parts.entity.PartBackorderHold> existingHolds = partBackorderHoldRepository
                            .findByJobCardIdAndStatus(targetJobCardId, com.mekong.parts.dto.PartBackorderHoldStatus.HELD);
                    int holdTotal = existingHolds.stream()
                            .filter(h -> Objects.equals(h.getPartId(), part.getPartId()))
                            .mapToInt(com.mekong.parts.entity.PartBackorderHold::getRemainingHoldQuantity)
                            .sum();
                    currentlyHeldUnissued += holdTotal;
                }

                int totalRemainingNeeded = 0;
                if (targetJobCardPart != null) {
                    if (targetJobCardPart.getStatus() != JobCardPartStatus.ISSUED
                            && targetJobCardPart.getStatus() != JobCardPartStatus.RETURNED) {
                        int requested = targetJobCardPart.getQuantityRequested() != null ? targetJobCardPart.getQuantityRequested() : 0;
                        int issued = targetJobCardPart.getQuantityIssued() != null ? targetJobCardPart.getQuantityIssued() : 0;
                        totalRemainingNeeded = Math.max(0, requested - issued);
                    }
                } else if (resItemForPart != null) {
                    // Nếu không có JobCardPart nhưng có reservation item thuộc active quotation reservation
                    int rQty = resItemForPart.getQuantityReserved() != null ? resItemForPart.getQuantityReserved() : 0;
                    int iQty = resItemForPart.getQuantityIssued() != null ? resItemForPart.getQuantityIssued() : 0;
                    totalRemainingNeeded = Math.max(0, rQty - iQty);
                } else if (poItem.getTargetJobCardId() != null && poItem.getQuantityOrdered() != null) {
                    if (poItemRepository != null) {
                        List<PartPOItem> jcPoItems = poItemRepository.findByTargetJobCardId(targetJobCardId);
                        totalRemainingNeeded = jcPoItems.stream()
                                .filter(it -> Objects.equals(it.getPartId(), part.getPartId()))
                                .mapToInt(it -> it.getQuantityOrdered() != null ? it.getQuantityOrdered() : 0)
                                .sum();
                    }
                    if (totalRemainingNeeded == 0) {
                        totalRemainingNeeded = poItem.getQuantityOrdered();
                    }
                }

                // 2. Tính số lượng Auto-Hold: Chỉ giữ lượng thiếu thực tế
                int netShortage = Math.max(0, totalRemainingNeeded - currentlyHeldUnissued);
                holdQty = Math.min(qtyThisTime, netShortage);

                if (holdQty > 0) {
                    int prevReserved = inventory.getQuantityReserved() != null ? inventory.getQuantityReserved() : 0;
                    inventory.setQuantityReserved(prevReserved + holdQty);

                    if (activeRes != null) {
                        if (resItemForPart != null) {
                            resItemForPart.setQuantityReserved(resItemForPart.getQuantityReserved() + holdQty);
                            if (partReservationItemRepository != null) {
                                partReservationItemRepository.save(resItemForPart);
                            }
                        } else {
                            PartReservationItem newItem = PartReservationItem.builder()
                                    .reservation(activeRes)
                                    .partId(part.getPartId())
                                    .partNumber(part.getPartNumber())
                                    .quantityReserved(holdQty)
                                    .quantityIssued(0)
                                    .createdAt(now)
                                    .build();
                            activeRes.addItem(newItem);
                            if (partReservationItemRepository != null) {
                                partReservationItemRepository.save(newItem);
                            }
                        }
                        activeRes.setUpdatedAt(now);
                        activeRes = partReservationRepository.save(activeRes);
                        activeReservationCache.put(targetJobCardId, activeRes);

                        log.info("Auto-Hold vào Quotation Reservation thành công cho Job Card {} (Quotation: {}, v{}): partId={}, partNumber={}, holdQty={}, totalReserved={}",
                                targetJobCardId, activeRes.getQuotationId(), activeRes.getQuotationVersion(),
                                part.getPartId(), part.getPartNumber(), holdQty, inventory.getQuantityReserved());
                    } else if (partBackorderHoldRepository != null) {
                        // Tạo phiếu giữ hàng độc lập PartBackorderHold không dùng quotationId/version giả!
                        com.mekong.parts.entity.PartBackorderHold hold = com.mekong.parts.entity.PartBackorderHold.builder()
                                .jobCardId(targetJobCardId)
                                .poId(po.getPoId())
                                .poItemId(poItem.getPoItemId())
                                .partId(part.getPartId())
                                .quantityHeld(holdQty)
                                .quantityAdopted(0)
                                .quantityReleased(0)
                                .status(com.mekong.parts.dto.PartBackorderHoldStatus.HELD)
                                .notes("BACKORDER_HOLD:PO-" + po.getPoNumber())
                                .createdAt(now)
                                .build();
                        partBackorderHoldRepository.save(hold);
                        log.info("Đã tạo PartBackorderHold độc lập cho Job Card {}: holdId={}, partId={}, qtyHeld={}, totalReserved={}",
                                targetJobCardId, hold.getHoldId(), part.getPartId(), holdQty, inventory.getQuantityReserved());
                    }

                    if (targetJobCardPart != null && jobCardPartRepository != null) {
                        if (currentlyHeldUnissued + holdQty >= totalRemainingNeeded) {
                            targetJobCardPart.setStatus(JobCardPartStatus.RESERVED);
                            jobCardPartRepository.save(targetJobCardPart);
                        }
                    }
                }
            }

            if (itemReq.getWarehouseLocation() != null && !itemReq.getWarehouseLocation().isBlank()) {
                inventory.setWarehouseLocation(itemReq.getWarehouseLocation().trim());
            }
            partInventoryRepository.save(inventory);

            // Cập nhật quantity_received trong parts_po_items
            int prevReceived = poItem.getQuantityReceived() != null ? poItem.getQuantityReceived() : 0;
            int newReceived = prevReceived + qtyThisTime;
            poItem.setQuantityReceived(newReceived);
            poItemRepository.save(poItem);

            // Ghi nhật ký giao dịch kho (Audit Trail) với TYPE_INBOUND_PO
            String itemNotes = String.format("PO: %s (id: %s) | Đợt nhận: %d %s | %s",
                    po.getPoNumber(), po.getPoId(), qtyThisTime,
                    part.getUnit() != null ? part.getUnit() : "Cái",
                    request.getNotes() != null ? request.getNotes().trim() : "");
            if (itemNotes.length() > 255) {
                itemNotes = itemNotes.substring(0, 255);
            }

            PartStockTransaction tx = PartStockTransaction.builder()
                    .transactionType(PartStockTransaction.TYPE_INBOUND_PO)
                    .partId(part.getPartId())
                    .referenceNumber(refNo)
                    .quantityChanged(qtyThisTime)
                    .unitCost(itemReq.getUnitCost())
                    .balanceQuantity(newOnHand)
                    .balanceUnitCost(newUnitCost)
                    .warehouseLocation(inventory.getWarehouseLocation())
                    .performedBy(request.getPerformedBy())
                    .notes(itemNotes)
                    .createdAt(now)
                    .build();
            PartStockTransaction savedTx = partStockTransactionRepository.save(tx);

            int remainingAfter = poItem.getQuantityOrdered() - newReceived;
            int quantityAvailableAfter = newOnHand - inventory.getQuantityReserved();

            responseItems.add(PartBackorderReceiveItemResponseDTO.builder()
                    .poItemId(poItem.getPoItemId())
                    .partId(part.getPartId())
                    .partNumber(part.getPartNumber())
                    .partName(part.getPartName())
                    .quantityReceivedThisTime(qtyThisTime)
                    .totalQuantityReceived(newReceived)
                    .quantityOrdered(poItem.getQuantityOrdered())
                    .remainingQuantity(remainingAfter)
                    .previousQuantityOnHand(prevOnHand)
                    .newQuantityOnHand(newOnHand)
                    .quantityAvailable(quantityAvailableAfter)
                    .previousUnitCost(prevUnitCost)
                    .newUnitCost(newUnitCost)
                    .warehouseLocation(inventory.getWarehouseLocation())
                    .stockTransactionId(savedTx.getTransactionId())
                    .build());
        }

        // 7. Cập nhật trạng thái đơn hàng PO
        boolean allFullyReceived = po.getItems().stream()
                .allMatch(it -> (it.getQuantityReceived() != null ? it.getQuantityReceived() : 0) >= it.getQuantityOrdered());

        if (allFullyReceived) {
            po.setOrderStatus(PartPurchaseOrderStatus.RECEIVED);
        } else {
            po.setOrderStatus(PartPurchaseOrderStatus.IN_TRANSIT);
        }
        purchaseOrderRepository.save(po);

        UUID targetJobCardId = po.getItems().isEmpty() ? null : po.getItems().get(0).getTargetJobCardId();

        log.info("Nhận hàng Backorder thành công: poNumber={}, poId={}, status={}, itemsReceived={}, totalQty={}",
                po.getPoNumber(), po.getPoId(), po.getOrderStatus(), responseItems.size(), totalQtyReceivedThisTime);

        return PartBackorderReceiveResponseDTO.builder()
                .poId(po.getPoId())
                .poNumber(po.getPoNumber())
                .orderStatus(po.getOrderStatus())
                .targetJobCardId(targetJobCardId)
                .receivedAt(now)
                .referenceNumber(refNo)
                .notes(request.getNotes())
                .performedBy(request.getPerformedBy())
                .fullyReceived(allFullyReceived)
                .totalQuantityReceivedThisTime(totalQtyReceivedThisTime)
                .items(responseItems)
                .build();
    }

    /**
     * Khóa Advisory Lock ở mức PostgreSQL Transaction để đồng bộ hóa race condition.
     */
    private void acquireAdvisoryLock(String lockKey) {
        if (entityManager == null || lockKey == null) {
            return;
        }
        try {
            entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(hashtext(:lockKey))")
                    .setParameter("lockKey", lockKey)
                    .getResultList();
        } catch (Exception ex) {
            log.debug("Advisory lock acquisition note: {}", ex.getMessage());
        }
    }

    /**
     * Xác minh tính nhất quán giữa request tạo Backorder mới với đơn đã tồn tại cùng requestId.
     */
    private void validateBackorderPayloadMatch(PartPurchaseOrder existingPo, UUID jobCardId, PartBackorderCreateRequestDTO request) {
        List<PartPOItem> existingItems = existingPo.getItems();
        boolean jobCardMatches = existingItems.stream()
                .allMatch(it -> Objects.equals(it.getTargetJobCardId(), jobCardId));
        if (!jobCardMatches) {
            throw new PartBackorderConflictException(String.format(
                    "requestId %s đã tồn tại với Lệnh sửa chữa khác (Payload Mismatch). Vui lòng sử dụng requestId mới.",
                    request.getRequestId()));
        }

        if (existingItems.size() != request.getItems().size()) {
            throw new PartBackorderConflictException(String.format(
                    "requestId %s đã tồn tại với số lượng dòng phụ tùng khác (Payload Mismatch). Vui lòng sử dụng requestId mới.",
                    request.getRequestId()));
        }

        Map<UUID, Integer> existingItemQty = existingItems.stream()
                .collect(Collectors.toMap(PartPOItem::getPartId, PartPOItem::getQuantityOrdered));

        List<String> partNumbers = request.getItems().stream()
                .map(PartBackorderItemRequestDTO::getPartNumber)
                .filter(Objects::nonNull)
                .map(String::trim)
                .toList();
        Map<String, Part> partMap = partRepository.findByPartNumberIn(partNumbers).stream()
                .collect(Collectors.toMap(Part::getPartNumber, p -> p));

        for (PartBackorderItemRequestDTO reqItem : request.getItems()) {
            Part part = partMap.get(reqItem.getPartNumber().trim());
            if (part == null) {
                throw new PartBackorderConflictException("Payload Mismatch: mã phụ tùng không khớp");
            }
            Integer existQty = existingItemQty.get(part.getPartId());
            if (existQty == null || !existQty.equals(reqItem.getQuantity())) {
                throw new PartBackorderConflictException(String.format(
                        "requestId %s đã tồn tại với số lượng phụ tùng %s khác (đơn cũ: %s, request mới: %s) (Payload Mismatch).",
                        request.getRequestId(), reqItem.getPartNumber(), existQty, reqItem.getQuantity()));
            }
        }
    }

    /**
     * Xác minh tính nhất quán giữa request nhận hàng mới với các giao dịch đã thực hiện cùng requestId.
     */
    private void validateReceivePayloadMatch(PartPurchaseOrder po, List<PartStockTransaction> existingTxs,
                                            PartBackorderReceiveRequestDTO request) {
        if (existingTxs.size() != request.getItems().size()) {
            throw new PartBackorderConflictException(String.format(
                    "requestId %s đã tồn tại với số lượng dòng nhận hàng khác (Payload Mismatch). Vui lòng sử dụng requestId mới.",
                    request.getRequestId()));
        }

        Map<UUID, PartStockTransaction> txByPartId = existingTxs.stream()
                .collect(Collectors.toMap(PartStockTransaction::getPartId, tx -> tx, (a, b) -> a));

        List<String> partNumbers = request.getItems().stream()
                .map(PartBackorderReceiveItemRequestDTO::getPartNumber)
                .filter(Objects::nonNull)
                .map(String::trim)
                .toList();
        Map<String, Part> partMap = partNumbers.isEmpty()
                ? Collections.emptyMap()
                : partRepository.findByPartNumberIn(partNumbers).stream()
                .collect(Collectors.toMap(p -> p.getPartNumber().toUpperCase(), p -> p));

        for (PartBackorderReceiveItemRequestDTO itemReq : request.getItems()) {
            UUID partId = itemReq.getPartId();
            if (partId == null && itemReq.getPartNumber() != null) {
                Part p = partMap.get(itemReq.getPartNumber().trim().toUpperCase());
                if (p != null) {
                    partId = p.getPartId();
                }
            }
            if (partId == null && itemReq.getPoItemId() != null) {
                for (PartPOItem pi : po.getItems()) {
                    if (Objects.equals(pi.getPoItemId(), itemReq.getPoItemId())) {
                        partId = pi.getPartId();
                        break;
                    }
                }
            }

            PartStockTransaction tx = txByPartId.get(partId);
            if (tx == null) {
                throw new PartBackorderConflictException(String.format(
                        "requestId %s đã tồn tại nhưng không chứa phụ tùng %s (Payload Mismatch).",
                        request.getRequestId(), itemReq.getPartNumber() != null ? itemReq.getPartNumber() : partId));
            }
            if (!Objects.equals(tx.getQuantityChanged(), itemReq.getQuantity())) {
                throw new PartBackorderConflictException(String.format(
                        "requestId %s đã tồn tại với số lượng nhận khác (đã nhận: %d, request mới: %d) (Payload Mismatch).",
                        request.getRequestId(), tx.getQuantityChanged(), itemReq.getQuantity()));
            }
            if (itemReq.getUnitCost() != null && tx.getUnitCost().compareTo(itemReq.getUnitCost()) != 0) {
                throw new PartBackorderConflictException(String.format(
                        "requestId %s đã tồn tại với đơn giá nhận khác (đã nhận: %s, request mới: %s) (Payload Mismatch).",
                        request.getRequestId(), tx.getUnitCost(), itemReq.getUnitCost()));
            }
        }
    }

    /**
     * Tái tạo phản hồi nhận hàng khi client retry với cùng requestId và payload.
     */
    private PartBackorderReceiveResponseDTO replayReceiveResponse(PartPurchaseOrder po,
                                                                 List<PartStockTransaction> existingTxs,
                                                                 PartBackorderReceiveRequestDTO request) {
        List<UUID> partIds = existingTxs.stream().map(PartStockTransaction::getPartId).distinct().toList();
        Map<UUID, Part> partMap = partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));
        Map<UUID, PartInventory> invMap = partInventoryRepository.findByPartIdIn(partIds).stream()
                .collect(Collectors.toMap(PartInventory::getPartId, inv -> inv));
        Map<UUID, PartPOItem> poItemMap = po.getItems().stream()
                .collect(Collectors.toMap(PartPOItem::getPartId, it -> it, (a, b) -> a));

        List<PartBackorderReceiveItemResponseDTO> items = new ArrayList<>();
        int totalQty = 0;

        for (PartStockTransaction tx : existingTxs) {
            Part part = partMap.get(tx.getPartId());
            PartInventory inv = invMap.get(tx.getPartId());
            PartPOItem poItem = poItemMap.get(tx.getPartId());

            int qtyThisTime = tx.getQuantityChanged();
            totalQty += qtyThisTime;
            int onHand = inv != null ? inv.getQuantityOnHand() : tx.getBalanceQuantity();
            int reserved = inv != null ? inv.getQuantityReserved() : 0;
            int available = onHand - reserved;
            int totalRec = poItem != null ? poItem.getQuantityReceived() : qtyThisTime;
            int ordered = poItem != null ? poItem.getQuantityOrdered() : qtyThisTime;
            int remaining = Math.max(0, ordered - totalRec);

            items.add(PartBackorderReceiveItemResponseDTO.builder()
                    .poItemId(poItem != null ? poItem.getPoItemId() : null)
                    .partId(tx.getPartId())
                    .partNumber(part != null ? part.getPartNumber() : "N/A")
                    .partName(part != null ? part.getPartName() : "N/A")
                    .quantityReceivedThisTime(qtyThisTime)
                    .totalQuantityReceived(totalRec)
                    .quantityOrdered(ordered)
                    .remainingQuantity(remaining)
                    .previousQuantityOnHand(tx.getBalanceQuantity() - qtyThisTime)
                    .newQuantityOnHand(tx.getBalanceQuantity())
                    .quantityAvailable(available)
                    .previousUnitCost(part != null ? part.getUnitCost() : tx.getBalanceUnitCost())
                    .newUnitCost(tx.getBalanceUnitCost())
                    .warehouseLocation(tx.getWarehouseLocation())
                    .stockTransactionId(tx.getTransactionId())
                    .build());
        }

        UUID targetJobCardId = po.getItems().isEmpty() ? null : po.getItems().get(0).getTargetJobCardId();
        boolean fullyReceived = po.getOrderStatus() == PartPurchaseOrderStatus.RECEIVED;

        return PartBackorderReceiveResponseDTO.builder()
                .poId(po.getPoId())
                .poNumber(po.getPoNumber())
                .orderStatus(po.getOrderStatus())
                .targetJobCardId(targetJobCardId)
                .receivedAt(existingTxs.get(0).getCreatedAt())
                .referenceNumber(existingTxs.get(0).getReferenceNumber())
                .notes(request.getNotes())
                .performedBy(existingTxs.get(0).getPerformedBy())
                .fullyReceived(fullyReceived)
                .totalQuantityReceivedThisTime(totalQty)
                .items(items)
                .build();
    }

    /**
     * Sinh mã số đơn PO ngẫu nhiên khi client không cung cấp requestId.
     */
    private String generateUniquePoNumber() {
        return generateDeterministicPoNumber(UUID.randomUUID());
    }

    /**
     * Sinh mã số đơn PO tất định (Deterministic) từ 128 bit của requestId bằng Base36.
     * Độ dài luôn là 28 ký tự (prefix 'BO-' + 25 ký tự Base36), bảo toàn 100% entropy của UUID.
     */
    private String generateDeterministicPoNumber(UUID requestId) {
        ByteBuffer bb = ByteBuffer.wrap(new byte[16]);
        bb.putLong(requestId.getMostSignificantBits());
        bb.putLong(requestId.getLeastSignificantBits());
        byte[] bytes = bb.array();

        BigInteger bigInt = new BigInteger(1, bytes);
        String base36 = bigInt.toString(36).toUpperCase();
        String paddedBase36 = String.format("%25s", base36).replace(' ', '0');

        return "BO-" + paddedBase36;
    }

    /**
     * Ánh xạ thực thể PartPurchaseOrder sang DTO phản hồi.
     */
    private PartBackorderResponseDTO mapToResponse(PartPurchaseOrder po, UUID filterJobCardId) {
        List<PartPOItem> poItems = po.getItems();
        if (filterJobCardId != null) {
            poItems = poItems.stream()
                    .filter(it -> Objects.equals(it.getTargetJobCardId(), filterJobCardId))
                    .collect(Collectors.toList());
        }

        Set<UUID> partIds = poItems.stream()
                .map(PartPOItem::getPartId)
                .collect(Collectors.toSet());

        Map<UUID, Part> partMap = partIds.isEmpty()
                ? Collections.emptyMap()
                : partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));

        List<PartBackorderItemResponseDTO> itemDTOs = poItems.stream()
                .map(it -> {
                    Part part = partMap.get(it.getPartId());
                    String partNumber = part != null ? part.getPartNumber() : "N/A";
                    String partName = part != null ? part.getPartName() : "N/A";
                    int ordered = it.getQuantityOrdered() != null ? it.getQuantityOrdered() : 0;
                    int received = it.getQuantityReceived() != null ? it.getQuantityReceived() : 0;
                    int pending = Math.max(0, ordered - received);

                    return PartBackorderItemResponseDTO.builder()
                            .poItemId(it.getPoItemId())
                            .partId(it.getPartId())
                            .partNumber(partNumber)
                            .partName(partName)
                            .quantityOrdered(ordered)
                            .quantityReceived(received)
                            .quantityPending(pending)
                            .targetJobCardId(it.getTargetJobCardId())
                            .targetPartRequestId(it.getTargetPartRequestId())
                            .build();
                })
                .collect(Collectors.toList());

        int totalOrdered = itemDTOs.stream()
                .mapToInt(PartBackorderItemResponseDTO::getQuantityOrdered)
                .sum();
        int totalReceived = itemDTOs.stream()
                .mapToInt(PartBackorderItemResponseDTO::getQuantityReceived)
                .sum();

        UUID targetJobCard = filterJobCardId != null
                ? filterJobCardId
                : (poItems.isEmpty() ? null : poItems.get(0).getTargetJobCardId());

        return PartBackorderResponseDTO.builder()
                .poId(po.getPoId())
                .poNumber(po.getPoNumber())
                .orderStatus(po.getOrderStatus())
                .expectedDeliveryDate(po.getExpectedDeliveryDate())
                .createdBy(po.getCreatedBy())
                .targetJobCardId(targetJobCard)
                .totalItems(itemDTOs.size())
                .totalQuantityOrdered(totalOrdered)
                .totalQuantityReceived(totalReceived)
                .createdAt(po.getCreatedAt())
                .cancelledAt(po.getCancelledAt())
                .cancelReason(po.getCancelReason())
                .items(itemDTOs)
                .build();
    }
}
