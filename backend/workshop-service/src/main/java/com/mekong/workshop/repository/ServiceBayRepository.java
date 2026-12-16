package com.mekong.workshop.repository;

import com.mekong.workshop.entity.ServiceBay;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.List;
import java.util.Set;

@Repository
public interface ServiceBayRepository extends JpaRepository<ServiceBay, Short> {

    boolean existsByIdAndActiveTrue(Short id);

    long countByActiveTrue();

    long countByActiveTrueAndIdIn(Set<Short> ids);

    long countByActiveFalse();

    List<ServiceBay> findAllByOrderByIdAsc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select bay from ServiceBay bay where bay.active = true order by bay.id")
    List<ServiceBay> lockActiveBays();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select bay from ServiceBay bay where bay.id = :bayId and bay.active = true")
    Optional<ServiceBay> findActiveByIdForUpdate(@Param("bayId") Short bayId);
}
