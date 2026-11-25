package com.mekong.sales.repository;

import com.mekong.sales.entity.Customer;
import java.util.UUID;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface CustomerRepository extends JpaRepository<Customer, UUID>, JpaSpecificationExecutor<Customer> {
    @Query("select c.customerId from Customer c where c.userId = :userId")
    Optional<UUID> findCustomerIdByUserId(@Param("userId") UUID userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Customer c where c.customerId = :id")
    Optional<Customer> lockById(@Param("id") UUID id);

    boolean existsByPhone(String phone);
    boolean existsByIdentityNumber(String identityNumber);
    boolean existsByPhoneAndCustomerIdNot(String phone, UUID customerId);
    boolean existsByIdentityNumberAndCustomerIdNot(String identityNumber, UUID customerId);
}
