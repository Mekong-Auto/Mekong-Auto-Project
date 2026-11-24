package com.mekong.parts.repository;

import com.mekong.parts.entity.PartInventory;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy xuất dữ liệu tồn kho phụ tùng (bảng public.part_inventory).
 */
@Repository
public interface PartInventoryRepository extends JpaRepository<PartInventory, Integer> {

    /**
     * Khóa bi quan (PESSIMISTIC_WRITE) bản ghi tồn kho theo UUID phụ tùng phục vụ cập nhật đồng thời.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT pi FROM PartInventory pi WHERE pi.partId = :partId")
    Optional<PartInventory> findByPartIdForUpdate(@Param("partId") UUID partId);

    /**
     * Tìm thông tin tồn kho theo UUID phụ tùng (duy nhất).
     */
    Optional<PartInventory> findByPartId(UUID partId);

    /**
     * Kiểm tra sự tồn tại của bản ghi tồn kho theo UUID phụ tùng.
     */
    boolean existsByPartId(UUID partId);

    /**
     * Tìm danh sách tồn kho theo vị trí kho hàng.
     */
    List<PartInventory> findByWarehouseLocation(String warehouseLocation);

    /**
     * Lấy danh sách tồn kho hàng loạt theo danh sách partId để chống N+1 query.
     */
    List<PartInventory> findByPartIdIn(Collection<UUID> partIds);
}
