package com.mekong.sales.repository;

import com.mekong.sales.entity.SalesContractItem;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ContractItemRepository extends JpaRepository<SalesContractItem, UUID> {
    List<SalesContractItem> findByContractIdOrderByIdAsc(UUID contractId);
}
