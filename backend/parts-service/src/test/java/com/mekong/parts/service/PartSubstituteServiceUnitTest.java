package com.mekong.parts.service;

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
import com.mekong.parts.service.impl.PartSubstituteServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: PartSubstituteService (Nghiệp vụ Phụ tùng thay thế)")
class PartSubstituteServiceUnitTest {

    @Mock
    private PartSubstituteRepository substituteRepository;

    @Mock
    private PartRepository partRepository;

    @Mock
    private PartInventoryRepository partInventoryRepository;

    @InjectMocks
    private PartSubstituteServiceImpl substituteService;

    private Part partA;
    private Part partB;
    private PartInventory invB;

    @BeforeEach
    void setUp() {
        partA = Part.builder()
                .partId(UUID.randomUUID())
                .partNumber("PT-000001")
                .partName("Má phanh Corolla Cross")
                .unit("Bộ")
                .unitCost(new BigDecimal("1000000.00"))
                .retailPrice(new BigDecimal("1500000.00"))
                .minSafetyStock(5)
                .warrantyMonths((short) 12)
                .build();

        partB = Part.builder()
                .partId(UUID.randomUUID())
                .partNumber("PT-000002")
                .partName("Má phanh Akebono")
                .unit("Bộ")
                .unitCost(new BigDecimal("1100000.00"))
                .retailPrice(new BigDecimal("1600000.00"))
                .minSafetyStock(3)
                .warrantyMonths((short) 12)
                .build();

        invB = PartInventory.builder()
                .inventoryId(101)
                .partId(partB.getPartId())
                .quantityOnHand(15)
                .quantityReserved(5)
                .warehouseLocation("KHO-TEST-B")
                .build();
    }

    @Test
    @DisplayName("Tạo quan hệ thay thế 1 chiều thành công")
    void testCreateSubstitute_OneWay_Success() {
        when(partRepository.findById(partA.getPartId())).thenReturn(Optional.of(partA));
        when(partRepository.findById(partB.getPartId())).thenReturn(Optional.of(partB));
        when(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(partA.getPartId(), partB.getPartId())).thenReturn(false);

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(partB.getPartId())
                .notes("Chuẩn Akebono OEM")
                .bidirectional(false)
                .build();

        PartSubstituteResponseDTO response = substituteService.createSubstitute(partA.getPartId(), request);

        assertThat(response).isNotNull();
        assertThat(response.getPartId()).isEqualTo(partA.getPartId());
        assertThat(response.getSubstitutePartId()).isEqualTo(partB.getPartId());
        assertThat(response.getNotes()).isEqualTo("Chuẩn Akebono OEM");
        assertThat(response.isBidirectional()).isFalse();

        verify(substituteRepository, times(1)).insertSubstitute(partA.getPartId(), partB.getPartId(), "Chuẩn Akebono OEM");
    }

    @Test
    @DisplayName("Tạo quan hệ thay thế 2 chiều thành công (lưu 2 bản ghi A->B và B->A theo canonical order)")
    void testCreateSubstitute_Bidirectional_Success() {
        when(partRepository.findById(partA.getPartId())).thenReturn(Optional.of(partA));
        when(partRepository.findById(partB.getPartId())).thenReturn(Optional.of(partB));
        when(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(partA.getPartId(), partB.getPartId())).thenReturn(false);
        when(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(partB.getPartId(), partA.getPartId())).thenReturn(false);

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(partB.getPartId())
                .notes("Thay thế tương đương 2 chiều")
                .bidirectional(true)
                .build();

        PartSubstituteResponseDTO response = substituteService.createSubstitute(partA.getPartId(), request);

        assertThat(response).isNotNull();
        assertThat(response.isBidirectional()).isTrue();

        // Kiểm tra lưu 2 bản ghi theo canonical ordering
        verify(substituteRepository, times(1)).insertSubstitute(partA.getPartId(), partB.getPartId(), "Thay thế tương đương 2 chiều");
        verify(substituteRepository, times(1)).insertSubstitute(partB.getPartId(), partA.getPartId(), "Thay thế tương đương 2 chiều");
    }

    @Test
    @DisplayName("Tạo 2 chiều khi 1 chiều A->B đã có sẵn -> Lưu bổ sung chiều B->A và không ghi đè notes của A->B")
    void testCreateSubstitute_Bidirectional_OneDirectionAlreadyExists() {
        when(partRepository.findById(partA.getPartId())).thenReturn(Optional.of(partA));
        when(partRepository.findById(partB.getPartId())).thenReturn(Optional.of(partB));
        when(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(partA.getPartId(), partB.getPartId())).thenReturn(true);
        when(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(partB.getPartId(), partA.getPartId())).thenReturn(false);

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(partB.getPartId())
                .notes("Ghi chú chiều mới B->A")
                .bidirectional(true)
                .build();

        PartSubstituteResponseDTO response = substituteService.createSubstitute(partA.getPartId(), request);

        assertThat(response).isNotNull();
        assertThat(response.isBidirectional()).isTrue();

        // Chỉ lưu duy nhất chiều còn thiếu B->A, không ghi đè A->B
        verify(substituteRepository, times(1)).insertSubstitute(partB.getPartId(), partA.getPartId(), "Ghi chú chiều mới B->A");
        verify(substituteRepository, never()).insertSubstitute(partA.getPartId(), partB.getPartId(), "Ghi chú chiều mới B->A");
    }

    @Test
    @DisplayName("Tự thay thế chính mình (Self-substitution) -> Ném IllegalArgumentException")
    void testCreateSubstitute_SelfSubstitution_ThrowsException() {
        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(partA.getPartId()) // Cùng ID
                .notes("Tự thay thế")
                .build();

        assertThatThrownBy(() -> substituteService.createSubstitute(partA.getPartId(), request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("không thể tự thay thế chính nó");

        verify(substituteRepository, never()).insertSubstitute(any(), any(), any());
    }

    @Test
    @DisplayName("Phụ tùng gốc không tồn tại -> Ném ResourceNotFoundException")
    void testCreateSubstitute_PartNotFound_ThrowsException() {
        UUID unknownId = UUID.randomUUID();
        when(partRepository.findById(unknownId)).thenReturn(Optional.empty());

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(partB.getPartId())
                .build();

        assertThatThrownBy(() -> substituteService.createSubstitute(unknownId, request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Không tìm thấy phụ tùng gốc");
    }

    @Test
    @DisplayName("Quan hệ thay thế đã tồn tại -> Ném PartSubstituteConflictException (409)")
    void testCreateSubstitute_Duplicate_ThrowsConflict() {
        when(partRepository.findById(partA.getPartId())).thenReturn(Optional.of(partA));
        when(partRepository.findById(partB.getPartId())).thenReturn(Optional.of(partB));
        when(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(partA.getPartId(), partB.getPartId())).thenReturn(true);

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(partB.getPartId())
                .bidirectional(false)
                .build();

        assertThatThrownBy(() -> substituteService.createSubstitute(partA.getPartId(), request))
                .isInstanceOf(PartSubstituteConflictException.class)
                .hasMessageContaining("đã tồn tại");
    }

    @Test
    @DisplayName("Tra cứu danh sách mã thay thế: Trả về tồn khả dụng chính xác, không trả unitCost")
    void testGetSubstitutesByPartId_Success() {
        when(partRepository.existsById(partA.getPartId())).thenReturn(true);

        PartSubstitute sub = PartSubstitute.builder()
                .id(new PartSubstituteId(partA.getPartId(), partB.getPartId()))
                .part(partA)
                .substitutePart(partB)
                .notes("Tương thích tốt")
                .build();
        when(substituteRepository.findByPartIdWithSubstitutePart(partA.getPartId())).thenReturn(List.of(sub));
        when(partInventoryRepository.findByPartIdIn(List.of(partB.getPartId()))).thenReturn(List.of(invB));

        List<PartSubstituteItemResponseDTO> list = substituteService.getSubstitutesByPartId(partA.getPartId(), false);

        assertThat(list).hasSize(1);
        PartSubstituteItemResponseDTO item = list.get(0);
        assertThat(item.getSubstitutePartId()).isEqualTo(partB.getPartId());
        assertThat(item.getSubstitutePartNumber()).isEqualTo(partB.getPartNumber());
        assertThat(item.getQuantityOnHand()).isEqualTo(15);
        assertThat(item.getQuantityReserved()).isEqualTo(5);
        assertThat(item.getQuantityAvailable()).isEqualTo(10); // 15 - 5
        assertThat(item.getStockStatus()).isEqualTo(StockStatus.IN_STOCK); // 10 > minSafetyStock (3)
        assertThat(item.getRetailPrice()).isEqualByComparingTo(new BigDecimal("1600000.00"));
    }

    @Test
    @DisplayName("Tra cứu với cờ inStockOnly = true: Lọc bỏ mã hết hàng")
    void testGetSubstitutesByPartId_InStockOnly_FiltersOutOfStock() {
        when(partRepository.existsById(partA.getPartId())).thenReturn(true);

        PartSubstitute sub = PartSubstitute.builder()
                .id(new PartSubstituteId(partA.getPartId(), partB.getPartId()))
                .part(partA)
                .substitutePart(partB)
                .notes("Hết hàng")
                .build();

        PartInventory outOfStockInv = PartInventory.builder()
                .inventoryId(102)
                .partId(partB.getPartId())
                .quantityOnHand(3)
                .quantityReserved(3) // available = 0
                .build();

        when(substituteRepository.findByPartIdWithSubstitutePart(partA.getPartId())).thenReturn(List.of(sub));
        when(partInventoryRepository.findByPartIdIn(List.of(partB.getPartId()))).thenReturn(List.of(outOfStockInv));

        List<PartSubstituteItemResponseDTO> list = substituteService.getSubstitutesByPartId(partA.getPartId(), true);

        assertThat(list).isEmpty(); // Bị lọc bỏ vì available = 0
    }

    @Test
    @DisplayName("Cập nhật ghi chú (notes) của quan hệ thay thế thành công")
    void testUpdateSubstituteNotes_Success() {
        PartSubstitute sub = PartSubstitute.builder()
                .id(new PartSubstituteId(partA.getPartId(), partB.getPartId()))
                .part(partA)
                .substitutePart(partB)
                .notes("Ghi chú ban đầu")
                .build();

        when(substituteRepository.findById(new PartSubstituteId(partA.getPartId(), partB.getPartId()))).thenReturn(Optional.of(sub));
        when(substituteRepository.existsByIdPartIdAndIdSubstitutePartId(partB.getPartId(), partA.getPartId())).thenReturn(false);

        PartSubstituteUpdateRequestDTO updateReq = PartSubstituteUpdateRequestDTO.builder()
                .notes("Ghi chú mới được cập nhật")
                .build();

        PartSubstituteResponseDTO response = substituteService.updateSubstituteNotes(partA.getPartId(), partB.getPartId(), updateReq);

        assertThat(response).isNotNull();
        assertThat(response.getNotes()).isEqualTo("Ghi chú mới được cập nhật");
        assertThat(sub.getNotes()).isEqualTo("Ghi chú mới được cập nhật");

        verify(substituteRepository, times(1)).save(sub);
    }

    @Test
    @DisplayName("Xóa quan hệ thay thế 1 chiều thành công")
    void testDeleteSubstitute_OneWay_Success() {
        PartSubstituteId id = new PartSubstituteId(partA.getPartId(), partB.getPartId());
        when(substituteRepository.existsById(id)).thenReturn(true);

        substituteService.deleteSubstitute(partA.getPartId(), partB.getPartId(), false);

        verify(substituteRepository, times(1)).deleteById(id);
        verify(substituteRepository, never()).deleteById(new PartSubstituteId(partB.getPartId(), partA.getPartId()));
    }

    @Test
    @DisplayName("Xóa quan hệ thay thế 2 chiều thành công")
    void testDeleteSubstitute_Bidirectional_Success() {
        PartSubstituteId id = new PartSubstituteId(partA.getPartId(), partB.getPartId());
        PartSubstituteId reverseId = new PartSubstituteId(partB.getPartId(), partA.getPartId());

        when(substituteRepository.existsById(id)).thenReturn(true);
        when(substituteRepository.existsById(reverseId)).thenReturn(true);

        substituteService.deleteSubstitute(partA.getPartId(), partB.getPartId(), true);

        verify(substituteRepository, times(1)).deleteById(id);
        verify(substituteRepository, times(1)).deleteById(reverseId);
    }

    @Test
    @DisplayName("Kiểm thử commercial status: Trả về ACTIVE hoặc DISCONTINUED chính xác qua Part.getStatus()")
    void testResolveCommercialStatus_ReturnsCorrectStatus() {
        when(partRepository.existsById(partA.getPartId())).thenReturn(true);

        PartSubstitute sub = PartSubstitute.builder()
                .id(new PartSubstituteId(partA.getPartId(), partB.getPartId()))
                .part(partA)
                .substitutePart(partB)
                .notes("Kiểm thử commercial status")
                .build();

        when(substituteRepository.findByPartIdWithSubstitutePart(partA.getPartId())).thenReturn(List.of(sub));
        when(partInventoryRepository.findByPartIdIn(List.of(partB.getPartId()))).thenReturn(List.of(invB));

        // 1. Phụ tùng B đang ACTIVE
        partB.setStatus(com.mekong.parts.dto.PartCommercialStatus.ACTIVE);
        List<PartSubstituteItemResponseDTO> list1 = substituteService.getSubstitutesByPartId(partA.getPartId(), false);
        assertThat(list1).hasSize(1);
        assertThat(list1.get(0).getCommercialStatus()).isEqualTo("ACTIVE");

        // 2. Phụ tùng B chuyển sang DISCONTINUED
        partB.setStatus(com.mekong.parts.dto.PartCommercialStatus.DISCONTINUED);
        List<PartSubstituteItemResponseDTO> list2 = substituteService.getSubstitutesByPartId(partA.getPartId(), false);
        assertThat(list2).hasSize(1);
        assertThat(list2.get(0).getCommercialStatus()).isEqualTo("DISCONTINUED");
    }
}
