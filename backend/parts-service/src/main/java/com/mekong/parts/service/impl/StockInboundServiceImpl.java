package com.mekong.parts.service.impl;

import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.StockInboundRequestDTO;
import com.mekong.parts.dto.StockInboundResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import com.mekong.parts.service.StockCostCalculator;
import com.mekong.parts.service.StockInboundService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Hiện thực nghiệp vụ Nhập kho Phụ tùng (Stock Inbound).
 * Áp dụng cơ chế khóa bi quan Part trước -> PartInventory sau chống Deadlock,
 * cập nhật số lượng tồn, giá vốn bình quân và ghi nhận lịch sử giao dịch vào bảng part_stock_transactions.
 */
@Service
public class StockInboundServiceImpl implements StockInboundService {

    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;
    private final PartStockTransactionRepository partStockTransactionRepository;

    public StockInboundServiceImpl(PartRepository partRepository,
                                  PartInventoryRepository partInventoryRepository,
                                  PartStockTransactionRepository partStockTransactionRepository) {
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
        this.partStockTransactionRepository = partStockTransactionRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public StockInboundResponseDTO previewStockInbound(UUID partId, StockInboundRequestDTO request) {
        validateRequest(request);

        Part part = partRepository.findById(partId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + partId));

        PartInventory inventory = partInventoryRepository.findByPartId(partId)
                .orElseThrow(() -> new IllegalStateException(
                        "Phụ tùng chưa có bản ghi tồn kho trong part_inventory. Cần khởi tạo bản ghi kho trước khi nhập hàng (part_id: " + partId + ")"));

        BigDecimal newUnitCost = StockCostCalculator.validateAndCalculateNewCost(
                inventory.getQuantityOnHand(),
                part.getUnitCost(),
                request.getQuantity(),
                request.getUnitCost(),
                part.getRetailPrice()
        );

        int newQuantityOnHand = inventory.getQuantityOnHand() + request.getQuantity();
        int newQuantityAvailable = newQuantityOnHand - inventory.getQuantityReserved();
        String effectiveLocation = (request.getWarehouseLocation() != null && !request.getWarehouseLocation().isBlank())
                ? request.getWarehouseLocation().trim()
                : inventory.getWarehouseLocation();

        return StockInboundResponseDTO.builder()
                .partId(part.getPartId())
                .partNumber(part.getPartNumber())
                .previousQuantity(inventory.getQuantityOnHand())
                .addedQuantity(request.getQuantity())
                .newQuantityOnHand(newQuantityOnHand)
                .quantityAvailable(newQuantityAvailable)
                .previousUnitCost(part.getUnitCost())
                .newUnitCost(newUnitCost)
                .warehouseLocation(effectiveLocation)
                .referenceNumber(request.getReferenceNumber())
                .notes(request.getNotes())
                .performedBy(request.getPerformedBy())
                .build();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public StockInboundResponseDTO importStock(UUID partId, StockInboundRequestDTO request) {
        validateRequest(request);

        // Kiểm tra chống nhập trùng lặp theo mã chứng từ tham chiếu (nếu có cung cấp)
        if (request.getReferenceNumber() != null && !request.getReferenceNumber().isBlank()) {
            String cleanRef = request.getReferenceNumber().trim();
            if (partStockTransactionRepository.existsByPartIdAndReferenceNumber(partId, cleanRef)) {
                throw new IllegalArgumentException(String.format(
                        "Mã chứng từ '%s' đã được sử dụng để nhập kho cho phụ tùng này trước đó. Vui lòng kiểm tra lại để tránh nhập trùng lặp.",
                        cleanRef));
            }
        }

        // Bước 1: Khóa bi quan Part trước (PESSIMISTIC_WRITE)
        Part part = partRepository.findByIdForUpdate(partId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + partId));

        // Bước 2: Khóa bi quan PartInventory sau (PESSIMISTIC_WRITE) - Bảo đảm thứ tự khóa chống Deadlock
        PartInventory inventory = partInventoryRepository.findByPartIdForUpdate(partId)
                .orElseThrow(() -> new IllegalStateException(
                        "Phụ tùng chưa có bản ghi tồn kho trong part_inventory. Cần khởi tạo bản ghi kho trước khi nhập hàng (part_id: " + partId + ")"));

        // Bước 3: Xác thực nghiệp vụ và tính toán giá vốn bình quân mới
        BigDecimal newUnitCost = StockCostCalculator.validateAndCalculateNewCost(
                inventory.getQuantityOnHand(),
                part.getUnitCost(),
                request.getQuantity(),
                request.getUnitCost(),
                part.getRetailPrice()
        );

        // Bước 4: Cập nhật giá vốn phụ tùng trong bảng parts
        BigDecimal previousUnitCost = part.getUnitCost();
        part.setUnitCost(newUnitCost);
        partRepository.save(part);

        // Bước 5: Cập nhật số lượng tồn kho và vị trí lưu kho trong bảng part_inventory
        int previousQuantity = inventory.getQuantityOnHand();
        int newQuantityOnHand = previousQuantity + request.getQuantity();
        inventory.setQuantityOnHand(newQuantityOnHand);

        String effectiveLocation = inventory.getWarehouseLocation();
        if (request.getWarehouseLocation() != null && !request.getWarehouseLocation().isBlank()) {
            effectiveLocation = request.getWarehouseLocation().trim();
            inventory.setWarehouseLocation(effectiveLocation);
        }
        partInventoryRepository.save(inventory);

        // Bước 6: Ghi nhận lịch sử giao dịch kho vào bảng part_stock_transactions (Audit Trail)
        PartStockTransaction transaction = PartStockTransaction.builder()
                .transactionType(PartStockTransaction.TYPE_INBOUND_MANUAL)
                .partId(partId)
                .referenceNumber(request.getReferenceNumber() != null ? request.getReferenceNumber().trim() : null)
                .quantityChanged(request.getQuantity())
                .unitCost(request.getUnitCost())
                .balanceQuantity(newQuantityOnHand)
                .balanceUnitCost(newUnitCost)
                .warehouseLocation(effectiveLocation)
                .performedBy(request.getPerformedBy())
                .notes(request.getNotes() != null ? request.getNotes().trim() : null)
                .createdAt(LocalDateTime.now())
                .build();
        PartStockTransaction savedTx = partStockTransactionRepository.save(transaction);

        int newQuantityAvailable = newQuantityOnHand - inventory.getQuantityReserved();

        // Bước 7: Trả về DTO kết quả nhập kho chi tiết
        return StockInboundResponseDTO.builder()
                .partId(part.getPartId())
                .partNumber(part.getPartNumber())
                .previousQuantity(previousQuantity)
                .addedQuantity(request.getQuantity())
                .newQuantityOnHand(newQuantityOnHand)
                .quantityAvailable(newQuantityAvailable)
                .previousUnitCost(previousUnitCost)
                .newUnitCost(newUnitCost)
                .warehouseLocation(effectiveLocation)
                .referenceNumber(transaction.getReferenceNumber())
                .notes(transaction.getNotes())
                .transactionId(savedTx.getTransactionId())
                .performedBy(transaction.getPerformedBy())
                .build();
    }

    private void validateRequest(StockInboundRequestDTO request) {
        if (request == null) {
            throw new IllegalArgumentException("Dữ liệu yêu cầu nhập kho không được để trống");
        }
        if (request.getQuantity() == null || request.getQuantity() <= 0) {
            throw new IllegalArgumentException("Số lượng nhập kho phải lớn hơn 0");
        }
        if (request.getUnitCost() == null || request.getUnitCost().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Đơn giá vốn đợt nhập không được âm");
        }
    }
}
