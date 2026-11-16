package com.mekong.parts.repository;

import com.mekong.parts.entity.PartStockTransaction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository truy xuất dữ liệu lịch sử biến động kho phụ tùng.
 */
@Repository
public interface PartStockTransactionRepository extends JpaRepository<PartStockTransaction, UUID> {

    /**
     * Tra cứu toàn bộ lịch sử giao dịch của một phụ tùng theo thời gian giảm dần.
     */
    List<PartStockTransaction> findByPartIdOrderByCreatedAtDesc(UUID partId);

    /**
     * Tra cứu lịch sử giao dịch phân trang của một phụ tùng.
     */
    Page<PartStockTransaction> findByPartId(UUID partId, Pageable pageable);

    /**
     * Tra cứu giao dịch theo mã chứng từ tham chiếu (PO, hóa đơn, phiếu nhập).
     */
    List<PartStockTransaction> findByReferenceNumber(String referenceNumber);

    /**
     * Kiểm tra tồn tại giao dịch theo mã phụ tùng và mã chứng từ để chống nhập trùng lặp.
     */
    boolean existsByPartIdAndReferenceNumber(UUID partId, String referenceNumber);
}
