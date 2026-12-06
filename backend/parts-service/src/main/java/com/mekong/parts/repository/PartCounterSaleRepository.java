package com.mekong.parts.repository;

import com.mekong.parts.entity.PartCounterSale;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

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
}
