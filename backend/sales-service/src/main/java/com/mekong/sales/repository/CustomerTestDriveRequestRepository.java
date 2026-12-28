package com.mekong.sales.repository;

import com.mekong.sales.entity.CustomerTestDriveRequest;
import com.mekong.sales.entity.CustomerTestDriveRequestStatus;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CustomerTestDriveRequestRepository
        extends JpaRepository<CustomerTestDriveRequest, UUID>, JpaSpecificationExecutor<CustomerTestDriveRequest> {

    Optional<CustomerTestDriveRequest> findByIdAndCustomerUserId(UUID id, UUID customerUserId);

    Optional<CustomerTestDriveRequest> findByIdAndAssignedSalesStaffId(UUID id, UUID assignedSalesStaffId);

    Optional<CustomerTestDriveRequest> findByCustomerUserIdAndIdempotencyKey(UUID customerUserId, String idempotencyKey);

    Page<CustomerTestDriveRequest> findByCustomerUserIdOrderByCreatedAtDesc(UUID customerUserId, Pageable pageable);

    Page<CustomerTestDriveRequest> findByCustomerUserIdAndStatusOrderByCreatedAtDesc(
            UUID customerUserId, CustomerTestDriveRequestStatus status, Pageable pageable);

    boolean existsByRequestCode(String requestCode);

    boolean existsByAppointmentId(UUID appointmentId);

    @Query(value = """
            SELECT COALESCE(MAX(CAST(substring(request_code FROM '([0-9]{4})$') AS integer)), 0)
            FROM public.customer_test_drive_requests
            WHERE request_code ~ :pattern
            """, nativeQuery = true)
    int maxRequestCodeSuffix(@Param("pattern") String pattern);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from CustomerTestDriveRequest r where r.id = :id")
    Optional<CustomerTestDriveRequest> lockById(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from CustomerTestDriveRequest r where r.id = :id and r.customerUserId = :userId")
    Optional<CustomerTestDriveRequest> lockByIdAndCustomerUserId(@Param("id") UUID id, @Param("userId") UUID userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from CustomerTestDriveRequest r where r.id = :id and r.assignedSalesStaffId = :staffId")
    Optional<CustomerTestDriveRequest> lockByIdAndAssignedSalesStaffId(
            @Param("id") UUID id, @Param("staffId") UUID staffId);
}
