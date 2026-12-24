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
              AND (:fromTs IS NULL OR created_at >= :fromTs)
              AND (:toTs IS NULL OR created_at <= :toTs)
            """, nativeQuery = true)
    List<Object[]> summarizeRevenue(@Param("fromTs") LocalDateTime fromTs, @Param("toTs") LocalDateTime toTs);
}
