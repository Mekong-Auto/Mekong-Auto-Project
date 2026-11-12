package com.mekong.parts.service.impl;

import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.StockInboundRequestDTO;
import com.mekong.parts.dto.StockInboundResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.StockCostCalculator;
import com.mekong.parts.service.StockInboundService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Hiện thực nghiệp vụ Nhập kho Phụ tùng (Stock Inbound).
 * Áp dụng cơ chế khóa bi quan Part trước -> PartInventory sau chống Deadlock.
 */
@Service
public class StockInboundServiceImpl implements StockInboundService {

    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;

    public StockInboundServiceImpl(PartRepository partRepository,
                                  PartInventoryRepository partInventoryRepository) {
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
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
                .build();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public StockInboundResponseDTO importStock(UUID partId, StockInboundRequestDTO request) {
        validateRequest(request);

        // Bước 1: Khóa bi quan Part trước (PESSIMISTIC_WRITE)
        Part part = partRepository.findByIdForUpdate(partId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + partId));

        // Bước 2: Khóa bi quan PartInventory sau (PESSIMISTIC_WRITE) - Bảo đảm thứ tự khóa chống Deadlock
        PartInventory inventory = partInventoryRepository.findByPartIdForUpdate(partId)
                .orElseThrow(() -> new IllegalStateException(
                        "Phụ tùng chưa có bản ghi tồn kho trong part_inventory. Cần khởi tạo bản ghi kho trước khi nhập hàng (part_id: " + partId + ")"));

        // Bước 3: Xác thực nghiệp vụ và tính toán giá vốn bình quân mới
        StockCostCalculator.validateAndCalculateNewCost(
                inventory.getQuantityOnHand(),
                part.getUnitCost(),
                request.getQuantity(),
                request.getUnitCost(),
                part.getRetailPrice()
        );

        // BẢO VỆ DỮ LIỆU: Không cho phép cập nhật dữ liệu tồn kho thật khi chưa có bảng lịch sử nhập kho
        throw new UnsupportedOperationException(
                "Chức năng ghi nhận nhập kho vào database chưa được kích hoạt. Đang chờ quyết định chính thức của nhóm về cơ chế lưu lịch sử nhập kho.");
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
