package com.mekong.sales.repository;

import com.mekong.sales.entity.Customer;
import java.util.UUID;
import java.util.Optional;
import java.util.List;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface CustomerRepository extends JpaRepository<Customer, UUID>, JpaSpecificationExecutor<Customer> {
    @Query("select c.customerId from Customer c where c.userId = :userId")
    Optional<UUID> findCustomerIdByUserId(@Param("userId") UUID userId);

    @Query(value = """
            select * from public.customers
            where regexp_replace(phone, '[[:space:]]', '', 'g') = :phone
            order by created_at asc
            limit 1
            """, nativeQuery = true)
    Optional<Customer> findByNormalizedPhone(@Param("phone") String phone);

    @Query(value = """
            select * from public.customers
            where regexp_replace(phone, '[[:space:]]', '', 'g') = :phone
            order by created_at asc
            """, nativeQuery = true)
    List<Customer> findAllByNormalizedPhone(@Param("phone") String phone);

    @Query("""
            select c from Customer c
            where lower(trim(c.email)) = :email
            order by c.createdAt asc
            """)
    List<Customer> findAllByNormalizedEmail(@Param("email") String email);

    @Query("""
            select c from Customer c
            where c.customerId = :id
              and (c.salesStaffId = :owner or exists (
                  select l.leadId from Lead l
                  where l.customerId = c.customerId
                    and l.assignedSalesStaffId = :owner
              ))
            """)
    Optional<Customer> findByIdAndAssignedStaff(@Param("id") UUID id, @Param("owner") UUID owner);

    @Query("""
            select c from Customer c
            where c.customerId = :id
              and exists (select l.leadId from Lead l where l.customerId = c.customerId)
            """)
    Optional<Customer> findByIdWithLead(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Customer c where c.customerId = :id")
    Optional<Customer> lockById(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select c from Customer c
            where c.customerId = :id
              and (c.salesStaffId = :owner or exists (
                  select l.leadId from Lead l
                  where l.customerId = c.customerId
                    and l.assignedSalesStaffId = :owner
              ))
            """)
    Optional<Customer> lockByIdAndAssignedStaff(@Param("id") UUID id, @Param("owner") UUID owner);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select c from Customer c
            where c.customerId = :id
              and exists (select l.leadId from Lead l where l.customerId = c.customerId)
            """)
    Optional<Customer> lockByIdWithLead(@Param("id") UUID id);

    @Query("""
            select case when count(l) > 0 then true else false end
            from Lead l
            where l.customerId = :customerId
              and l.assignedSalesStaffId = :owner
            """)
    boolean existsAssignedLead(@Param("customerId") UUID customerId, @Param("owner") UUID owner);

    Optional<Customer> findByPhone(String phone);
    boolean existsByPhone(String phone);
    boolean existsByIdentityNumber(String identityNumber);
    boolean existsByPhoneAndCustomerIdNot(String phone, UUID customerId);
    boolean existsByIdentityNumberAndCustomerIdNot(String identityNumber, UUID customerId);
}
