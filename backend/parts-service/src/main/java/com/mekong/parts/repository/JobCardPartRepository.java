package com.mekong.parts.repository;

import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.entity.JobCardPart;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository thao tác với bảng public.job_card_parts trong database mekong_parts.
 * Phục vụ truy vấn và quản lý danh sách vật tư/phụ tùng cấp phát cho lệnh sửa chữa (Job Card).
 */
@Repository
public interface JobCardPartRepository extends JpaRepository<JobCardPart, UUID> {

    /**
     * Lấy toàn bộ danh sách phụ tùng thuộc một lệnh sửa chữa.
     */
    List<JobCardPart> findByJobCardId(UUID jobCardId);

    /**
     * Lấy danh sách phụ tùng thuộc lệnh sửa chữa với thứ tự ổn định.
     */
    List<JobCardPart> findByJobCardIdOrderByItemIdAsc(UUID jobCardId);

    /**
     * Lấy danh sách phụ tùng của lệnh sửa chữa theo trạng thái cụ thể (ví dụ: APPROVED, RESERVED, ISSUED).
     */
    List<JobCardPart> findByJobCardIdAndStatus(UUID jobCardId, JobCardPartStatus status);

    /**
     * Tra cứu tất cả các yêu cầu cấp phát của một mã phụ tùng cụ thể trên toàn hệ thống.
     */
    List<JobCardPart> findByPartId(UUID partId);

    /**
     * Tra cứu các yêu cầu của một mã phụ tùng theo trạng thái (ví dụ: đang RESERVED để tính tồn giữ chỗ).
     */
    List<JobCardPart> findByPartIdAndStatus(UUID partId, JobCardPartStatus status);

    /**
     * Đếm tổng số dòng phụ tùng được yêu cầu trong lệnh sửa chữa.
     */
    long countByJobCardId(UUID jobCardId);

    /**
     * Đếm số dòng phụ tùng theo trạng thái trong lệnh sửa chữa.
     */
    long countByJobCardIdAndStatus(UUID jobCardId, JobCardPartStatus status);
}
