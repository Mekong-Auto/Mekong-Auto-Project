package com.mekong.workshop.repository;

import com.mekong.workshop.entity.Reception;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReceptionRepository extends JpaRepository<Reception, UUID>, JpaSpecificationExecutor<Reception> {
    Optional<Reception> findByAppointmentId(UUID appointmentId);

    Optional<Reception> findFirstByAppointmentIdAndStatusNotOrderByCreatedAtDesc(UUID appointmentId, String status);

    Optional<Reception> findFirstByAppointmentIdAndStatusOrderByCreatedAtDesc(UUID appointmentId, String status);

    List<Reception> findByCustomerIdOrderByCreatedAtDesc(UUID customerId);

    boolean existsByVinAndStatusIn(String vin, List<String> statuses);

    long countByVinAndStatusIn(String vin, List<String> statuses);

    List<Reception> findByVinAndStatusIn(String vin, List<String> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select reception from Reception reception where reception.id = :id")
    Optional<Reception> findByIdForUpdate(@Param("id") UUID id);

    @Query(value = "SELECT nextval('public.workshop_reception_code_seq')", nativeQuery = true)
    long nextReceptionCodeSequence();
}
