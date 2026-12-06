package com.mekong.parts.repository;

import com.mekong.parts.entity.PartSubstitute;
import com.mekong.parts.entity.PartSubstituteId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository truy xuất dữ liệu quan hệ phụ tùng thay thế (bảng public.part_substitutes).
 */
@Repository
public interface PartSubstituteRepository extends JpaRepository<PartSubstitute, PartSubstituteId> {

    /**
     * Lấy danh sách các mã thay thế của một phụ tùng kèm thông tin chi tiết phụ tùng thay thế (Eager Fetch chống N+1).
     */
    @Query("SELECT s FROM PartSubstitute s JOIN FETCH s.substitutePart WHERE s.id.partId = :partId")
    List<PartSubstitute> findByPartIdWithSubstitutePart(@Param("partId") UUID partId);

    /**
     * Lấy danh sách quan hệ theo partId.
     */
    List<PartSubstitute> findByIdPartId(UUID partId);

    /**
     * Lấy danh sách quan hệ mà một phụ tùng đóng vai trò là mã thay thế.
     */
    List<PartSubstitute> findByIdSubstitutePartId(UUID substitutePartId);

    /**
     * Kiểm tra sự tồn tại của quan hệ thay thế giữa 2 phụ tùng.
     */
    boolean existsByIdPartIdAndIdSubstitutePartId(UUID partId, UUID substitutePartId);

    /**
     * Xóa quan hệ thay thế giữa 2 phụ tùng.
     */
    void deleteByIdPartIdAndIdSubstitutePartId(UUID partId, UUID substitutePartId);

    /**
     * Thêm mới bản ghi thay thế trực tiếp vào CSDL để đảm bảo ràng buộc khóa chính và chống JPA merge ghi đè khi cạnh tranh.
     */
    @org.springframework.data.jpa.repository.Modifying
    @Query(value = "INSERT INTO public.part_substitutes (part_id, substitute_part_id, notes) VALUES (:partId, :substitutePartId, :notes)", nativeQuery = true)
    int insertSubstitute(@Param("partId") UUID partId, @Param("substitutePartId") UUID substitutePartId, @Param("notes") String notes);
}
