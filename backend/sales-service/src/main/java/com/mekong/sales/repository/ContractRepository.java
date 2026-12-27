package com.mekong.sales.repository;

import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ContractRepository extends JpaRepository<SalesContract, UUID>, JpaSpecificationExecutor<SalesContract> {
    boolean existsByVinAndContractStatusNot(String vin, ContractStatus status);
    List<SalesContract> findAllByVinInAndContractStatusNot(Collection<String> vins, ContractStatus status);

    Optional<SalesContract> findByIdAndSalesStaffId(UUID id, UUID staff);
    Optional<SalesContract> findByIdAndCustomerId(UUID id, UUID customerId);
    Page<SalesContract> findByCustomerId(UUID customerId, Pageable pageable);
    Page<SalesContract> findByCustomerIdAndContractStatus(UUID customerId, ContractStatus contractStatus, Pageable pageable);
    long countByCustomerId(UUID customerId);
    long countByCustomerIdAndContractStatus(UUID customerId, ContractStatus contractStatus);
    boolean existsByReservationId(UUID reservationId);
    boolean existsByReservationIdAndContractStatusNot(UUID reservationId, ContractStatus status);
    boolean existsByVin(String vin);

    @Query(value = """
            SELECT coalesce(max(CAST(right(contract_number, 4) AS integer)), 0)
            FROM public.sales_contracts WHERE contract_number ~ :pattern
            """, nativeQuery = true)
    int maxContractNumberSuffix(@Param("pattern") String pattern);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from SalesContract c where c.id = :id")
    Optional<SalesContract> lockById(@Param("id") UUID id);

    // Match the workflow's latest document, never an older verified upload.
    @Query(value = """
            SELECT document_id AS id, content_sha256 AS hash, size_bytes AS size, content_type AS type FROM (
                SELECT document_id, document_status, content_sha256, size_bytes, content_type
                FROM public.sales_contract_signed_documents
                WHERE contract_id = :id
                ORDER BY uploaded_at DESC, document_id DESC LIMIT 1
            ) latest WHERE document_status = 'VERIFIED'
            """, nativeQuery = true)
    Optional<VerifiedDocument> latestVerifiedDocument(@Param("id") UUID id);

    interface VerifiedDocument {
        UUID getId();
        String getHash();
        long getSize();
        String getType();
    }

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from SalesContract c where c.id = :id and c.salesStaffId = :staff")
    Optional<SalesContract> lockByIdAndOwner(@Param("id") UUID id, @Param("staff") UUID staff);

    @Query(value = """
            SELECT contract_status AS status,
                   COUNT(*) AS cnt,
                   COALESCE(SUM(total_price), 0) AS total_val,
                   COALESCE(SUM(paid_amount), 0) AS paid_val
            FROM public.sales_contracts
            WHERE created_at >= :fromTs AND created_at <= :toTs
            GROUP BY contract_status
            """, nativeQuery = true)
    List<Object[]> aggregateRevenueByStatus(@Param("fromTs") OffsetDateTime fromTs, @Param("toTs") OffsetDateTime toTs);

    @Query("""
            select count(c), coalesce(sum(c.totalPrice), 0)
            from SalesContract c
            where c.signedAt is not null
              and c.signedAt >= :from
              and c.signedAt < :to
              and c.contractStatus <> com.mekong.sales.entity.ContractStatus.CANCELLED
            """)
    List<Object[]> summarizeSignedContractRevenue(
            @Param("from") OffsetDateTime from,
            @Param("to") OffsetDateTime to);

    @Query("""
            select c
            from SalesContract c
            where c.signedAt is not null
              and c.signedAt >= :from
              and c.signedAt < :to
              and c.contractStatus <> com.mekong.sales.entity.ContractStatus.CANCELLED
            order by c.signedAt asc, c.id asc
            """)
    List<SalesContract> findSignedContractsInRange(
            @Param("from") OffsetDateTime from,
            @Param("to") OffsetDateTime to);

    List<SalesContract> findByReservationIdIn(Collection<UUID> reservationIds);

    @Query(value = """
            select count(*) as "signedContractCount",
                   count(f.contract_id) as "confirmedVehicleCount",
                   sum(f.sale_before_vat) as "vehicleSaleBeforeVat",
                   sum(f.vat_amount) as "vehicleVatAmount",
                   sum(f.acquisition_cost_before_vat) as "acquisitionCostBeforeVat",
                   sum(f.sale_before_vat - f.acquisition_cost_before_vat) as "vehicleGrossProfit"
            from public.sales_contracts c
            left join public.sales_vehicle_financials f on f.contract_id = c.contract_id and f.vin = c.vin
            where c.signed_at >= :from and c.signed_at < :to and c.contract_status <> 'CANCELLED'
            """, nativeQuery = true)
    VehicleMarginRow summarizeSignedVehicleMargin(@Param("from") OffsetDateTime from, @Param("to") OffsetDateTime to);

    interface VehicleMarginRow {
        long getSignedContractCount();
        long getConfirmedVehicleCount();
        BigDecimal getVehicleSaleBeforeVat();
        BigDecimal getVehicleVatAmount();
        BigDecimal getAcquisitionCostBeforeVat();
        BigDecimal getVehicleGrossProfit();
    }
}
