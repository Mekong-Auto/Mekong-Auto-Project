package com.mekong.parts.service.impl;

import com.mekong.parts.common.exception.PartCounterSaleConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PageResponse;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.countersale.CounterSaleItemRequestDTO;
import com.mekong.parts.dto.countersale.CounterSaleItemResponseDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewItemResponseDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewRequestDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleSummaryResponseDTO;
import com.mekong.parts.dto.countersale.CreateCounterSaleRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartCounterSale;
import com.mekong.parts.entity.PartCounterSaleItem;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.PartCounterSaleItemRepository;
import com.mekong.parts.repository.PartCounterSaleRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import com.mekong.parts.service.PartCounterSaleService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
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
 * Hiện thực hóa nghiệp vụ Bán phụ tùng tại quầy (POS Counter Sales).
 * Đảm bảo:
 * 1. Khóa bi quan Part và PartInventory theo thứ tự partId tăng dần để triệt tiêu Deadlock.
 * 2. Bảo vệ bất biến tồn kho: quantityAvailable = quantityOnHand - quantityReserved >= quantity.
 * 3. Chỉ trừ quantityOnHand, tuyệt đối không thay đổi quantityReserved.
 * 4. Ghi nhận nhật ký OUTBOUND_POS trong cùng database transaction.
 * 5. Idempotency bền vững với PostgreSQL.
 */
@Service
public class PartCounterSaleServiceImpl implements PartCounterSaleService {

    private static final Logger log = LoggerFactory.getLogger(PartCounterSaleServiceImpl.class);

    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;
    private final PartStockTransactionRepository partStockTransactionRepository;
    private final PartCounterSaleRepository partCounterSaleRepository;
    private final PartCounterSaleItemRepository partCounterSaleItemRepository;

    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    public PartCounterSaleServiceImpl(PartRepository partRepository,
                                      PartInventoryRepository partInventoryRepository,
                                      PartStockTransactionRepository partStockTransactionRepository,
                                      PartCounterSaleRepository partCounterSaleRepository,
                                      PartCounterSaleItemRepository partCounterSaleItemRepository) {
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
        this.partStockTransactionRepository = partStockTransactionRepository;
        this.partCounterSaleRepository = partCounterSaleRepository;
        this.partCounterSaleItemRepository = partCounterSaleItemRepository;
    }

    public void setEntityManager(jakarta.persistence.EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    @Transactional(readOnly = true)
    public CounterSalePreviewResponseDTO previewSale(CounterSalePreviewRequestDTO request) {
        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách phụ tùng xem trước không được để trống");
        }

        validateNoDuplicatePartIds(request.getItems());

        BigDecimal totalAmount = BigDecimal.ZERO;
        boolean allAvailable = true;
        List<CounterSalePreviewItemResponseDTO> previewItems = new ArrayList<>();

        for (CounterSaleItemRequestDTO item : request.getItems()) {
            if (item.getPartId() == null) {
                throw new IllegalArgumentException("partId không được để trống");
            }
            if (item.getQuantity() == null || item.getQuantity() <= 0) {
                throw new IllegalArgumentException("Số lượng bán phải lớn hơn 0");
            }

            Part part = partRepository.findById(item.getPartId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + item.getPartId()));

            PartInventory inventory = partInventoryRepository.findByPartId(item.getPartId())
                    .orElseThrow(() -> new IllegalStateException("Phụ tùng chưa có bản ghi tồn kho trong part_inventory (partId: " + item.getPartId() + ")"));

            int available = inventory.getQuantityOnHand() - inventory.getQuantityReserved();
            if (available < 0) {
                available = 0;
            }

            boolean isAvailable = available >= item.getQuantity();
            int shortage = isAvailable ? 0 : (item.getQuantity() - available);
            if (!isAvailable) {
                allAvailable = false;
            }

            BigDecimal unitPrice = part.getRetailPrice();
            BigDecimal totalPrice = unitPrice.multiply(BigDecimal.valueOf(item.getQuantity())).setScale(2, RoundingMode.HALF_UP);
            totalAmount = totalAmount.add(totalPrice);

            previewItems.add(CounterSalePreviewItemResponseDTO.builder()
                    .partId(part.getPartId())
                    .partNumber(part.getPartNumber())
                    .partName(part.getPartName())
                    .unit(part.getUnit())
                    .quantityRequested(item.getQuantity())
                    .quantityAvailable(available)
                    .unitPrice(unitPrice)
                    .totalPrice(totalPrice)
                    .available(isAvailable)
                    .shortageQuantity(shortage)
                    .build());
        }

        return CounterSalePreviewResponseDTO.builder()
                .totalAmount(totalAmount.setScale(2, RoundingMode.HALF_UP))
                .allAvailable(allAvailable)
                .items(previewItems)
                .build();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public CounterSaleResponseDTO createSale(CreateCounterSaleRequestDTO request) {
        if (request == null) {
            throw new IllegalArgumentException("Dữ liệu yêu cầu bán hàng không được để trống");
        }
        if (request.getWarehouseStaffId() == null) {
            throw new IllegalArgumentException("warehouseStaffId không được để trống");
        }
        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách phụ tùng không được để trống");
        }

        validateNoDuplicatePartIds(request.getItems());

        for (CounterSaleItemRequestDTO item : request.getItems()) {
            if (item.getPartId() == null) {
                throw new IllegalArgumentException("partId không được để trống");
            }
            if (item.getQuantity() == null || item.getQuantity() <= 0) {
                throw new IllegalArgumentException("Số lượng bán phải lớn hơn 0");
            }
        }

        // Xử lý Idempotency
        String effectiveSaleNumber;
        String cleanRequestId = null;
        String computedPayloadHash = null;

        if (request.getRequestId() != null) {
            String raw = request.getRequestId().trim();
            if (!raw.isEmpty()) {
                cleanRequestId = raw;
            }
        }

        if (cleanRequestId != null) {
            computedPayloadHash = computePayloadHash(cleanRequestId, request);
            acquireAdvisoryLock("POS-" + cleanRequestId);

            // 1. Kiểm tra theo request_id (đã chuẩn hóa qua migration 016)
            Optional<PartCounterSale> existingSaleOpt = partCounterSaleRepository.findByRequestId(cleanRequestId);
            if (existingSaleOpt.isEmpty()) {
                // Fallback cho dữ liệu cũ (nếu có saleNumber sinh theo cleanRequestId)
                String legacySaleNumber = generateDeterministicSaleNumber(cleanRequestId);
                existingSaleOpt = partCounterSaleRepository.findBySaleNumber(legacySaleNumber);
            }

            if (existingSaleOpt.isPresent()) {
                PartCounterSale existingSale = existingSaleOpt.get();
                // Đối chiếu tính nhất quán của payload để phân biệt giữa replay an toàn và trùng lặp xung đột
                boolean isMatch = (existingSale.getPayloadHash() != null)
                        ? existingSale.getPayloadHash().equals(computedPayloadHash)
                        : isPayloadIdentical(existingSale, request);

                if (isMatch) {
                    log.info("Idempotent replay detected cho requestId: {}, saleNumber: {}", cleanRequestId, existingSale.getSaleNumber());
                    return mapToResponse(existingSale, null);
                } else {
                    log.warn("Idempotency conflict: cùng requestId '{}' nhưng payload khác nhau", cleanRequestId);
                    throw new PartCounterSaleConflictException(String.format(
                            "Mã requestId '%s' đã được sử dụng cho một giao dịch bán lẻ khác trước đó với nội dung khác.",
                            cleanRequestId));
                }
            }

            effectiveSaleNumber = generateDeterministicSaleNumber(cleanRequestId);
        } else {
            effectiveSaleNumber = generateUniqueSaleNumber();
        }

        // Bước 1: Sắp xếp danh sách items theo thứ tự UUID partId tăng dần để triệt tiêu Deadlock
        List<CounterSaleItemRequestDTO> sortedItems = new ArrayList<>(request.getItems());
        sortedItems.sort(Comparator.comparing(CounterSaleItemRequestDTO::getPartId));

        Map<UUID, Part> lockedParts = new HashMap<>();
        Map<UUID, PartInventory> lockedInventories = new HashMap<>();
        Map<UUID, BigDecimal> itemTotalPrices = new HashMap<>();
        BigDecimal totalSaleAmount = BigDecimal.ZERO;

        // Bước 2: Duyệt theo thứ tự khóa bi quan đã sắp xếp
        for (CounterSaleItemRequestDTO item : sortedItems) {
            UUID partId = item.getPartId();

            Part part = partRepository.findByIdForUpdate(partId)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + partId));

            PartInventory inventory = partInventoryRepository.findByPartIdForUpdate(partId)
                    .orElseThrow(() -> new IllegalStateException("Phụ tùng chưa có bản ghi tồn kho trong part_inventory (partId: " + partId + ")"));

            // Kiểm tra trạng thái thương mại
            if (part.getStatus() == PartCommercialStatus.DISCONTINUED) {
                throw new PartCounterSaleConflictException(String.format(
                        "Phụ tùng '%s' mang trạng thái DISCONTINUED (ngừng kinh doanh), tạm thời không cho phép bán lẻ tại quầy.",
                        part.getPartNumber()));
            }

            // Kiểm tra tồn khả dụng
            int available = inventory.getQuantityOnHand() - inventory.getQuantityReserved();
            if (item.getQuantity() > available) {
                throw new PartCounterSaleConflictException(String.format(
                        "Phụ tùng '%s' không đủ tồn khả dụng (Yêu cầu: %d, Khả dụng: %d)",
                        part.getPartNumber(), item.getQuantity(), available));
            }

            // Kiểm tra và xác định đơn giá niêm yết
            BigDecimal unitPrice = part.getRetailPrice();
            if (item.getExpectedUnitPrice() != null && item.getExpectedUnitPrice().compareTo(unitPrice) != 0) {
                throw new PartCounterSaleConflictException(String.format(
                        "Đơn giá niêm yết của phụ tùng '%s' đã thay đổi kể từ khi xem trước (Kỳ vọng: %.2f, Hiện hành: %.2f). Vui lòng xem trước lại để cập nhật giá mới nhất.",
                        part.getPartNumber(), item.getExpectedUnitPrice(), unitPrice));
            }

            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(item.getQuantity())).setScale(2, RoundingMode.HALF_UP);
            totalSaleAmount = totalSaleAmount.add(lineTotal);

            BigDecimal maxAllowedAmount = new BigDecimal("999999999999.99");
            if (totalSaleAmount.compareTo(maxAllowedAmount) > 0) {
                throw new IllegalArgumentException(String.format(
                        "Tổng giá trị phiếu bán lẻ vượt quá giới hạn tối đa cho phép (%.2f > %.2f)",
                        totalSaleAmount, maxAllowedAmount));
            }

            lockedParts.put(partId, part);
            lockedInventories.put(partId, inventory);
            itemTotalPrices.put(partId, lineTotal);
        }

        // Bước 3: Tạo bản ghi PartCounterSale
        PartCounterSale sale = PartCounterSale.builder()
                .saleNumber(effectiveSaleNumber)
                .requestId(cleanRequestId)
                .payloadHash(computedPayloadHash)
                .customerId(request.getCustomerId())
                .warehouseStaffId(request.getWarehouseStaffId())
                .totalAmount(totalSaleAmount.setScale(2, RoundingMode.HALF_UP))
                .createdAt(LocalDateTime.now())
                .build();

        // Bước 4: Trừ tồn kho quantity_on_hand, tạo chi tiết dòng bán và ghi stock transactions
        List<PartCounterSaleItem> saleItems = new ArrayList<>();
        List<PartStockTransaction> stockTransactions = new ArrayList<>();

        for (CounterSaleItemRequestDTO item : sortedItems) {
            UUID partId = item.getPartId();
            Part part = lockedParts.get(partId);
            PartInventory inventory = lockedInventories.get(partId);
            BigDecimal lineTotal = itemTotalPrices.get(partId);

            // Giảm tồn thực tế quantity_on_hand, GIỮ NGUYÊN quantity_reserved
            int newOnHand = inventory.getQuantityOnHand() - item.getQuantity();
            inventory.setQuantityOnHand(newOnHand);
            partInventoryRepository.save(inventory);

            // Tạo chi tiết dòng bán
            PartCounterSaleItem saleItem = PartCounterSaleItem.builder()
                    .counterSale(sale)
                    .partId(partId)
                    .quantity(item.getQuantity())
                    .unitPrice(part.getRetailPrice())
                    .totalPrice(lineTotal)
                    .build();
            saleItems.add(saleItem);

            // Tạo bản ghi biến động kho OUTBOUND_POS
            PartStockTransaction tx = PartStockTransaction.builder()
                    .transactionType(PartStockTransaction.TYPE_OUTBOUND_POS)
                    .partId(partId)
                    .referenceNumber(effectiveSaleNumber)
                    .quantityChanged(-item.getQuantity())
                    .unitCost(part.getUnitCost())
                    .balanceQuantity(newOnHand)
                    .balanceUnitCost(part.getUnitCost())
                    .warehouseLocation(inventory.getWarehouseLocation())
                    .performedBy(request.getWarehouseStaffId())
                    .notes("Bán lẻ phụ tùng tại quầy (" + effectiveSaleNumber + ")")
                    .createdAt(LocalDateTime.now())
                    .build();
            stockTransactions.add(tx);
        }

        sale.setItems(saleItems);

        try {
            PartCounterSale savedSale = partCounterSaleRepository.save(sale);
            partStockTransactionRepository.saveAll(stockTransactions);

            log.info("Lập phiếu bán lẻ thành công: saleId={}, saleNumber={}, totalAmount={}",
                    savedSale.getSaleId(), savedSale.getSaleNumber(), savedSale.getTotalAmount());

            return mapToResponse(savedSale, lockedParts);
        } catch (DataIntegrityViolationException dive) {
            log.warn("Data integrity violation khi lưu phiếu bán lẻ (requestId: {}, saleNumber: {}): {}",
                    cleanRequestId, effectiveSaleNumber, dive.getMessage());
            // Xử lý race condition khi có vi phạm unique constraint
            if (cleanRequestId != null) {
                throw new PartCounterSaleConflictException(String.format(
                        "Mã requestId '%s' đã được sử dụng hoặc đang được xử lý trong một giao dịch khác. Vui lòng thử lại với cùng nội dung để nhận kết quả.",
                        cleanRequestId));
            }
            throw dive;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public CounterSaleResponseDTO getSaleById(UUID saleId) {
        if (saleId == null) {
            throw new IllegalArgumentException("saleId không được để trống");
        }
        PartCounterSale sale = partCounterSaleRepository.findById(saleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu bán lẻ với ID: " + saleId));

        return mapToResponse(sale, null);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<CounterSaleSummaryResponseDTO> getSales(UUID warehouseStaffId, UUID customerId,
                                                               LocalDateTime startDate, LocalDateTime endDate,
                                                               String search, Pageable pageable) {
        String cleanSearch = (search != null && !search.isBlank()) ? search.trim().toLowerCase() : null;

        org.springframework.data.jpa.domain.Specification<PartCounterSale> spec = (root, query, cb) -> {
            List<jakarta.persistence.criteria.Predicate> predicates = new ArrayList<>();
            if (warehouseStaffId != null) {
                predicates.add(cb.equal(root.get("warehouseStaffId"), warehouseStaffId));
            }
            if (customerId != null) {
                predicates.add(cb.equal(root.get("customerId"), customerId));
            }
            if (startDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), startDate));
            }
            if (endDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), endDate));
            }
            if (cleanSearch != null) {
                predicates.add(cb.like(cb.lower(root.get("saleNumber")), "%" + cleanSearch + "%"));
            }
            return cb.and(predicates.toArray(new jakarta.persistence.criteria.Predicate[0]));
        };

        Page<PartCounterSale> page = partCounterSaleRepository.findAll(spec, pageable);

        List<CounterSaleSummaryResponseDTO> summaries = page.getContent().stream()
                .map(s -> CounterSaleSummaryResponseDTO.builder()
                        .saleId(s.getSaleId())
                        .saleNumber(s.getSaleNumber())
                        .customerId(s.getCustomerId())
                        .warehouseStaffId(s.getWarehouseStaffId())
                        .totalAmount(s.getTotalAmount())
                        .totalItemCount(s.getItems() != null ? s.getItems().size() : 0)
                        .createdAt(s.getCreatedAt())
                        .build())
                .collect(Collectors.toList());

        return new PageResponse<>(summaries, page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages(), page.isFirst(), page.isLast());
    }

    private void acquireAdvisoryLock(String lockKey) {
        if (entityManager == null || lockKey == null) {
            return;
        }
        try {
            entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(hashtext(:lockKey))")
                    .setParameter("lockKey", lockKey)
                    .getSingleResult();
        } catch (Exception e) {
            log.warn("Không thể acquire advisory lock cho key: {}", lockKey, e);
        }
    }

    private void validateNoDuplicatePartIds(List<CounterSaleItemRequestDTO> items) {
        Set<UUID> seenIds = new HashSet<>();
        for (CounterSaleItemRequestDTO item : items) {
            if (item.getPartId() != null && !seenIds.add(item.getPartId())) {
                throw new IllegalArgumentException("Yêu cầu chứa các mã phụ tùng trùng lặp trong cùng một phiếu bán: " + item.getPartId());
            }
        }
    }

    private boolean isPayloadIdentical(PartCounterSale existingSale, CreateCounterSaleRequestDTO request) {
        if (!Objects.equals(existingSale.getWarehouseStaffId(), request.getWarehouseStaffId())) {
            return false;
        }
        if (!Objects.equals(existingSale.getCustomerId(), request.getCustomerId())) {
            return false;
        }
        List<PartCounterSaleItem> existingItems = existingSale.getItems();
        List<CounterSaleItemRequestDTO> reqItems = request.getItems();
        if (existingItems == null || reqItems == null || existingItems.size() != reqItems.size()) {
            return false;
        }

        Map<UUID, PartCounterSaleItem> existingMap = existingItems.stream()
                .collect(Collectors.toMap(PartCounterSaleItem::getPartId, item -> item));

        for (CounterSaleItemRequestDTO item : reqItems) {
            PartCounterSaleItem existingItem = existingMap.get(item.getPartId());
            if (existingItem == null || !Objects.equals(existingItem.getQuantity(), item.getQuantity())) {
                return false;
            }
            if (item.getExpectedUnitPrice() != null && item.getExpectedUnitPrice().compareTo(existingItem.getUnitPrice()) != 0) {
                return false;
            }
        }
        return true;
    }

    private String computePayloadHash(String requestId, CreateCounterSaleRequestDTO request) {
        StringBuilder sb = new StringBuilder();
        sb.append("requestId=").append(requestId != null ? requestId.trim() : "").append(";");
        sb.append("warehouseStaffId=").append(request.getWarehouseStaffId()).append(";");
        sb.append("customerId=").append(request.getCustomerId() != null ? request.getCustomerId() : "").append(";");
        List<CounterSaleItemRequestDTO> sorted = new ArrayList<>(request.getItems());
        sorted.sort(Comparator.comparing(CounterSaleItemRequestDTO::getPartId));
        for (CounterSaleItemRequestDTO it : sorted) {
            sb.append("item=").append(it.getPartId())
              .append(":qty=").append(it.getQuantity())
              .append(":price=").append(it.getExpectedUnitPrice() != null ? it.getExpectedUnitPrice().setScale(2, RoundingMode.HALF_UP).toPlainString() : "")
              .append(";");
        }
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(sb.toString().getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Không tìm thấy thuật toán băm SHA-256", e);
        }
    }

    private String generateUniqueSaleNumber() {
        return generateDeterministicSaleNumber(UUID.randomUUID().toString());
    }

    /**
     * Sinh mã số phiếu bán lẻ tất định từ requestId đảm bảo độ dài <= 32 ký tự (prefix 'POS-' + 25 ký tự Base36).
     */
    public String generateDeterministicSaleNumber(String requestId) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(requestId.getBytes(StandardCharsets.UTF_8));
            // Lấy 16 bytes đầu tiên (128 bit) để chuyển sang Base36
            ByteBuffer bb = ByteBuffer.wrap(hash, 0, 16);
            long most = bb.getLong();
            long least = bb.getLong();
            BigInteger unsignedBig = new BigInteger(1, ByteBuffer.allocate(16).putLong(most).putLong(least).array());
            String base36 = unsignedBig.toString(36).toUpperCase();
            while (base36.length() < 25) {
                base36 = "0" + base36;
            }
            if (base36.length() > 25) {
                base36 = base36.substring(base36.length() - 25);
            }
            return "POS-" + base36; // 4 + 25 = 29 ký tự <= 32
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Không tìm thấy thuật toán băm SHA-256", e);
        }
    }

    private CounterSaleResponseDTO mapToResponse(PartCounterSale sale, Map<UUID, Part> preloadedParts) {
        List<CounterSaleItemResponseDTO> itemDTOs = new ArrayList<>();
        if (sale.getItems() != null) {
            for (PartCounterSaleItem item : sale.getItems()) {
                Part part = (preloadedParts != null && preloadedParts.containsKey(item.getPartId()))
                        ? preloadedParts.get(item.getPartId())
                        : partRepository.findById(item.getPartId()).orElse(null);

                itemDTOs.add(CounterSaleItemResponseDTO.builder()
                        .itemId(item.getItemId())
                        .partId(item.getPartId())
                        .partNumber(part != null ? part.getPartNumber() : null)
                        .partName(part != null ? part.getPartName() : null)
                        .unit(part != null ? part.getUnit() : null)
                        .quantity(item.getQuantity())
                        .unitPrice(item.getUnitPrice())
                        .totalPrice(item.getTotalPrice())
                        .build());
            }
        }

        return CounterSaleResponseDTO.builder()
                .saleId(sale.getSaleId())
                .saleNumber(sale.getSaleNumber())
                .requestId(sale.getRequestId())
                .customerId(sale.getCustomerId())
                .warehouseStaffId(sale.getWarehouseStaffId())
                .totalAmount(sale.getTotalAmount())
                .createdAt(sale.getCreatedAt())
                .items(itemDTOs)
                .build();
    }
}
