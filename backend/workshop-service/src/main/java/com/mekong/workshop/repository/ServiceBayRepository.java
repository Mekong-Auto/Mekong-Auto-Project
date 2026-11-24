package com.mekong.workshop.repository;

import com.mekong.workshop.entity.ServiceBay;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ServiceBayRepository extends JpaRepository<ServiceBay, Short> {

    boolean existsByIdAndActiveTrue(Short id);

    long countByActiveTrue();
}
