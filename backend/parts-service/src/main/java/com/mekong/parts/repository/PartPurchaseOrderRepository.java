package com.mekong.parts.repository;

import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.entity.PartPurchaseOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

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
}
