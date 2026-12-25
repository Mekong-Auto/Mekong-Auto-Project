package com.mekong.parts.repository;

import com.mekong.parts.entity.PartCustomerOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Repository
public interface PartCustomerOrderRepository extends JpaRepository<PartCustomerOrder, UUID> {

    List<PartCustomerOrder> findByCustomerIdOrderByCreatedAtDesc(UUID customerId);

    List<PartCustomerOrder> findAllByOrderByCreatedAtDesc();

    @Query(value = """
            SELECT COUNT(*), COALESCE(SUM(unit_price * quantity), 0)
            FROM public.part_customer_orders
            WHERE status <> 'CANCELLED'
              AND created_at >= :fromTs
              AND created_at <= :toTs
            """, nativeQuery = true)
    List<Object[]> summarizeRevenue(@Param("fromTs") LocalDateTime fromTs, @Param("toTs") LocalDateTime toTs);

    @Query(value = """
            SELECT
                COALESCE(SUM(CASE WHEN o.order_type = 'PICKUP' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN o.order_type = 'PICKUP' THEN o.unit_price * o.quantity ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN o.order_type = 'SERVICE' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN o.order_type = 'SERVICE' THEN o.unit_price * o.quantity ELSE 0 END), 0),
                COALESCE(SUM(o.quantity * p.unit_cost), 0)
            FROM public.part_customer_orders o
            JOIN public.parts p ON p.part_id = o.part_id
            WHERE o.status = 'COMPLETED'
              AND o.updated_at >= :fromTs
              AND o.updated_at <= :toTs
            """, nativeQuery = true)
    List<Object[]> summarizeCompletedOrdersByType(@Param("fromTs") LocalDateTime fromTs, @Param("toTs") LocalDateTime toTs);
}
