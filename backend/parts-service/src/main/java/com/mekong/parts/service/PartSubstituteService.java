package com.mekong.parts.service;

import com.mekong.parts.dto.substitute.PartSubstituteCreateRequestDTO;
import com.mekong.parts.dto.substitute.PartSubstituteItemResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteUpdateRequestDTO;

import java.util.List;
import java.util.UUID;

/**
 * Interface định nghĩa các nghiệp vụ quản lý mã phụ tùng thay thế tương đương.
 */
public interface PartSubstituteService {

    /**
     * Thiết lập quan hệ mã phụ tùng thay thế (hỗ trợ tùy chọn 2 chiều).
     *
     * @param partId  UUID của phụ tùng gốc
     * @param request Payload chứa substitutePartId, notes, và cờ bidirectional
     * @return DTO xác nhận quan hệ đã thiết lập
     */
    PartSubstituteResponseDTO createSubstitute(UUID partId, PartSubstituteCreateRequestDTO request);

    /**
     * Tra cứu danh sách mã thay thế trực tiếp theo UUID phụ tùng (kèm tồn kho thực tế).
     *
     * @param partId      UUID của phụ tùng
     * @param inStockOnly Cờ lọc chỉ lấy những mã còn hàng khả dụng
     * @return Danh sách chi tiết các mã thay thế
     */
    List<PartSubstituteItemResponseDTO> getSubstitutesByPartId(UUID partId, boolean inStockOnly);

    /**
     * Tra cứu danh sách mã thay thế trực tiếp theo mã partNumber (ví dụ PT-000001).
     *
     * @param partNumber  Mã chuỗi của phụ tùng
     * @param inStockOnly Cờ lọc chỉ lấy những mã còn hàng khả dụng
     * @return Danh sách chi tiết các mã thay thế
     */
    List<PartSubstituteItemResponseDTO> getSubstitutesByPartNumber(String partNumber, boolean inStockOnly);

    /**
     * Cập nhật ghi chú (notes) của quan hệ phụ tùng thay thế.
     *
     * @param partId           UUID của phụ tùng gốc
     * @param substitutePartId UUID của phụ tùng thay thế
     * @param request          Payload chứa notes mới
     * @return DTO xác nhận quan hệ sau khi cập nhật
     */
    PartSubstituteResponseDTO updateSubstituteNotes(UUID partId, UUID substitutePartId, PartSubstituteUpdateRequestDTO request);

    /**
     * Xóa quan hệ phụ tùng thay thế (không làm ảnh hưởng bản ghi phụ tùng trong bảng parts).
     *
     * @param partId           UUID của phụ tùng gốc
     * @param substitutePartId UUID của phụ tùng thay thế
     * @param bidirectional    Cờ chỉ định có xóa luôn chiều ngược lại nếu có hay không
     */
    void deleteSubstitute(UUID partId, UUID substitutePartId, boolean bidirectional);
}
