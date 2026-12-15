package com.mekong.identity.repository;

import com.mekong.identity.entity.CustomerProfile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface CustomerProfileRepository extends JpaRepository<CustomerProfile, UUID> {
    Optional<CustomerProfile> findByPhone(String phone);

    boolean existsByCustomerIdAndUserIdIsNotNull(UUID customerId);

    @Query("""
            select profile from CustomerProfile profile
            where (:phone = '' or profile.phone like concat('%', :phone, '%'))
              and (:name = '' or lower(profile.fullName) like lower(concat('%', :name, '%')))
            order by profile.fullName, profile.customerId
            """)
    Page<CustomerProfile> search(
            @Param("phone") String phone,
            @Param("name") String name,
            Pageable pageable);
}
