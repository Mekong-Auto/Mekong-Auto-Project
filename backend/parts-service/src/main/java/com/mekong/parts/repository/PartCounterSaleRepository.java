package com.mekong.parts.repository;

import com.mekong.parts.entity.PartCounterSale;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy xuất dữ liệu phiếu bán lẻ phụ tùng (bảng public.part_counter_sales).
 */
@Repository
public interface PartCounterSaleRepository extends JpaRepository<PartCounterSale, UUID>, JpaSpecificationExecutor<PartCounterSale> {

    /**
     * Tìm phiếu bán theo mã phiếu duy nhất (sale_number).
     */
    Optional<PartCounterSale> findBySaleNumber(String saleNumber);

    /**
     * Kiểm tra sự tồn tại của mã phiếu bán.
     */
    boolean existsBySaleNumber(String saleNumber);

    /**
     * Tìm phiếu bán theo mã định danh yêu cầu idempotency (request_id).
     */
    Optional<PartCounterSale> findByRequestId(String requestId);

    /**
     * Kiểm tra sự tồn tại của request_id.
     */
    boolean existsByRequestId(String requestId);

    @Query(value = """
            SELECT COUNT(*), COALESCE(SUM(total_amount), 0)
            FROM public.part_counter_sales
            WHERE created_at >= (cast(:fromTs as timestamp) at time zone 'Asia/Ho_Chi_Minh')
              AND created_at <= (cast(:toTs as timestamp) at time zone 'Asia/Ho_Chi_Minh')
            """, nativeQuery = true)
    List<Object[]> summarizeRevenue(@Param("fromTs") LocalDateTime fromTs, @Param("toTs") LocalDateTime toTs);

    @Query(value = """
            SELECT COALESCE(SUM(i.quantity * p.unit_cost), 0)
            FROM public.part_counter_sale_items i
            JOIN public.part_counter_sales s ON s.sale_id = i.sale_id
            JOIN public.parts p ON p.part_id = i.part_id
            WHERE s.created_at >= (cast(:fromTs as timestamp) at time zone 'Asia/Ho_Chi_Minh')
              AND s.created_at <= (cast(:toTs as timestamp) at time zone 'Asia/Ho_Chi_Minh')
            """, nativeQuery = true)
    java.math.BigDecimal summarizeCounterSaleCost(@Param("fromTs") LocalDateTime fromTs, @Param("toTs") LocalDateTime toTs);
}
