package com.mekong.parts.repository;

import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.entity.PartPurchaseOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PartPurchaseOrderRepository extends JpaRepository<PartPurchaseOrder, UUID> {

    Optional<PartPurchaseOrder> findByPoNumber(String poNumber);

    boolean existsByPoNumber(String poNumber);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT po FROM PartPurchaseOrder po WHERE po.poId = :poId")
    Optional<PartPurchaseOrder> findByIdForUpdate(@Param("poId") UUID poId);

    @Query("SELECT DISTINCT po FROM PartPurchaseOrder po JOIN po.items item WHERE item.targetJobCardId = :jobCardId ORDER BY po.createdAt DESC")
    List<PartPurchaseOrder> findByJobCardId(@Param("jobCardId") UUID jobCardId);

    @Query("SELECT po FROM PartPurchaseOrder po WHERE (:status IS NULL OR po.orderStatus = :status) ORDER BY po.createdAt DESC")
    List<PartPurchaseOrder> findAllWithFilter(@Param("status") PartPurchaseOrderStatus status);

    /**
     * Tra cứu danh sách đơn mua hàng OEM bổ sung kho đại lý (Stock Replenishment).
     * Phân biệt cấp toàn bộ đơn: po_number có tiền tố PO- VÀ không có bất kỳ item nào gắn targetJobCardId hoặc targetPartRequestId.
     */
    @Query(value = "SELECT po FROM PartPurchaseOrder po " +
           "WHERE po.poNumber LIKE 'PO-%' " +
           "  AND NOT EXISTS (SELECT 1 FROM PartPOItem it WHERE it.purchaseOrder = po AND (it.targetJobCardId IS NOT NULL OR it.targetPartRequestId IS NOT NULL)) " +
           "  AND (:status IS NULL OR po.orderStatus = :status) " +
           "  AND (CAST(:startDateTime AS timestamp) IS NULL OR po.createdAt >= :startDateTime) " +
           "  AND (CAST(:endDateTime AS timestamp) IS NULL OR po.createdAt < :endDateTime) " +
           "ORDER BY po.createdAt DESC",
           countQuery = "SELECT COUNT(po) FROM PartPurchaseOrder po " +
           "WHERE po.poNumber LIKE 'PO-%' " +
           "  AND NOT EXISTS (SELECT 1 FROM PartPOItem it WHERE it.purchaseOrder = po AND (it.targetJobCardId IS NOT NULL OR it.targetPartRequestId IS NOT NULL)) " +
           "  AND (:status IS NULL OR po.orderStatus = :status) " +
           "  AND (CAST(:startDateTime AS timestamp) IS NULL OR po.createdAt >= :startDateTime) " +
           "  AND (CAST(:endDateTime AS timestamp) IS NULL OR po.createdAt < :endDateTime)")
    Page<PartPurchaseOrder> findStockReplenishmentOrders(
            @Param("status") PartPurchaseOrderStatus status,
            @Param("startDateTime") LocalDateTime startDateTime,
            @Param("endDateTime") LocalDateTime endDateTime,
            Pageable pageable);

    /**
     * Tra cứu chi tiết một đơn mua hàng OEM bổ sung kho theo poId.
     * Trả về Optional rỗng nếu poId không tồn tại hoặc thuộc về Backorder xe xưởng.
     */
    @Query("SELECT po FROM PartPurchaseOrder po " +
           "WHERE po.poId = :poId " +
           "  AND po.poNumber LIKE 'PO-%' " +
           "  AND NOT EXISTS (SELECT 1 FROM PartPOItem it WHERE it.purchaseOrder = po AND (it.targetJobCardId IS NOT NULL OR it.targetPartRequestId IS NOT NULL))")
    Optional<PartPurchaseOrder> findStockReplenishmentOrderById(@Param("poId") UUID poId);
}
