package com.mekong.parts.repository;

import com.mekong.parts.entity.Part;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy xuất dữ liệu danh mục phụ tùng xe (bảng public.parts).
 */
@Repository
public interface PartRepository extends JpaRepository<Part, UUID> {

    /**
     * Tìm phụ tùng chính xác theo mã part_number (duy nhất).
     */
    Optional<Part> findByPartNumber(String partNumber);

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
}
