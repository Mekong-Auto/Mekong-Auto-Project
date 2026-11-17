package com.mekong.parts.service.impl;

import com.mekong.parts.client.OemFactoryClient;
import com.mekong.parts.common.exception.PartPurchaseOrderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.oem.OemPartsOrderResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderItemRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderItemResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.PartPurchaseOrderService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Cài đặt xử lý nghiệp vụ đơn đặt mua phụ tùng từ nhà máy OEM (OEM Purchase Orders).
 * Phục vụ bổ sung kho đại lý 3S (Stock Replenishment), hoàn toàn không gắn với Job Card xưởng.
 */
@Service
public class PartPurchaseOrderServiceImpl implements PartPurchaseOrderService {

    private static final Logger log = LoggerFactory.getLogger(PartPurchaseOrderServiceImpl.class);
    private static final UUID SYSTEM_ACTOR_UUID = UUID.fromString("00000000-0000-0000-0000-000000000000");

    private final PartPurchaseOrderRepository purchaseOrderRepository;
    private final PartPOItemRepository poItemRepository;
    private final PartRepository partRepository;
    private final OemFactoryClient oemFactoryClient;

    @PersistenceContext
    private EntityManager entityManager;

    @Autowired
    public PartPurchaseOrderServiceImpl(PartPurchaseOrderRepository purchaseOrderRepository,
                                       PartPOItemRepository poItemRepository,
                                       PartRepository partRepository,
                                       OemFactoryClient oemFactoryClient,
                                       EntityManager entityManager) {
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.poItemRepository = poItemRepository;
        this.partRepository = partRepository;
        this.oemFactoryClient = oemFactoryClient;
        this.entityManager = entityManager;
    }

    public PartPurchaseOrderServiceImpl(PartPurchaseOrderRepository purchaseOrderRepository,
                                       PartPOItemRepository poItemRepository,
                                       PartRepository partRepository,
                                       OemFactoryClient oemFactoryClient) {
        this(purchaseOrderRepository, poItemRepository, partRepository, oemFactoryClient, null);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PartPurchaseOrderResponseDTO createPurchaseOrder(PartPurchaseOrderCreateRequestDTO request) {
        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách phụ tùng cần đặt hàng không được để trống");
        }

        // 1. Tra cứu và xác thực phụ tùng theo mã part_number
        List<String> requestedPartNumbers = request.getItems().stream()
                .map(PartPurchaseOrderItemRequestDTO::getPartNumber)
                .filter(Objects::nonNull)
                .map(String::trim)
                .distinct()
                .toList();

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
            acquireAdvisoryLock("OEM-PO-" + request.getRequestId());

            poNumber = generateDeterministicPoNumber(request.getRequestId());
            Optional<PartPurchaseOrder> existingPoOpt = purchaseOrderRepository.findByPoNumber(poNumber);
            if (existingPoOpt.isPresent()) {
                PartPurchaseOrder existingPo = existingPoOpt.get();
                validatePurchaseOrderPayloadMatch(existingPo, request);
                log.info("Phát hiện request tạo OEM PO lặp lại cùng requestId và payload: {}, trả về đơn hiện hữu: {}",
                        request.getRequestId(), poNumber);
                return mapToResponse(existingPo);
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
            oemPayload.put("notes", request.getNotes() != null ? request.getNotes() : "Đơn đặt hàng phụ tùng bổ sung kho: " + poNumber);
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

        // 5. Tạo các dòng PartPOItem: TUYỆT ĐỐI KHÔNG GẮN target_job_card_id hoặc target_part_request_id
        for (PartPurchaseOrderItemRequestDTO itemReq : request.getItems()) {
            Part part = partMap.get(itemReq.getPartNumber().trim());
            PartPOItem poItem = PartPOItem.builder()
                    .partId(part.getPartId())
                    .quantityOrdered(itemReq.getQuantity())
                    .quantityReceived(0)
                    .targetJobCardId(null)
                    .targetPartRequestId(null)
                    .build();
            purchaseOrder.addItem(poItem);
        }

        // 6. Lưu đơn đặt hàng vào database (ACID)
        try {
            PartPurchaseOrder savedPo = purchaseOrderRepository.save(purchaseOrder);
            log.info("Tạo đơn mua hàng OEM bổ sung kho thành công: poNumber={}, poId={}, status={}, totalItems={}",
                    savedPo.getPoNumber(), savedPo.getPoId(), savedPo.getOrderStatus(), savedPo.getItems().size());
            return mapToResponse(savedPo);
        } catch (DataIntegrityViolationException dive) {
            // Xử lý race condition khi 2 request cùng requestId chạy đồng thời
            if (request.getRequestId() != null) {
                Optional<PartPurchaseOrder> concurrentPo = purchaseOrderRepository.findByPoNumber(poNumber);
                if (concurrentPo.isPresent()) {
                    log.info("Race condition resolved: trả về đơn đã được tạo bởi luồng đồng thời cho poNumber: {}", poNumber);
                    return mapToResponse(concurrentPo.get());
                }
            }
            throw dive;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Page<PartPurchaseOrderResponseDTO> getPurchaseOrders(PartPurchaseOrderStatus status,
                                                                LocalDate fromDate,
                                                                LocalDate toDate,
                                                                Pageable pageable) {
        LocalDateTime startDateTime = fromDate != null ? fromDate.atStartOfDay() : null;
        LocalDateTime endDateTime = toDate != null ? toDate.plusDays(1).atStartOfDay() : null;

        log.debug("Tra cứu danh sách đơn mua hàng OEM: status={}, fromDate={}, toDate={}, pageable={}",
                status, fromDate, toDate, pageable);

        Page<PartPurchaseOrder> page = purchaseOrderRepository.findStockReplenishmentOrders(
                status, startDateTime, endDateTime, pageable);

        return page.map(this::mapToResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public PartPurchaseOrderResponseDTO getPurchaseOrderById(UUID poId) {
        if (poId == null) {
            throw new IllegalArgumentException("Mã đơn mua hàng poId không được để trống");
        }

        log.debug("Tra cứu chi tiết đơn mua hàng OEM với poId: {}", poId);

        PartPurchaseOrder po = purchaseOrderRepository.findStockReplenishmentOrderById(poId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Không tìm thấy đơn mua hàng OEM bổ sung kho với poId: " + poId));

        return mapToResponse(po);
    }

    /**
     * Khóa Advisory Lock ở mức PostgreSQL Transaction để serialize các race condition của cùng requestId.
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
     * Xác minh tính nhất quán giữa request tạo OEM PO mới với đơn đã tồn tại cùng requestId.
     */
    private void validatePurchaseOrderPayloadMatch(PartPurchaseOrder existingPo, PartPurchaseOrderCreateRequestDTO request) {
        List<PartPOItem> existingItems = existingPo.getItems();

        // Đơn mua hàng kho OEM phải có 100% item không gắn Job Card
        boolean hasJobCard = existingItems.stream()
                .anyMatch(it -> it.getTargetJobCardId() != null);
        if (hasJobCard) {
            throw new PartPurchaseOrderConflictException(String.format(
                    "requestId %s đã tồn tại nhưng thuộc về Đơn đặt bù xe xưởng (Backorder) (Payload Mismatch). Vui lòng sử dụng requestId mới.",
                    request.getRequestId()));
        }

        if (existingItems.size() != request.getItems().size()) {
            throw new PartPurchaseOrderConflictException(String.format(
                    "requestId %s đã tồn tại với số lượng dòng phụ tùng khác (đơn cũ: %d dòng, request mới: %d dòng) (Payload Mismatch). Vui lòng sử dụng requestId mới.",
                    request.getRequestId(), existingItems.size(), request.getItems().size()));
        }

        Map<UUID, Integer> existingItemQty = existingItems.stream()
                .collect(Collectors.toMap(PartPOItem::getPartId, PartPOItem::getQuantityOrdered));

        List<String> partNumbers = request.getItems().stream()
                .map(PartPurchaseOrderItemRequestDTO::getPartNumber)
                .filter(Objects::nonNull)
                .map(String::trim)
                .toList();
        Map<String, Part> partMap = partRepository.findByPartNumberIn(partNumbers).stream()
                .collect(Collectors.toMap(Part::getPartNumber, p -> p));

        for (PartPurchaseOrderItemRequestDTO reqItem : request.getItems()) {
            Part part = partMap.get(reqItem.getPartNumber().trim());
            if (part == null) {
                throw new PartPurchaseOrderConflictException("Payload Mismatch: mã phụ tùng không khớp");
            }
            Integer existQty = existingItemQty.get(part.getPartId());
            if (existQty == null || !existQty.equals(reqItem.getQuantity())) {
                throw new PartPurchaseOrderConflictException(String.format(
                        "requestId %s đã tồn tại với số lượng phụ tùng %s khác (đơn cũ: %s, request mới: %s) (Payload Mismatch).",
                        request.getRequestId(), reqItem.getPartNumber(), existQty, reqItem.getQuantity()));
            }
        }
    }

    /**
     * Sinh mã số đơn PO ngẫu nhiên khi client không cung cấp requestId.
     */
    private String generateUniquePoNumber() {
        return generateDeterministicPoNumber(UUID.randomUUID());
    }

    /**
     * Sinh mã số đơn PO tất định (Deterministic) từ 128 bit của requestId bằng Base36.
     * Độ dài luôn là 28 ký tự (prefix 'PO-' + 25 ký tự Base36), bảo toàn 100% entropy của UUID.
     */
    private String generateDeterministicPoNumber(UUID requestId) {
        ByteBuffer bb = ByteBuffer.wrap(new byte[16]);
        bb.putLong(requestId.getMostSignificantBits());
        bb.putLong(requestId.getLeastSignificantBits());
        byte[] bytes = bb.array();

        BigInteger bigInt = new BigInteger(1, bytes);
        String base36 = bigInt.toString(36).toUpperCase();
        String paddedBase36 = String.format("%25s", base36).replace(' ', '0');

        return "PO-" + paddedBase36;
    }

    /**
     * Ánh xạ thực thể PartPurchaseOrder sang DTO phản hồi.
     */
    private PartPurchaseOrderResponseDTO mapToResponse(PartPurchaseOrder po) {
        List<PartPOItem> poItems = po.getItems();

        Set<UUID> partIds = poItems.stream()
                .map(PartPOItem::getPartId)
                .collect(Collectors.toSet());

        Map<UUID, Part> partMap = partIds.isEmpty()
                ? Collections.emptyMap()
                : partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));

        List<PartPurchaseOrderItemResponseDTO> itemDTOs = poItems.stream()
                .map(it -> {
                    Part part = partMap.get(it.getPartId());
                    String partNumber = part != null ? part.getPartNumber() : "N/A";
                    String partName = part != null ? part.getPartName() : "N/A";
                    int ordered = it.getQuantityOrdered() != null ? it.getQuantityOrdered() : 0;
                    int received = it.getQuantityReceived() != null ? it.getQuantityReceived() : 0;
                    int pending = Math.max(0, ordered - received);

                    return PartPurchaseOrderItemResponseDTO.builder()
                            .poItemId(it.getPoItemId())
                            .partId(it.getPartId())
                            .partNumber(partNumber)
                            .partName(partName)
                            .quantityOrdered(ordered)
                            .quantityReceived(received)
                            .quantityPending(pending)
                            .build();
                })
                .toList();

        int totalOrdered = itemDTOs.stream()
                .mapToInt(PartPurchaseOrderItemResponseDTO::getQuantityOrdered)
                .sum();
        int totalReceived = itemDTOs.stream()
                .mapToInt(PartPurchaseOrderItemResponseDTO::getQuantityReceived)
                .sum();

        return PartPurchaseOrderResponseDTO.builder()
                .poId(po.getPoId())
                .poNumber(po.getPoNumber())
                .orderStatus(po.getOrderStatus())
                .expectedDeliveryDate(po.getExpectedDeliveryDate())
                .createdBy(po.getCreatedBy())
                .totalItems(itemDTOs.size())
                .totalQuantityOrdered(totalOrdered)
                .totalQuantityReceived(totalReceived)
                .createdAt(po.getCreatedAt())
                .items(itemDTOs)
                .build();
    }
}
