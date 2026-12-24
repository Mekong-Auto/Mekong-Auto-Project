package com.mekong.identity.repository;

import com.mekong.identity.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.List;
import java.util.UUID;

public interface UserRepository extends JpaRepository<UserEntity, UUID> {

    @Query("SELECT u FROM UserEntity u WHERE LOWER(u.username) = LOWER(:identifier) OR LOWER(u.email) = LOWER(:identifier) OR u.phone = :identifier")
    Optional<UserEntity> findByIdentifier(@Param("identifier") String identifier);

    @Query("""
            select distinct u from UserEntity u
            join u.roles r
            where u.userType = 'INTERNAL'
              and u.active = true
              and r.roleCode = :roleCode
            order by u.fullName, u.userId
            """)
    List<UserEntity> findActiveInternalUsersWithRole(@Param("roleCode") String roleCode);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCaseAndUserIdNot(String email, UUID userId);

    boolean existsByPhone(String phone);

    boolean existsByPhoneAndUserIdNot(String phone, UUID userId);

    boolean existsByUsernameIgnoreCase(String username);

    @Query("""
            select count(distinct u) from UserEntity u
            join u.roles r
            where u.active = true
              and r.roleCode = :roleCode
            """)
    long countActiveUsersWithRole(@Param("roleCode") String roleCode);

    Optional<UserEntity> findByPhone(String phone);
}
