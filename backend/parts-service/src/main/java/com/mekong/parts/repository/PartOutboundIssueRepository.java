package com.mekong.parts.repository;

import com.mekong.parts.entity.PartOutboundIssue;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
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

    @Query(value = """
            SELECT COUNT(DISTINCT o.issue_id), COALESCE(SUM(i.quantity_issued * i.unit_cost), 0)
            FROM public.part_outbound_issues o
            LEFT JOIN public.part_outbound_issue_items i ON i.issue_id = o.issue_id
            WHERE (:fromTs IS NULL OR o.created_at >= :fromTs)
              AND (:toTs IS NULL OR o.created_at <= :toTs)
            """, nativeQuery = true)
    List<Object[]> summarizeRevenue(@Param("fromTs") LocalDateTime fromTs, @Param("toTs") LocalDateTime toTs);
}
