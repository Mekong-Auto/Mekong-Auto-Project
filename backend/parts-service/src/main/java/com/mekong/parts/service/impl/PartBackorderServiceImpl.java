package com.mekong.parts.service.impl;

import com.mekong.parts.client.OemFactoryClient;
import com.mekong.parts.common.exception.PartBackorderConflictException;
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
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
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

        // 1. Tra cứu và xác thực phụ tùng theo mã part_number
        List<String> requestedPartNumbers = request.getItems().stream()
                .map(PartBackorderItemRequestDTO::getPartNumber)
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
            poNumber = generateDeterministicPoNumber(request.getRequestId());
            Optional<PartPurchaseOrder> existingPoOpt = purchaseOrderRepository.findByPoNumber(poNumber);
            if (existingPoOpt.isPresent()) {
                PartPurchaseOrder existingPo = existingPoOpt.get();

                // Kiểm tra xem đơn cũ có khớp JobCardId không
                boolean jobCardMatches = existingPo.getItems().stream()
                        .anyMatch(it -> Objects.equals(it.getTargetJobCardId(), jobCardId));

                // Kiểm tra xem đơn cũ có khớp danh sách phụ tùng và số lượng không
                Map<UUID, Integer> existingItemMap = existingPo.getItems().stream()
                        .collect(Collectors.toMap(PartPOItem::getPartId, PartPOItem::getQuantityOrdered, Integer::sum));

                Map<UUID, Integer> reqItemMap = new HashMap<>();
                for (PartBackorderItemRequestDTO itemReq : request.getItems()) {
                    Part p = partMap.get(itemReq.getPartNumber().trim());
                    if (p != null) {
                        reqItemMap.merge(p.getPartId(), itemReq.getQuantity(), Integer::sum);
                    }
                }

                boolean itemsMatch = existingItemMap.equals(reqItemMap);

                if (!jobCardMatches || !itemsMatch) {
                    log.warn("Idempotency conflict: requestId {} đã tồn tại với thông tin JobCard hoặc danh sách phụ tùng khác",
                            request.getRequestId());
                    throw new PartBackorderConflictException(
                            "requestId '" + request.getRequestId() + "' đã tồn tại với thông tin Lệnh sửa chữa hoặc danh sách phụ tùng khác (Payload Mismatch). " +
                            "Vui lòng sử dụng requestId mới cho yêu cầu mới.");
                }

                log.info("Phát hiện request tạo Backorder lặp lại cùng requestId và payload: {}, trả về đơn hiện hữu: {}",
                        request.getRequestId(), poNumber);
                return mapToResponse(existingPo, jobCardId);
            }
        } else {
            poNumber = generateUniquePoNumber();
        }

        // 3. Gửi đơn sang OEM và xác định trạng thái đơn & ngày giao hàng (Expected Delivery Date)
        // Gọi OEM mock để lấy bằng chứng tiếp nhận đơn hàng từ hãng
        OemPartsOrderResponseDTO oemResponse = oemFactoryClient.placeOrder(Map.of(
                "referenceId", jobCardId.toString(),
                "items", requestedPartNumbers
        ));

        boolean oemConfirmed = oemResponse != null && "CONFIRMED".equalsIgnoreCase(oemResponse.getStatus());

        // Trạng thái đơn: Chỉ đặt ORDERED_FACTORY khi có bằng chứng hãng đã xác nhận tiếp nhận đơn.
        // Nếu OEM offline, timeout, hoặc chưa xác nhận -> đặt là DRAFT (đơn nháp chờ gửi lại hãng).
        PartPurchaseOrderStatus orderStatus = oemConfirmed
                ? PartPurchaseOrderStatus.ORDERED_FACTORY
                : PartPurchaseOrderStatus.DRAFT;

        // Xác định ETA (Expected Delivery Date):
        // 1. Ưu tiên ETA do người dùng nhập trực tiếp (nếu có)
        // 2. Tiếp theo là ETA hãng xác nhận trả về
        // 3. Nếu cả hai đều không có hoặc OEM lỗi -> để null (không bịa ra ngày giao hàng tùy tiện)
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

    /**
     * Sinh mã PO tất định từ UUID requestId mà không cắt bớt bất kỳ bit nào.
     * Sử dụng Base36 biểu diễn trọn vẹn 128 bit của UUID thành chuỗi 25 ký tự.
     * Thêm tiền tố 'BO-' tạo thành mã 28 ký tự, đảm bảo <= 32 ký tự (VARCHAR(32)) và triệt tiêu 100% đụng độ.
     */
    private String generateDeterministicPoNumber(UUID requestId) {
        ByteBuffer bb = ByteBuffer.wrap(new byte[16]);
        bb.putLong(requestId.getMostSignificantBits());
        bb.putLong(requestId.getLeastSignificantBits());
        String base36 = new BigInteger(1, bb.array()).toString(36).toUpperCase();
        String padded = String.format("%25s", base36).replace(' ', '0');
        return "BO-" + padded;
    }

    private String generateUniquePoNumber() {
        return generateDeterministicPoNumber(UUID.randomUUID());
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
