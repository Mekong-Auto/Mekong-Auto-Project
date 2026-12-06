package com.mekong.parts.repository;

import com.mekong.parts.entity.PartCounterSaleItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository truy xuất dữ liệu chi tiết dòng phụ tùng của phiếu bán (bảng public.part_counter_sale_items).
 */
@Repository
public interface PartCounterSaleItemRepository extends JpaRepository<PartCounterSaleItem, UUID> {

    /**
     * Lấy danh sách phụ tùng theo saleId.
     */
    List<PartCounterSaleItem> findByCounterSale_SaleId(UUID saleId);

    /**
     * Lấy danh sách các dòng bán theo mã phụ tùng partId.
     */
    List<PartCounterSaleItem> findByPartId(UUID partId);
}
