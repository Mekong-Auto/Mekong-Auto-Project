package com.mekong.parts.service.impl;

import com.mekong.parts.client.OemFactoryClient;
import com.mekong.parts.common.exception.PartPurchaseOrderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.oem.OemPartsOrderResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderItemRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderItemResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveItemRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveItemResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import com.mekong.parts.service.PartPurchaseOrderService;
import com.mekong.parts.service.StockCostCalculator;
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

import java.math.BigDecimal;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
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
    private final PartInventoryRepository partInventoryRepository;
    private final PartStockTransactionRepository partStockTransactionRepository;
    private final OemFactoryClient oemFactoryClient;

    @PersistenceContext
    private EntityManager entityManager;

    @Autowired
    public PartPurchaseOrderServiceImpl(PartPurchaseOrderRepository purchaseOrderRepository,
                                        PartPOItemRepository poItemRepository,
                                        PartRepository partRepository,
                                        PartInventoryRepository partInventoryRepository,
                                        PartStockTransactionRepository partStockTransactionRepository,
                                        OemFactoryClient oemFactoryClient,
                                        EntityManager entityManager) {
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.poItemRepository = poItemRepository;
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
        this.partStockTransactionRepository = partStockTransactionRepository;
        this.oemFactoryClient = oemFactoryClient;
        this.entityManager = entityManager;
    }

    public PartPurchaseOrderServiceImpl(PartPurchaseOrderRepository purchaseOrderRepository,
                                        PartPOItemRepository poItemRepository,
                                        PartRepository partRepository,
                                        PartInventoryRepository partInventoryRepository,
                                        PartStockTransactionRepository partStockTransactionRepository,
                                        OemFactoryClient oemFactoryClient) {
        this(purchaseOrderRepository, poItemRepository, partRepository, partInventoryRepository,
                partStockTransactionRepository, oemFactoryClient, null);
    }

    public PartPurchaseOrderServiceImpl(PartPurchaseOrderRepository purchaseOrderRepository,
                                        PartPOItemRepository poItemRepository,
                                        PartRepository partRepository,
                                        OemFactoryClient oemFactoryClient) {
        this(purchaseOrderRepository, poItemRepository, partRepository, null, null, oemFactoryClient, null);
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

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PartPurchaseOrderReceiveResponseDTO receivePurchaseOrder(UUID poId, PartPurchaseOrderReceiveRequestDTO request) {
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
        for (PartPurchaseOrderReceiveItemRequestDTO itemReq : request.getItems()) {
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
            acquireAdvisoryLock("RCV-OEM-" + request.getRequestId());

            // Kiểm tra Idempotency bền vững qua bảng part_stock_transactions
            String refNoCheck = "RCV-OEM-" + request.getRequestId();
            List<PartStockTransaction> existingTxs = partStockTransactionRepository.findByReferenceNumber(refNoCheck);
            if (!existingTxs.isEmpty()) {
                PartPurchaseOrder existingPo = purchaseOrderRepository.findById(poId)
                        .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn mua hàng PO với ID: " + poId));
                validateReceivePayloadMatch(existingPo, existingTxs, request);
                log.info("Phát hiện request nhận hàng OEM lặp lại cùng requestId và payload: {}, trả về kết quả đã xử lý",
                        request.getRequestId());
                return replayReceiveResponse(existingPo, existingTxs, request);
            }
        }

        // 3. Khóa bi quan PO trước (PESSIMISTIC_WRITE)
        PartPurchaseOrder po = purchaseOrderRepository.findByIdForUpdate(poId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn mua hàng OEM với ID: " + poId));

        // Kiểm tra bảo đảm đây là đơn mua hàng OEM bổ sung kho, không phải Backorder xe xưởng
        boolean isOemPo = po.getPoNumber() != null && po.getPoNumber().startsWith("PO-")
                && po.getItems().stream().noneMatch(it -> it.getTargetJobCardId() != null || it.getTargetPartRequestId() != null);
        if (!isOemPo) {
            throw new ResourceNotFoundException("Đơn hàng với ID " + poId + " không phải là đơn mua hàng OEM bổ sung kho");
        }

        // Kiểm tra tính hợp lệ của trạng thái đơn hàng
        if (po.getOrderStatus() == PartPurchaseOrderStatus.CANCELLED) {
            throw new IllegalStateException(
                    "Đơn đặt hàng đã bị hủy (CANCELLED), không thể nhận hàng vào kho.");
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

        List<String> partNumbersToLookup = request.getItems().stream()
                .map(PartPurchaseOrderReceiveItemRequestDTO::getPartNumber)
                .filter(Objects::nonNull)
                .map(String::trim)
                .toList();
        Map<String, Part> partByNumber = partNumbersToLookup.isEmpty()
                ? Collections.emptyMap()
                : partRepository.findByPartNumberIn(partNumbersToLookup).stream()
                .collect(Collectors.toMap(p -> p.getPartNumber().toUpperCase(), p -> p));

        record OemReceiveItemPair(PartPurchaseOrderReceiveItemRequestDTO requestItem, PartPOItem poItem, Part part) {}
        List<OemReceiveItemPair> pairs = new ArrayList<>();

        for (PartPurchaseOrderReceiveItemRequestDTO itemReq : request.getItems()) {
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
                throw new IllegalArgumentException("Phụ tùng " + identifier + " không thuộc về đơn mua hàng PO " + po.getPoNumber());
            }

            int alreadyReceived = matchedPoItem.getQuantityReceived() != null ? matchedPoItem.getQuantityReceived() : 0;
            int remaining = matchedPoItem.getQuantityOrdered() - alreadyReceived;
            if (itemReq.getQuantity() > remaining) {
                String pn = itemReq.getPartNumber() != null ? itemReq.getPartNumber() : matchedPoItem.getPartId().toString();
                throw new IllegalArgumentException(String.format(
                        "Số lượng nhận (%d) vượt quá số lượng đặt còn lại (%d) của phụ tùng %s. Đã nhận trước đó: %d/%d.",
                        itemReq.getQuantity(), remaining, pn, alreadyReceived, matchedPoItem.getQuantityOrdered()));
            }

            UUID pid = matchedPoItem.getPartId();
            Part part = partRepository.findById(pid)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + pid));

            pairs.add(new OemReceiveItemPair(itemReq, matchedPoItem, part));
        }

        // 5. Khóa bi quan Part và PartInventory theo thứ tự partId tăng dần để triệt tiêu Deadlock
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
                    .orElseGet(() -> {
                        log.info("Phụ tùng {} chưa có bản ghi tồn kho, tự động tạo mới khi nhận hàng OEM", pid);
                        PartInventory newInv = PartInventory.builder()
                                .partId(pid)
                                .warehouseLocation("KHO-A-01-K1")
                                .quantityOnHand(0)
                                .quantityReserved(0)
                                .build();
                        return partInventoryRepository.save(newInv);
                    });
            lockedPartMap.put(pid, lockedPart);
            lockedInventoryMap.put(pid, lockedInventory);
        }

        // 6. Thực hiện cập nhật tồn kho, tính giá vốn và ghi nhật ký giao dịch kho
        List<PartPurchaseOrderReceiveItemResponseDTO> responseItems = new ArrayList<>();
        int totalQtyReceivedThisTime = 0;
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);

        String refNo = request.getRequestId() != null
                ? "RCV-OEM-" + request.getRequestId()
                : (request.getReferenceNumber() != null && !request.getReferenceNumber().isBlank()
                ? request.getReferenceNumber().trim()
                : "RCV-OEM-" + po.getPoNumber());
        if (refNo.length() > 64) {
            refNo = refNo.substring(0, 64);
        }

        for (OemReceiveItemPair pair : pairs) {
            PartPurchaseOrderReceiveItemRequestDTO itemReq = pair.requestItem();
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

            // Cập nhật số lượng tồn kho (chỉ tăng quantity_on_hand, KHÔNG đổi quantity_reserved)
            int prevOnHand = inventory.getQuantityOnHand();
            int newOnHand = prevOnHand + qtyThisTime;
            inventory.setQuantityOnHand(newOnHand);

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
            String itemNotes = String.format("OEM PO: %s (id: %s) | Đợt nhận: %d %s | %s",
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

            responseItems.add(PartPurchaseOrderReceiveItemResponseDTO.builder()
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

        // 7. Cập nhật trạng thái đơn mua hàng PO
        boolean allFullyReceived = po.getItems().stream()
                .allMatch(it -> (it.getQuantityReceived() != null ? it.getQuantityReceived() : 0) >= it.getQuantityOrdered());

        if (allFullyReceived) {
            po.setOrderStatus(PartPurchaseOrderStatus.RECEIVED);
        } else {
            po.setOrderStatus(PartPurchaseOrderStatus.IN_TRANSIT);
        }
        purchaseOrderRepository.save(po);

        log.info("Nhận hàng OEM PO thành công: poNumber={}, poId={}, status={}, itemsReceived={}, totalQty={}",
                po.getPoNumber(), po.getPoId(), po.getOrderStatus(), responseItems.size(), totalQtyReceivedThisTime);

        return PartPurchaseOrderReceiveResponseDTO.builder()
                .poId(po.getPoId())
                .poNumber(po.getPoNumber())
                .orderStatus(po.getOrderStatus())
                .receivedAt(now)
                .referenceNumber(refNo)
                .notes(request.getNotes())
                .performedBy(request.getPerformedBy())
                .fullyReceived(allFullyReceived)
                .totalQuantityReceivedThisTime(totalQtyReceivedThisTime)
                .items(responseItems)
                .build();
    }

    private void validateReceivePayloadMatch(PartPurchaseOrder existingPo,
                                            List<PartStockTransaction> existingTxs,
                                            PartPurchaseOrderReceiveRequestDTO request) {
        if (existingTxs.size() != request.getItems().size()) {
            throw new PartPurchaseOrderConflictException(String.format(
                    "requestId %s đã được xử lý với số dòng phụ tùng khác (đã nhận: %d dòng, request mới: %d dòng) (Payload Mismatch).",
                    request.getRequestId(), existingTxs.size(), request.getItems().size()));
        }

        Map<UUID, Integer> txQtyByPartId = existingTxs.stream()
                .collect(Collectors.toMap(PartStockTransaction::getPartId, PartStockTransaction::getQuantityChanged));

        for (PartPurchaseOrderReceiveItemRequestDTO itemReq : request.getItems()) {
            UUID partId = itemReq.getPartId();
            if (partId == null && itemReq.getPartNumber() != null) {
                Part p = partRepository.findByPartNumber(itemReq.getPartNumber().trim()).orElse(null);
                if (p != null) partId = p.getPartId();
            }
            if (partId == null && itemReq.getPoItemId() != null) {
                PartPOItem poItem = poItemRepository.findById(itemReq.getPoItemId()).orElse(null);
                if (poItem != null) partId = poItem.getPartId();
            }
            if (partId == null || !txQtyByPartId.containsKey(partId)) {
                throw new PartPurchaseOrderConflictException(String.format(
                        "requestId %s đã tồn tại nhưng phụ tùng không khớp (Payload Mismatch).", request.getRequestId()));
            }
            if (!txQtyByPartId.get(partId).equals(itemReq.getQuantity())) {
                throw new PartPurchaseOrderConflictException(String.format(
                        "requestId %s đã tồn tại với số lượng nhận khác (đã nhận: %d, request mới: %d) (Payload Mismatch).",
                        request.getRequestId(), txQtyByPartId.get(partId), itemReq.getQuantity()));
            }
        }
    }

    private PartPurchaseOrderReceiveResponseDTO replayReceiveResponse(PartPurchaseOrder po,
                                                                      List<PartStockTransaction> existingTxs,
                                                                      PartPurchaseOrderReceiveRequestDTO request) {
        Set<UUID> partIds = existingTxs.stream()
                .map(PartStockTransaction::getPartId)
                .collect(Collectors.toSet());
        Map<UUID, Part> partMap = partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));
        Map<UUID, PartInventory> invMap = partInventoryRepository.findByPartIdIn(partIds).stream()
                .collect(Collectors.toMap(PartInventory::getPartId, p -> p));
        Map<UUID, PartPOItem> poItemByPartId = po.getItems().stream()
                .collect(Collectors.toMap(PartPOItem::getPartId, it -> it, (a, b) -> a));

        List<PartPurchaseOrderReceiveItemResponseDTO> items = new ArrayList<>();
        int totalQty = 0;

        for (PartStockTransaction tx : existingTxs) {
            Part part = partMap.get(tx.getPartId());
            PartInventory inv = invMap.get(tx.getPartId());
            PartPOItem poItem = poItemByPartId.get(tx.getPartId());

            int qty = tx.getQuantityChanged();
            totalQty += qty;
            int received = poItem != null && poItem.getQuantityReceived() != null ? poItem.getQuantityReceived() : qty;
            int ordered = poItem != null ? poItem.getQuantityOrdered() : qty;
            int remaining = Math.max(0, ordered - received);
            int onHand = inv != null ? inv.getQuantityOnHand() : tx.getBalanceQuantity();
            int reserved = inv != null ? inv.getQuantityReserved() : 0;

            items.add(PartPurchaseOrderReceiveItemResponseDTO.builder()
                    .poItemId(poItem != null ? poItem.getPoItemId() : null)
                    .partId(tx.getPartId())
                    .partNumber(part != null ? part.getPartNumber() : "N/A")
                    .partName(part != null ? part.getPartName() : "N/A")
                    .quantityReceivedThisTime(qty)
                    .totalQuantityReceived(received)
                    .quantityOrdered(ordered)
                    .remainingQuantity(remaining)
                    .previousQuantityOnHand(Math.max(0, onHand - qty))
                    .newQuantityOnHand(onHand)
                    .quantityAvailable(onHand - reserved)
                    .previousUnitCost(tx.getUnitCost())
                    .newUnitCost(tx.getBalanceUnitCost())
                    .warehouseLocation(tx.getWarehouseLocation())
                    .stockTransactionId(tx.getTransactionId())
                    .build());
        }

        boolean fullyReceived = po.getOrderStatus() == PartPurchaseOrderStatus.RECEIVED;

        return PartPurchaseOrderReceiveResponseDTO.builder()
                .poId(po.getPoId())
                .poNumber(po.getPoNumber())
                .orderStatus(po.getOrderStatus())
                .receivedAt(existingTxs.get(0).getCreatedAt())
                .referenceNumber(existingTxs.get(0).getReferenceNumber())
                .notes(request.getNotes())
                .performedBy(request.getPerformedBy())
                .fullyReceived(fullyReceived)
                .totalQuantityReceivedThisTime(totalQty)
                .items(items)
                .build();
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
