package com.mekong.parts.repository;

import com.mekong.parts.dto.PartReservationStatus;
import com.mekong.parts.entity.PartReservation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy xuất dữ liệu phiếu giữ chỗ phụ tùng (bảng public.part_reservations).
 */
@Repository
public interface PartReservationRepository extends JpaRepository<PartReservation, UUID> {

    /**
     * Tìm phiếu giữ chỗ theo báo giá và phiên bản báo giá (duy nhất).
     */
    Optional<PartReservation> findByQuotationIdAndQuotationVersion(UUID quotationId, Integer quotationVersion);

    /**
     * Tìm danh sách phiếu giữ chỗ theo Lệnh sửa chữa và trạng thái.
     */
    List<PartReservation> findByJobCardIdAndStatus(UUID jobCardId, PartReservationStatus status);

    /**
     * Tìm danh sách phiếu giữ chỗ theo Báo giá và trạng thái.
     */
    List<PartReservation> findByQuotationIdAndStatus(UUID quotationId, PartReservationStatus status);

    /**
     * Tìm tất cả các phiếu giữ chỗ theo Lệnh sửa chữa.
     */
    List<PartReservation> findByJobCardIdOrderByCreatedAtDesc(UUID jobCardId);

    /**
     * Tìm tất cả các phiếu giữ chỗ theo Báo giá, sắp xếp theo phiên bản giảm dần.
     */
    List<PartReservation> findByQuotationIdOrderByQuotationVersionDesc(UUID quotationId);
}
