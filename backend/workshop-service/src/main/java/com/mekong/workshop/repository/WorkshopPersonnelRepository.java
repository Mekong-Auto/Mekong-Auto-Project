package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WorkshopPersonnel;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;
import java.util.Optional;

public interface WorkshopPersonnelRepository extends JpaRepository<WorkshopPersonnel, UUID> {

    Optional<WorkshopPersonnel> findByLoginUsername(String loginUsername);

    List<WorkshopPersonnel> findByLoginUsernameIn(List<String> loginUsernames);

    Optional<WorkshopPersonnel> findByLoginUsernameAndActiveTrue(String loginUsername);

    Optional<WorkshopPersonnel> findByLoginUsernameAndRoleCodeAndActiveTrue(
            String loginUsername, String roleCode);

    Optional<WorkshopPersonnel> findByIdAndRoleCodeAndActiveTrue(UUID id, String roleCode);

    Optional<WorkshopPersonnel> findFirstByRoleCodeAndActiveTrueOrderByIdAsc(String roleCode);

    List<WorkshopPersonnel> findByRoleCodeOrderByFullNameAsc(String roleCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select personnel from WorkshopPersonnel personnel where personnel.id = :personnelId")
    Optional<WorkshopPersonnel> findByIdForUpdate(@Param("personnelId") UUID personnelId);
}
