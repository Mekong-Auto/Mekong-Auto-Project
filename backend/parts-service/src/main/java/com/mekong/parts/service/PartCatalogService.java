package com.mekong.parts.service;

import com.mekong.parts.dto.PartDetailDTO;
import com.mekong.parts.dto.PartSummaryDTO;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

/**
 * Service quản lý danh mục và tra cứu phụ tùng xe.
 */
public interface PartCatalogService {

    /**
     * Lấy danh sách phụ tùng có phân trang và tìm kiếm theo từ khóa (mã hoặc tên).
     * Kết hợp dữ liệu tồn kho bằng kỹ thuật batching chống N+1 query.
     */
    Page<PartSummaryDTO> getPartsCatalog(String keyword, Pageable pageable);

    /**
     * Lấy thông tin chi tiết phụ tùng theo UUID.
     */
    PartDetailDTO getPartDetailById(UUID partId);

    /**
     * Lấy thông tin chi tiết phụ tùng theo mã định danh duy nhất (partNumber).
     */
    PartDetailDTO getPartDetailByPartNumber(String partNumber);
}
