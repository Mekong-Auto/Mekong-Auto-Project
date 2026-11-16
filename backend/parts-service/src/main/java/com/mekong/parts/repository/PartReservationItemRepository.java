package com.mekong.parts.repository;

import com.mekong.parts.entity.PartReservationItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository truy xuất dữ liệu chi tiết dòng phụ tùng giữ chỗ (bảng public.part_reservation_items).
 */
@Repository
public interface PartReservationItemRepository extends JpaRepository<PartReservationItem, UUID> {

    /**
     * Tìm danh sách các dòng giữ chỗ theo mã phiếu giữ chỗ.
     */
    List<PartReservationItem> findByReservationReservationId(UUID reservationId);

    /**
     * Tìm các dòng giữ chỗ theo phụ tùng.
     */
    List<PartReservationItem> findByPartId(UUID partId);
}
