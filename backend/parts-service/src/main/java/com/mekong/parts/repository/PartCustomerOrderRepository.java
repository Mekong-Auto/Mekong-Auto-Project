package com.mekong.parts.repository;

import com.mekong.parts.entity.PartCustomerOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PartCustomerOrderRepository extends JpaRepository<PartCustomerOrder, UUID> {

    List<PartCustomerOrder> findByCustomerIdOrderByCreatedAtDesc(UUID customerId);

    List<PartCustomerOrder> findAllByOrderByCreatedAtDesc();
}
