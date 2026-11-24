package com.mekong.parts.service.impl;

import com.mekong.parts.common.exception.PartSubstituteConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.dto.substitute.PartSubstituteCreateRequestDTO;
import com.mekong.parts.dto.substitute.PartSubstituteItemResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteUpdateRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartSubstitute;
import com.mekong.parts.entity.PartSubstituteId;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartSubstituteRepository;
import com.mekong.parts.service.PartSubstituteService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Cài đặt nghiệp vụ quản lý mã phụ tùng thay thế tương đương.
 */
@Service
public class PartSubstituteServiceImpl implements PartSubstituteService {

    private static final Logger log = LoggerFactory.getLogger(PartSubstituteServiceImpl.class);

    private final PartSubstituteRepository substituteRepository;
    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;

    public PartSubstituteServiceImpl(PartSubstituteRepository substituteRepository,
                                     PartRepository partRepository,
                                     PartInventoryRepository partInventoryRepository) {
        this.substituteRepository = substituteRepository;
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PartSubstituteResponseDTO createSubstitute(UUID partId, PartSubstituteCreateRequestDTO request) {
        if (partId == null) {
            throw new IllegalArgumentException("partId không được để trống");
        }
        if (request == null || request.getSubstitutePartId() == null) {
            throw new IllegalArgumentException("substitutePartId không được để trống");
        }

        UUID substitutePartId = request.getSubstitutePartId();

        // Ràng buộc 1: Không cho phép tự thay thế (Self-substitution)
        if (Objects.equals(partId, substitutePartId)) {
            throw new IllegalArgumentException("Phụ tùng không thể tự thay thế chính nó");
        }

        // Ràng buộc 2: Cả hai phụ tùng phải tồn tại trong danh mục
        Part partA = partRepository.findById(partId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng gốc với ID: " + partId));
        Part partB = partRepository.findById(substitutePartId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng thay thế với ID: " + substitutePartId));

        boolean bidirectional = Boolean.TRUE.equals(request.getBidirectional());
        String notes = request.getNotes() != null ? request.getNotes().trim() : null;

        try {
            if (bidirectional) {
                // Xử lý tạo quan hệ hai chiều
                boolean abExists = substituteRepository.existsByIdPartIdAndIdSubstitutePartId(partId, substitutePartId);
                boolean baExists = substituteRepository.existsByIdPartIdAndIdSubstitutePartId(substitutePartId, partId);

                if (abExists && baExists) {
                    throw new PartSubstituteConflictException(String.format(
                            "Quan hệ thay thế hai chiều giữa phụ tùng %s và %s đã tồn tại",
                            partA.getPartNumber(), partB.getPartNumber()
                    ));
                }

                // Canonical ordering: Luôn thao tác theo thứ tự UUID nhỏ trước lớn sau để chống PostgreSQL deadlock
                boolean isALessThanB = partId.compareTo(substitutePartId) < 0;

                Runnable insertAB = () -> {
                    if (!abExists) {
                        substituteRepository.insertSubstitute(partId, substitutePartId, notes);
                    }
                    // Nếu A -> B đã tồn tại, tuyệt đối không ghi đè notes của bản ghi hiện có
                };

                Runnable insertBA = () -> {
                    if (!baExists) {
                        substituteRepository.insertSubstitute(substitutePartId, partId, notes);
                    }
                    // Nếu B -> A đã tồn tại, tuyệt đối không ghi đè notes của bản ghi hiện có
                };

                if (isALessThanB) {
                    insertAB.run();
                    insertBA.run();
                } else {
                    insertBA.run();
                    insertAB.run();
                }

                log.info("Thiết lập thành công quan hệ thay thế hai chiều giữa {} và {}",
                        partA.getPartNumber(), partB.getPartNumber());

            } else {
                // Xử lý tạo quan hệ một chiều A -> B
                boolean abExists = substituteRepository.existsByIdPartIdAndIdSubstitutePartId(partId, substitutePartId);
                if (abExists) {
                    throw new PartSubstituteConflictException(String.format(
                            "Quan hệ thay thế từ %s sang %s đã tồn tại",
                            partA.getPartNumber(), partB.getPartNumber()
                    ));
                }

                substituteRepository.insertSubstitute(partId, substitutePartId, notes);

                log.info("Thiết lập thành công quan hệ thay thế một chiều từ {} sang {}",
                        partA.getPartNumber(), partB.getPartNumber());
            }

            return PartSubstituteResponseDTO.builder()
                    .partId(partA.getPartId())
                    .partNumber(partA.getPartNumber())
                    .substitutePartId(partB.getPartId())
                    .substitutePartNumber(partB.getPartNumber())
                    .notes(notes)
                    .bidirectional(bidirectional)
                    .build();

        } catch (DataIntegrityViolationException ex) {
            // Xử lý trường hợp cạnh tranh ghi đồng thời cùng lúc (Concurrent Create)
            log.warn("Xung đột ràng buộc dữ liệu khi tạo quan hệ thay thế giữa {} và {}: {}",
                    partA.getPartNumber(), partB.getPartNumber(), ex.getMessage());
            throw new PartSubstituteConflictException("Quan hệ phụ tùng thay thế đã tồn tại hoặc vi phạm ràng buộc dữ liệu", ex);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<PartSubstituteItemResponseDTO> getSubstitutesByPartId(UUID partId, boolean inStockOnly) {
        if (partId == null) {
            throw new IllegalArgumentException("partId không được để trống");
        }

        // Kiểm tra phụ tùng có tồn tại không
        if (!partRepository.existsById(partId)) {
            throw new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + partId);
        }

        // 1. Lấy danh sách các mã thay thế trực tiếp (Fetch Join chống N+1)
        List<PartSubstitute> substitutes = substituteRepository.findByPartIdWithSubstitutePart(partId);
        if (substitutes.isEmpty()) {
            return List.of();
        }

        // 2. Lấy danh sách UUID các mã thay thế
        List<UUID> subPartIds = substitutes.stream()
                .map(s -> s.getId().getSubstitutePartId())
                .distinct()
                .toList();

        // 3. Batch lookup tồn kho từ part_inventory để chống N+1 query
        List<PartInventory> inventories = partInventoryRepository.findByPartIdIn(subPartIds);
        Map<UUID, PartInventory> inventoryMap = inventories.stream()
                .collect(Collectors.toMap(PartInventory::getPartId, inv -> inv, (a, b) -> a));

        // 4. Ánh xạ sang DTO kèm tính toán tồn khả dụng và trạng thái kho
        List<PartSubstituteItemResponseDTO> result = new ArrayList<>();
        for (PartSubstitute sub : substitutes) {
            Part sp = sub.getSubstitutePart();
            PartInventory inv = inventoryMap.get(sp.getPartId());

            int onHand = inv != null && inv.getQuantityOnHand() != null ? inv.getQuantityOnHand() : 0;
            int reserved = inv != null && inv.getQuantityReserved() != null ? inv.getQuantityReserved() : 0;
            int available = Math.max(0, onHand - reserved);
            String location = inv != null && inv.getWarehouseLocation() != null ? inv.getWarehouseLocation() : "CHƯA XẾP VỊ TRÍ";
            StockStatus stockStatus = calculateStockStatus(available, sp.getMinSafetyStock(), inv != null);
            String commercialStatus = resolveCommercialStatus(sp);

            if (inStockOnly && available <= 0) {
                continue; // Lọc bỏ mã hết hàng khi có cờ inStockOnly
            }

            result.add(PartSubstituteItemResponseDTO.builder()
                    .substitutePartId(sp.getPartId())
                    .substitutePartNumber(sp.getPartNumber())
                    .substitutePartName(sp.getPartName())
                    .unit(sp.getUnit())
                    .retailPrice(sp.getRetailPrice()) // Chỉ trả giá bán lẻ, tuyệt đối không trả unitCost
                    .warrantyMonths(sp.getWarrantyMonths() != null ? sp.getWarrantyMonths().intValue() : null)
                    .warehouseLocation(location)
                    .quantityOnHand(onHand)
                    .quantityReserved(reserved)
                    .quantityAvailable(available)
                    .stockStatus(stockStatus)
                    .commercialStatus(commercialStatus)
                    .notes(sub.getNotes())
                    .build());
        }

        // 5. Sắp xếp thông minh: Ưu tiên mã còn hàng khả dụng nhiều hơn trước, sau đó đến giá bán lẻ tăng dần
        result.sort(Comparator.comparingInt(PartSubstituteItemResponseDTO::getQuantityAvailable).reversed()
                .thenComparing(PartSubstituteItemResponseDTO::getRetailPrice, Comparator.nullsLast(BigDecimal::compareTo)));

        return result;
    }

    @Override
    @Transactional(readOnly = true)
    public List<PartSubstituteItemResponseDTO> getSubstitutesByPartNumber(String partNumber, boolean inStockOnly) {
        if (partNumber == null || partNumber.trim().isEmpty()) {
            throw new IllegalArgumentException("Mã phụ tùng (partNumber) không được để trống");
        }

        Part part = partRepository.findByPartNumber(partNumber.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với mã: " + partNumber));

        return getSubstitutesByPartId(part.getPartId(), inStockOnly);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PartSubstituteResponseDTO updateSubstituteNotes(UUID partId, UUID substitutePartId, PartSubstituteUpdateRequestDTO request) {
        if (partId == null || substitutePartId == null) {
            throw new IllegalArgumentException("partId và substitutePartId không được để trống");
        }

        PartSubstituteId id = new PartSubstituteId(partId, substitutePartId);
        PartSubstitute substitute = substituteRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(String.format(
                        "Không tìm thấy quan hệ thay thế từ phụ tùng ID %s sang ID %s", partId, substitutePartId
                )));

        String newNotes = request != null && request.getNotes() != null ? request.getNotes().trim() : null;
        substitute.setNotes(newNotes);
        substituteRepository.save(substitute);

        boolean isBidirectional = substituteRepository.existsByIdPartIdAndIdSubstitutePartId(substitutePartId, partId);

        log.info("Cập nhật ghi chú quan hệ thay thế từ {} sang {} thành công",
                substitute.getPart().getPartNumber(), substitute.getSubstitutePart().getPartNumber());

        return PartSubstituteResponseDTO.builder()
                .partId(substitute.getPart().getPartId())
                .partNumber(substitute.getPart().getPartNumber())
                .substitutePartId(substitute.getSubstitutePart().getPartId())
                .substitutePartNumber(substitute.getSubstitutePart().getPartNumber())
                .notes(newNotes)
                .bidirectional(isBidirectional)
                .build();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void deleteSubstitute(UUID partId, UUID substitutePartId, boolean bidirectional) {
        if (partId == null || substitutePartId == null) {
            throw new IllegalArgumentException("partId và substitutePartId không được để trống");
        }

        PartSubstituteId id = new PartSubstituteId(partId, substitutePartId);
        if (!substituteRepository.existsById(id)) {
            throw new ResourceNotFoundException(String.format(
                    "Không tìm thấy quan hệ thay thế từ phụ tùng ID %s sang ID %s", partId, substitutePartId
            ));
        }

        // Xóa chiều A -> B
        substituteRepository.deleteById(id);
        log.info("Đã xóa quan hệ thay thế từ {} sang {}", partId, substitutePartId);

        // Nếu người dùng chọn xóa cả 2 chiều và chiều ngược lại có tồn tại
        if (bidirectional) {
            PartSubstituteId reverseId = new PartSubstituteId(substitutePartId, partId);
            if (substituteRepository.existsById(reverseId)) {
                substituteRepository.deleteById(reverseId);
                log.info("Đã xóa quan hệ thay thế ngược lại từ {} sang {}", substitutePartId, partId);
            }
        }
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

    /**
     * Tra cứu trạng thái thương mại của phụ tùng (ACTIVE / DISCONTINUED).
     * Sử dụng getter có kiểu dữ liệu rõ ràng Part.getStatus(), loại bỏ hoàn toàn Reflection.
     */
    private String resolveCommercialStatus(Part part) {
        if (part == null || part.getStatus() == null) {
            return null;
        }
        return part.getStatus().name();
    }
}
