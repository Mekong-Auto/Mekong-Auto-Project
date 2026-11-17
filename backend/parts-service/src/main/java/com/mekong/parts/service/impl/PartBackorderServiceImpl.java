package com.mekong.parts.service.impl;

import com.mekong.parts.client.OemFactoryClient;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.backorder.PartBackorderCreateRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemResponseDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;
import com.mekong.parts.dto.oem.OemPartsOrderResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.PartBackorderService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Cài đặt xử lý nghiệp vụ đơn đặt hàng bù (Backorder) cho Lệnh sửa chữa xưởng.
 */
@Service
public class PartBackorderServiceImpl implements PartBackorderService {

    private static final Logger log = LoggerFactory.getLogger(PartBackorderServiceImpl.class);
    private static final UUID SYSTEM_ACTOR_UUID = UUID.fromString("00000000-0000-0000-0000-000000000000");

    private final PartPurchaseOrderRepository purchaseOrderRepository;
    private final PartPOItemRepository poItemRepository;
    private final PartRepository partRepository;
    private final OemFactoryClient oemFactoryClient;

    public PartBackorderServiceImpl(PartPurchaseOrderRepository purchaseOrderRepository,
                                   PartPOItemRepository poItemRepository,
                                   PartRepository partRepository,
                                   OemFactoryClient oemFactoryClient) {
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.poItemRepository = poItemRepository;
        this.partRepository = partRepository;
        this.oemFactoryClient = oemFactoryClient;
    }

    @Override
    @Transactional
    public PartBackorderResponseDTO createJobCardBackorder(UUID jobCardId, PartBackorderCreateRequestDTO request) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("Mã Lệnh sửa chữa (jobCardId) không được để trống");
        }
        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách phụ tùng cần đặt bù không được để trống");
        }

        // 1. Kiểm tra Idempotency Retry qua requestId nếu client cung cấp
        String poNumber;
        if (request.getRequestId() != null) {
            poNumber = generateDeterministicPoNumber(request.getRequestId());
            Optional<PartPurchaseOrder> existingPoOpt = purchaseOrderRepository.findByPoNumber(poNumber);
            if (existingPoOpt.isPresent()) {
                log.info("Phát hiện request tạo Backorder lặp lại cùng requestId: {}, trả về đơn hiện hữu: {}",
                        request.getRequestId(), poNumber);
                return mapToResponse(existingPoOpt.get(), jobCardId);
            }
        } else {
            poNumber = generateUniquePoNumber();
        }

        // 2. Tra cứu phụ tùng theo mã part_number
        List<String> requestedPartNumbers = request.getItems().stream()
                .map(PartBackorderItemRequestDTO::getPartNumber)
                .filter(Objects::nonNull)
                .map(String::trim)
                .distinct()
                .toList();

        List<Part> foundParts = partRepository.findByPartNumberIn(requestedPartNumbers);
        Map<String, Part> partMap = foundParts.stream()
                .collect(Collectors.toMap(Part::getPartNumber, p -> p));

        // Kiểm tra mã phụ tùng không tồn tại
        for (String pn : requestedPartNumbers) {
            if (!partMap.containsKey(pn)) {
                throw new ResourceNotFoundException("Mã phụ tùng không tồn tại trong danh mục: " + pn);
            }
        }

        // 3. Xác định ngày dự kiến giao hàng (expectedDeliveryDate)
        LocalDate deliveryDate = request.getExpectedDeliveryDate();
        if (deliveryDate == null) {
            // Thử lấy thông tin ngày dự kiến từ Mockoon OEM (best-effort, không ném lỗi nếu OEM offline)
            OemPartsOrderResponseDTO oemResponse = oemFactoryClient.placeOrder(Map.of(
                    "referenceId", jobCardId.toString(),
                    "items", requestedPartNumbers
            ));
            if (oemResponse != null && oemResponse.getExpectedDelivery() != null) {
                try {
                    deliveryDate = LocalDate.parse(oemResponse.getExpectedDelivery().trim());
                } catch (Exception ex) {
                    log.debug("Không thể phân tích ngày dự kiến từ OEM: {}", oemResponse.getExpectedDelivery());
                }
            }
            if (deliveryDate == null) {
                deliveryDate = LocalDate.now(ZoneOffset.UTC).plusDays(7);
            }
        }

        // 4. Tạo bản ghi PartPurchaseOrder
        UUID createdBy = request.getCreatedBy() != null ? request.getCreatedBy() : SYSTEM_ACTOR_UUID;
        PartPurchaseOrder purchaseOrder = PartPurchaseOrder.builder()
                .poNumber(poNumber)
                .createdBy(createdBy)
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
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
        PartPurchaseOrder savedPo = purchaseOrderRepository.save(purchaseOrder);
        log.info("Tạo đơn đặt hàng bù (Backorder) thành công: poNumber={}, poId={}, jobCardId={}",
                savedPo.getPoNumber(), savedPo.getPoId(), jobCardId);

        return mapToResponse(savedPo, jobCardId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PartBackorderResponseDTO> getJobCardBackorders(UUID jobCardId) {
        if (jobCardId == null) {
            throw new IllegalArgumentException("Mã Lệnh sửa chữa (jobCardId) không được để trống");
        }
        List<PartPurchaseOrder> orders = purchaseOrderRepository.findByJobCardId(jobCardId);
        return orders.stream()
                .map(po -> mapToResponse(po, jobCardId))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PartBackorderResponseDTO> getAllBackorders(PartPurchaseOrderStatus status) {
        List<PartPurchaseOrder> orders = purchaseOrderRepository.findAllWithFilter(status);
        return orders.stream()
                .map(po -> mapToResponse(po, null))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PartBackorderResponseDTO getBackorderById(UUID poId) {
        if (poId == null) {
            throw new IllegalArgumentException("Mã đơn đặt hàng (poId) không được để trống");
        }
        PartPurchaseOrder po = purchaseOrderRepository.findById(poId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn đặt hàng phụ tùng với ID: " + poId));
        return mapToResponse(po, null);
    }

    // --- Private Helper Methods ---

    private String generateDeterministicPoNumber(UUID requestId) {
        // Sinh mã PO tối đa 32 ký tự theo chuẩn VARCHAR(32)
        String cleanUuid = requestId.toString().replace("-", "").toUpperCase();
        return "BO-" + cleanUuid.substring(0, 24);
    }

    private String generateUniquePoNumber() {
        long timestamp = System.currentTimeMillis();
        int randomSuffix = (int) (Math.random() * 9000 + 1000);
        return "BO-" + timestamp + "-" + randomSuffix;
    }

    private PartBackorderResponseDTO mapToResponse(PartPurchaseOrder po, UUID filterJobCardId) {
        // Thu thập các partId để map tên và mã phụ tùng
        Set<UUID> partIds = po.getItems().stream()
                .map(PartPOItem::getPartId)
                .collect(Collectors.toSet());
        Map<UUID, Part> partEntityMap = partRepository.findAllById(partIds).stream()
                .collect(Collectors.toMap(Part::getPartId, p -> p));

        List<PartBackorderItemResponseDTO> itemDTOs = new ArrayList<>();
        int totalOrdered = 0;
        int totalReceived = 0;
        UUID targetJobCard = null;

        for (PartPOItem item : po.getItems()) {
            // Nếu có lọc theo jobCardId và dòng này không thuộc jobCard đó thì bỏ qua (nếu hiển thị cấp job card)
            if (filterJobCardId != null && item.getTargetJobCardId() != null
                    && !filterJobCardId.equals(item.getTargetJobCardId())) {
                continue;
            }

            Part p = partEntityMap.get(item.getPartId());
            String partNum = p != null ? p.getPartNumber() : "UNKNOWN";
            String partNm = p != null ? p.getPartName() : "Không xác định";

            int ordered = item.getQuantityOrdered() != null ? item.getQuantityOrdered() : 0;
            int received = item.getQuantityReceived() != null ? item.getQuantityReceived() : 0;
            int pending = Math.max(0, ordered - received);

            totalOrdered += ordered;
            totalReceived += received;
            if (item.getTargetJobCardId() != null) {
                targetJobCard = item.getTargetJobCardId();
            }

            itemDTOs.add(PartBackorderItemResponseDTO.builder()
                    .poItemId(item.getPoItemId())
                    .partId(item.getPartId())
                    .partNumber(partNum)
                    .partName(partNm)
                    .quantityOrdered(ordered)
                    .quantityReceived(received)
                    .quantityPending(pending)
                    .targetJobCardId(item.getTargetJobCardId())
                    .targetPartRequestId(item.getTargetPartRequestId())
                    .build());
        }

        return PartBackorderResponseDTO.builder()
                .poId(po.getPoId())
                .poNumber(po.getPoNumber())
                .orderStatus(po.getOrderStatus())
                .expectedDeliveryDate(po.getExpectedDeliveryDate())
                .createdBy(po.getCreatedBy())
                .createdAt(po.getCreatedAt())
                .targetJobCardId(targetJobCard)
                .totalItems(itemDTOs.size())
                .totalQuantityOrdered(totalOrdered)
                .totalQuantityReceived(totalReceived)
                .items(itemDTOs)
                .build();
    }
}
