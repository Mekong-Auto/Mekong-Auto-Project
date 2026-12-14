package com.mekong.workshop.repository;

import com.mekong.workshop.entity.ServiceOperation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ServiceOperationRepository extends JpaRepository<ServiceOperation, UUID> {
    Optional<ServiceOperation> findByOperationCodeAndActiveTrue(String operationCode);
    Optional<ServiceOperation> findByOperationCodeIgnoreCase(String operationCode);

    @Query("""
            SELECT operation
            FROM ServiceOperation operation
            WHERE operation.active = true
              AND operation.model IS NULL
            ORDER BY operation.category ASC, operation.operationCode ASC
            """)
    List<ServiceOperation> findActiveGenericOperations();

    @Query("""
            SELECT operation
            FROM ServiceOperation operation
            WHERE operation.active = true
              AND operation.model IS NULL
              AND UPPER(operation.category) = UPPER(:category)
            ORDER BY operation.category ASC, operation.operationCode ASC
            """)
    List<ServiceOperation> findActiveGenericOperationsByCategory(@Param("category") String category);

    @Query("""
            SELECT operation
            FROM ServiceOperation operation
            WHERE operation.active = true
              AND (operation.model IS NULL OR UPPER(operation.model) = UPPER(:model))
            ORDER BY operation.category ASC, operation.operationCode ASC
            """)
    List<ServiceOperation> findActiveOperationsForModel(@Param("model") String model);

    @Query("""
            SELECT operation
            FROM ServiceOperation operation
            WHERE operation.active = true
              AND (operation.model IS NULL OR UPPER(operation.model) = UPPER(:model))
              AND UPPER(operation.category) = UPPER(:category)
            ORDER BY operation.category ASC, operation.operationCode ASC
            """)
    List<ServiceOperation> findActiveOperationsForModelAndCategory(
            @Param("model") String model,
            @Param("category") String category);
}
