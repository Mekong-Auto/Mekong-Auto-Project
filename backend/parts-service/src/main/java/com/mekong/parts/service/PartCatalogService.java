package com.mekong.parts.service;

import com.mekong.parts.dto.CreatePartRequestDTO;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.PartDetailDTO;
import com.mekong.parts.dto.PartSummaryDTO;
import com.mekong.parts.dto.UpdatePartRequestDTO;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

/**
 * Service quản lý danh mục và tra cứu phụ tùng xe (Hỗ trợ nghiệp vụ CRUD T01–T05).
 */
public interface PartCatalogService {

    /**
     * Lấy danh sách phụ tùng có phân trang và tìm kiếm theo từ khóa (mã hoặc tên).
     * Kết hợp dữ liệu tồn kho bằng kỹ thuật batching chống N+1 query.
     */
    Page<PartSummaryDTO> getPartsCatalog(String keyword, Pageable pageable);

    /**
     * Lấy danh sách phụ tùng có phân trang, tìm kiếm và lọc theo trạng thái kinh doanh.
     */
    Page<PartSummaryDTO> getPartsCatalog(String keyword, PartCommercialStatus status, Pageable pageable);

    /**
     * Lấy thông tin chi tiết phụ tùng theo UUID.
     */
    PartDetailDTO getPartDetailById(UUID partId);

    /**
     * Lấy thông tin chi tiết phụ tùng theo mã định danh duy nhất (partNumber).
     */
    PartDetailDTO getPartDetailByPartNumber(String partNumber);

    /**
     * Thêm mới phụ tùng vào danh mục (T01 - Create).
     */
    PartDetailDTO createPart(CreatePartRequestDTO request);

    /**
     * Cập nhật thông tin phụ tùng trong danh mục (T03 - Update).
     */
    PartDetailDTO updatePart(UUID partId, UpdatePartRequestDTO request);

    /**
     * Ngừng kinh doanh phụ tùng (Soft Delete) (T04 - Discontinue).
     */
    PartDetailDTO discontinuePart(UUID partId);

    /**
     * Cập nhật trạng thái kinh doanh thương mại (T05 - Reactivate / Status).
     */
    PartDetailDTO updatePartStatus(UUID partId, PartCommercialStatus status);
}
