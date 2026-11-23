package com.mekong.sales.repository;

import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.SalesContractItem;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ContractItemRepository extends JpaRepository<SalesContractItem, UUID> {
    List<SalesContractItem> findByContractIdOrderByIdAsc(UUID contractId);

    @Query("select sum(i.totalAmount) from SalesContractItem i where i.contractId = :id and i.itemType in :types")
    BigDecimal sumByContractAndTypes(@Param("id") UUID id, @Param("types") Collection<ContractItemType> types);
}
