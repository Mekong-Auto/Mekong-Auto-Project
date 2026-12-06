package com.mekong.parts.repository;

import com.mekong.parts.entity.PartOutboundIssue;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository quản lý phiếu xuất kho phụ tùng thực tế (bảng public.part_outbound_issues).
 */
@Repository
public interface PartOutboundIssueRepository extends JpaRepository<PartOutboundIssue, UUID> {

    /**
     * Tìm phiếu xuất theo requestId chống xuất trùng (Idempotency key).
     */
    Optional<PartOutboundIssue> findByRequestId(UUID requestId);

    /**
     * Tra cứu danh sách các lần xuất kho theo Lệnh sửa chữa.
     */
    List<PartOutboundIssue> findByJobCardIdOrderByCreatedAtDesc(UUID jobCardId);

    /**
     * Tra cứu danh sách các lần xuất kho theo Phiếu giữ chỗ.
     */
    List<PartOutboundIssue> findByReservationReservationIdOrderByCreatedAtAsc(UUID reservationId);
}
