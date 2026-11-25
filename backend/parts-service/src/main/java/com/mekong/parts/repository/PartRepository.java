package com.mekong.parts.repository;

import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.entity.Part;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy xuất dữ liệu danh mục phụ tùng xe (bảng public.parts).
 */
@Repository
public interface PartRepository extends JpaRepository<Part, UUID> {

    /**
     * Khóa bi quan (PESSIMISTIC_WRITE) phụ tùng theo UUID phục vụ cập nhật giá vốn / tồn kho đồng thời.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Part p WHERE p.partId = :partId")
    Optional<Part> findByIdForUpdate(@Param("partId") UUID partId);

    /**
     * Tìm phụ tùng chính xác theo mã part_number (duy nhất).
     */
    Optional<Part> findByPartNumber(String partNumber);

    /**
     * Tìm danh sách phụ tùng theo danh sách mã part_number (hỗ trợ batch lookup).
     */
    java.util.List<Part> findByPartNumberIn(java.util.Collection<String> partNumbers);

    /**
     * Kiểm tra sự tồn tại của mã phụ tùng.
     */
    boolean existsByPartNumber(String partNumber);

    /**
     * Tìm kiếm phụ tùng theo tên có phân trang (không phân biệt hoa/thường).
     */
    Page<Part> findByPartNameContainingIgnoreCase(String keyword, Pageable pageable);

    /**
     * Tìm kiếm phụ tùng theo mã có phân trang (không phân biệt hoa/thường).
     */
    Page<Part> findByPartNumberContainingIgnoreCase(String keyword, Pageable pageable);

    /**
     * Tìm kiếm linh hoạt theo từ khóa xuất hiện trong mã HOẶC tên phụ tùng.
     */
    @Query("SELECT p FROM Part p WHERE LOWER(p.partNumber) LIKE LOWER(CONCAT('%', :keyword, '%')) OR LOWER(p.partName) LIKE LOWER(CONCAT('%', :keyword, '%'))")
    Page<Part> searchByKeyword(@Param("keyword") String keyword, Pageable pageable);

    /**
     * Lọc danh mục phụ tùng theo trạng thái thương mại (ACTIVE / DISCONTINUED) có phân trang ở tầng CSDL.
     */
    Page<Part> findAllByStatus(PartCommercialStatus status, Pageable pageable);

    /**
     * Tìm kiếm kết hợp từ khóa (mã HOẶC tên) và trạng thái thương mại có phân trang ở tầng CSDL.
     */
    @Query("SELECT p FROM Part p WHERE (LOWER(p.partNumber) LIKE LOWER(CONCAT('%', :keyword, '%')) OR LOWER(p.partName) LIKE LOWER(CONCAT('%', :keyword, '%'))) AND p.status = :status")
    Page<Part> searchByKeywordAndStatus(@Param("keyword") String keyword, @Param("status") PartCommercialStatus status, Pageable pageable);
}
