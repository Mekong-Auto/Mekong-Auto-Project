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
            WHERE (:fromTs IS NULL OR created_at >= :fromTs)
              AND (:toTs IS NULL OR created_at <= :toTs)
            """, nativeQuery = true)
    List<Object[]> summarizeRevenue(@Param("fromTs") LocalDateTime fromTs, @Param("toTs") LocalDateTime toTs);
}
