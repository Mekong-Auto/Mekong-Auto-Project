package com.mekong.parts.service.impl;

import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.CreatePartRequestDTO;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.PartDetailDTO;
import com.mekong.parts.dto.PartSummaryDTO;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.dto.UpdatePartRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.PartCatalogService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Triển khai nghiệp vụ tra cứu và quản lý danh mục phụ tùng (Hỗ trợ nghiệp vụ CRUD T01–T05).
 */
@Service
@Transactional(readOnly = true)
public class PartCatalogServiceImpl implements PartCatalogService {

    public static final int MAX_PAGE_SIZE = 100;
    public static final String DEFAULT_SORT_PROPERTY = "partNumber";

    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;

    public PartCatalogServiceImpl(PartRepository partRepository, PartInventoryRepository partInventoryRepository) {
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
    }

    @Override
    public Page<PartSummaryDTO> getPartsCatalog(String keyword, Pageable pageable) {
        return getPartsCatalog(keyword, null, pageable);
    }

    @Override
    public Page<PartSummaryDTO> getPartsCatalog(String keyword, PartCommercialStatus status, Pageable pageable) {
        validatePagination(pageable);
        Pageable effectivePageable = ensureDeterministicSort(pageable);

        Page<Part> partPage;
        boolean hasKeyword = keyword != null && !keyword.trim().isEmpty();
        if (hasKeyword) {
            String trimmedKeyword = keyword.trim();
            if (status != null) {
                partPage = partRepository.searchByKeywordAndStatus(trimmedKeyword, status, effectivePageable);
            } else {
                partPage = partRepository.searchByKeyword(trimmedKeyword, effectivePageable);
            }
        } else {
            if (status != null) {
                partPage = partRepository.findAllByStatus(status, effectivePageable);
            } else {
                partPage = partRepository.findAll(effectivePageable);
            }
        }

        if (partPage.isEmpty()) {
            return new PageImpl<>(Collections.emptyList(), effectivePageable, partPage.getTotalElements());
        }

        // Lấy danh sách part_id của trang hiện tại để batch query tồn kho, ngăn chặn triệt để N+1 query
        List<UUID> partIds = partPage.getContent().stream()
                .map(Part::getPartId)
                .toList();

        List<PartInventory> inventories = partInventoryRepository.findByPartIdIn(partIds);
        Map<UUID, PartInventory> inventoryMap = inventories.stream()
                .collect(Collectors.toMap(PartInventory::getPartId, inv -> inv, (inv1, inv2) -> inv1));

        List<PartSummaryDTO> dtoList = partPage.getContent().stream()
                .map(part -> toSummaryDTO(part, inventoryMap.get(part.getPartId())))
                .toList();

        return new PageImpl<>(dtoList, effectivePageable, partPage.getTotalElements());
    }

    @Override
    public PartDetailDTO getPartDetailById(UUID partId) {
        if (partId == null) {
            throw new IllegalArgumentException("Mã UUID phụ tùng (partId) không được để trống");
        }
        Part part = partRepository.findById(partId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + partId));

        PartInventory inventory = partInventoryRepository.findByPartId(partId).orElse(null);
        return toDetailDTO(part, inventory);
    }

    @Override
    public PartDetailDTO getPartDetailByPartNumber(String partNumber) {
        if (partNumber == null || partNumber.trim().isEmpty()) {
            throw new IllegalArgumentException("Mã phụ tùng (partNumber) không được để trống");
        }
        Part part = partRepository.findByPartNumber(partNumber.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với mã: " + partNumber.trim()));

        PartInventory inventory = partInventoryRepository.findByPartId(part.getPartId()).orElse(null);
        return toDetailDTO(part, inventory);
    }

    @Override
    @Transactional
    public PartDetailDTO createPart(CreatePartRequestDTO request) {
        if (request == null) {
            throw new IllegalArgumentException("Thông tin yêu cầu thêm mới không được rỗng");
        }

        String partNumber = request.getPartNumber() != null ? request.getPartNumber().trim().toUpperCase() : null;
        if (partNumber == null || partNumber.isEmpty()) {
            throw new IllegalArgumentException("Mã phụ tùng (partNumber) không được để trống");
        }

        if (partRepository.existsByPartNumber(partNumber)) {
            throw new IllegalArgumentException("Mã phụ tùng đã tồn tại trong hệ thống: " + partNumber);
        }

        BigDecimal unitCost = request.getUnitCost();
        BigDecimal retailPrice = request.getRetailPrice();

        if (unitCost == null || unitCost.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Giá vốn nhập kho không được âm");
        }
        if (retailPrice == null || retailPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Giá bán lẻ niêm yết không được âm");
        }
        if (retailPrice.compareTo(unitCost) < 0) {
            throw new IllegalArgumentException("Giá niêm yết bán lẻ không được nhỏ hơn giá vốn nhập kho (retailPrice >= unitCost)");
        }

        Part newPart = Part.builder()
                .partNumber(partNumber)
                .partName(request.getPartName().trim())
                .unit(request.getUnit().trim())
                .unitCost(unitCost)
                .retailPrice(retailPrice)
                .warrantyMonths(request.getWarrantyMonths())
                .minSafetyStock(request.getMinSafetyStock())
                .status(PartCommercialStatus.ACTIVE)
                .build();

        Part savedPart = partRepository.save(newPart);

        int initialQty = request.getInitialQuantity() != null ? Math.max(0, request.getInitialQuantity()) : 0;
        String location = request.getWarehouseLocation() != null && !request.getWarehouseLocation().trim().isEmpty()
                ? request.getWarehouseLocation().trim().toUpperCase()
                : "KHO-A-01-K1";

        PartInventory newInventory = PartInventory.builder()
                .partId(savedPart.getPartId())
                .warehouseLocation(location)
                .quantityOnHand(initialQty)
                .quantityReserved(0)
                .build();

        PartInventory savedInventory = partInventoryRepository.save(newInventory);

        return toDetailDTO(savedPart, savedInventory);
    }

    @Override
    @Transactional
    public PartDetailDTO updatePart(UUID partId, UpdatePartRequestDTO request) {
        if (partId == null) {
            throw new IllegalArgumentException("Mã UUID phụ tùng (partId) không được để trống");
        }
        if (request == null) {
            throw new IllegalArgumentException("Dữ liệu cập nhật không được để trống");
        }

        Part part = partRepository.findById(partId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + partId));

        if (request.getPartName() != null && !request.getPartName().trim().isEmpty()) {
            part.setPartName(request.getPartName().trim());
        }

        if (request.getUnit() != null && !request.getUnit().trim().isEmpty()) {
            part.setUnit(request.getUnit().trim());
        }

        if (request.getUnitCost() != null) {
            if (request.getUnitCost().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Giá vốn không được âm");
            }
            part.setUnitCost(request.getUnitCost());
        }

        if (request.getRetailPrice() != null) {
            if (request.getRetailPrice().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Giá niêm yết không được âm");
            }
            part.setRetailPrice(request.getRetailPrice());
        }

        if (part.getRetailPrice().compareTo(part.getUnitCost()) < 0) {
            throw new IllegalArgumentException("Giá niêm yết bán lẻ không được nhỏ hơn giá vốn nhập kho");
        }

        if (request.getWarrantyMonths() != null) {
            part.setWarrantyMonths(request.getWarrantyMonths());
        }

        if (request.getMinSafetyStock() != null) {
            part.setMinSafetyStock(request.getMinSafetyStock());
        }

        if (request.getStatus() != null) {
            part.setStatus(request.getStatus());
        }

        Part updatedPart = partRepository.save(part);

        PartInventory inventory = partInventoryRepository.findByPartId(partId).orElse(null);
        if (inventory != null && request.getWarehouseLocation() != null && !request.getWarehouseLocation().trim().isEmpty()) {
            inventory.setWarehouseLocation(request.getWarehouseLocation().trim().toUpperCase());
            inventory = partInventoryRepository.save(inventory);
        }

        return toDetailDTO(updatedPart, inventory);
    }

    @Override
    @Transactional
    public PartDetailDTO discontinuePart(UUID partId) {
        return updatePartStatus(partId, PartCommercialStatus.DISCONTINUED);
    }

    @Override
    @Transactional
    public PartDetailDTO updatePartStatus(UUID partId, PartCommercialStatus status) {
        if (partId == null) {
            throw new IllegalArgumentException("Mã UUID phụ tùng (partId) không được để trống");
        }

        Part part = partRepository.findById(partId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + partId));

        part.setStatus(status != null ? status : PartCommercialStatus.ACTIVE);
        Part savedPart = partRepository.save(part);

        PartInventory inventory = partInventoryRepository.findByPartId(partId).orElse(null);
        return toDetailDTO(savedPart, inventory);
    }

    private void validatePagination(Pageable pageable) {
        if (pageable.getPageNumber() < 0) {
            throw new IllegalArgumentException("Chỉ số trang (page) không được nhỏ hơn 0");
        }
        if (pageable.getPageSize() <= 0) {
            throw new IllegalArgumentException("Kích thước trang (size) phải lớn hơn 0");
        }
        if (pageable.getPageSize() > MAX_PAGE_SIZE) {
            throw new IllegalArgumentException("Kích thước trang (size) tối đa cho phép là " + MAX_PAGE_SIZE);
        }
    }

    private Pageable ensureDeterministicSort(Pageable pageable) {
        if (pageable.getSort().isUnsorted()) {
            return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                    Sort.by(Sort.Direction.ASC, DEFAULT_SORT_PROPERTY));
        }
        // Nếu đã có sắp xếp, bổ sung partNumber vào cuối để đảm bảo thứ tự phân trang ổn định tuyệt đối trên PostgreSQL
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                pageable.getSort().and(Sort.by(Sort.Direction.ASC, DEFAULT_SORT_PROPERTY)));
    }

    private PartSummaryDTO toSummaryDTO(Part part, PartInventory inventory) {
        Integer onHand = inventory != null ? inventory.getQuantityOnHand() : null;
        Integer reserved = inventory != null ? inventory.getQuantityReserved() : null;
        Integer available = resolveAvailableQuantity(inventory);
        StockStatus status = calculateStockStatus(available, part.getMinSafetyStock(), inventory != null);

        return PartSummaryDTO.builder()
                .partId(part.getPartId())
                .partNumber(part.getPartNumber())
                .partName(part.getPartName())
                .unit(part.getUnit())
                .retailPrice(part.getRetailPrice())
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .quantityAvailable(available)
                .minSafetyStock(part.getMinSafetyStock())
                .stockStatus(status)
                .status(part.getStatus() != null ? part.getStatus() : PartCommercialStatus.ACTIVE)
                .build();
    }

    private PartDetailDTO toDetailDTO(Part part, PartInventory inventory) {
        String location = inventory != null ? inventory.getWarehouseLocation() : null;
        Integer onHand = inventory != null ? inventory.getQuantityOnHand() : null;
        Integer reserved = inventory != null ? inventory.getQuantityReserved() : null;
        Integer available = resolveAvailableQuantity(inventory);
        StockStatus status = calculateStockStatus(available, part.getMinSafetyStock(), inventory != null);

        return PartDetailDTO.builder()
                .partId(part.getPartId())
                .partNumber(part.getPartNumber())
                .partName(part.getPartName())
                .unit(part.getUnit())
                .unitCost(part.getUnitCost())
                .retailPrice(part.getRetailPrice())
                .warrantyMonths(part.getWarrantyMonths())
                .warehouseLocation(location)
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .quantityAvailable(available)
                .minSafetyStock(part.getMinSafetyStock())
                .stockStatus(status)
                .status(part.getStatus() != null ? part.getStatus() : PartCommercialStatus.ACTIVE)
                .build();
    }

    private Integer resolveAvailableQuantity(PartInventory inventory) {
        if (inventory == null) {
            return null;
        }
        if (inventory.getQuantityAvailable() != null) {
            return inventory.getQuantityAvailable();
        }
        int onHand = inventory.getQuantityOnHand() != null ? inventory.getQuantityOnHand() : 0;
        int reserved = inventory.getQuantityReserved() != null ? inventory.getQuantityReserved() : 0;
        return onHand - reserved;
    }

    private StockStatus calculateStockStatus(Integer available, Integer minSafetyStock, boolean hasInventoryRecord) {
        if (!hasInventoryRecord) {
            return StockStatus.NO_INVENTORY_RECORD;
        }
        if (available == null || available <= 0) {
            return StockStatus.OUT_OF_STOCK;
        }
        int safetyStock = minSafetyStock != null ? minSafetyStock : 0;
        if (available <= safetyStock) {
            return StockStatus.LOW_STOCK;
        }
        return StockStatus.IN_STOCK;
    }
}
