package com.mekong.workshop.repository;

import com.mekong.workshop.dto.ServiceQuotationSummaryDTO;
import com.mekong.workshop.entity.ServiceQuotation;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface ServiceQuotationRepository extends JpaRepository<ServiceQuotation, UUID> {
    List<ServiceQuotation> findByJobCardId(UUID jobCardId);

    List<ServiceQuotation> findByJobCardIdIn(List<UUID> jobCardIds);

    List<ServiceQuotation> findByJobCardIdAndStatus(UUID jobCardId, String status);

    List<ServiceQuotation> findByJobCardIdInAndStatus(List<UUID> jobCardIds, String status);

    List<ServiceQuotation> findByJobCardIdInAndStatusIn(Collection<UUID> jobCardIds, Collection<String> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select quotation from ServiceQuotation quotation where quotation.jobCardId = :jobCardId")
    List<ServiceQuotation> findByJobCardIdForUpdate(@Param("jobCardId") UUID jobCardId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select quotation from ServiceQuotation quotation where quotation.id = :quotationId")
    java.util.Optional<ServiceQuotation> findByIdForUpdate(@Param("quotationId") UUID quotationId);

    @Query("""
            SELECT new com.mekong.workshop.dto.ServiceQuotationSummaryDTO(
                quotation.id, card.id, card.jobCardNumber, card.vin, vehicle.customerName,
                quotation.status, quotation.quotationVersion, quotation.current,
                quotation.totalLaborCost, quotation.totalPartsCost, quotation.taxAmount,
                quotation.grandTotal, quotation.createdAt, quotation.sentAt,
                quotation.customerApprovedAt, quotation.customerRejectedAt,
                quotation.partsReservedAt, quotation.rejectionReason,
                quotation.approvedBy, quotation.approvalChannel, quotation.approvedAt)
            FROM ServiceQuotation quotation
            JOIN JobCard card ON card.id = quotation.jobCardId
            LEFT JOIN CustomerVehicle vehicle ON vehicle.vin = card.vin
            WHERE (:filterByStatus = false OR quotation.status = :status)
              AND (:filterByJobCard = false OR card.id = :jobCardId)
              AND UPPER(card.vin) LIKE :vin
              AND (:filterByFromTime = false OR quotation.createdAt >= :fromTime)
              AND (:filterByToTime = false OR quotation.createdAt <= :toTime)
            ORDER BY CASE WHEN quotation.createdAt IS NULL THEN 1 ELSE 0 END,
                     quotation.createdAt DESC, quotation.id DESC
            """)
    List<ServiceQuotationSummaryDTO> findStaffSummaries(
            @Param("filterByStatus") boolean filterByStatus,
            @Param("status") String status,
            @Param("filterByJobCard") boolean filterByJobCard,
            @Param("jobCardId") UUID jobCardId,
            @Param("vin") String vin,
            @Param("filterByFromTime") boolean filterByFromTime,
            @Param("fromTime") LocalDateTime fromTime,
            @Param("filterByToTime") boolean filterByToTime,
            @Param("toTime") LocalDateTime toTime);

    @Query(value = """
            SELECT COALESCE(SUM(latest.grand_total), 0)
            FROM (
                SELECT quotation.grand_total,
                       ROW_NUMBER() OVER (
                           PARTITION BY quotation.job_card_id
                           ORDER BY quotation.quotation_version DESC,
                                    quotation.customer_approved_at DESC NULLS LAST,
                                    quotation.updated_at DESC NULLS LAST,
                                    quotation.created_at DESC NULLS LAST,
                                    quotation.quotation_id DESC
                       ) AS row_number
                FROM public.service_quotations quotation
                JOIN public.job_cards card ON card.job_card_id = quotation.job_card_id
                WHERE card.status = 'COMPLETED'
                  AND quotation.status = 'APPROVED'
            ) latest
            WHERE latest.row_number = 1
            """, nativeQuery = true)
    BigDecimal sumLatestApprovedRevenue();

    @Query(value = """
            SELECT COALESCE(SUM(latest.grand_total), 0)
            FROM (
                SELECT quotation.grand_total,
                       ROW_NUMBER() OVER (
                           PARTITION BY quotation.job_card_id
                           ORDER BY quotation.quotation_version DESC,
                                    quotation.customer_approved_at DESC NULLS LAST,
                                    quotation.updated_at DESC NULLS LAST,
                                    quotation.created_at DESC NULLS LAST,
                                    quotation.quotation_id DESC
                       ) AS row_number
                FROM public.service_quotations quotation
                JOIN public.job_cards card ON card.job_card_id = quotation.job_card_id
                WHERE card.status = 'COMPLETED'
                  AND quotation.status = 'APPROVED'
                  AND ((CAST(:fromTime AS timestamp) IS NULL
                       AND CAST(:toTime AS timestamp) IS NULL)
                       OR (quotation.customer_approved_at IS NOT NULL
                           AND (CAST(:fromTime AS timestamp) IS NULL
                                OR quotation.customer_approved_at >= CAST(:fromTime AS timestamp))
                           AND (CAST(:toTime AS timestamp) IS NULL
                                OR quotation.customer_approved_at < CAST(:toTime AS timestamp))))
            ) latest
            WHERE latest.row_number = 1
            """, nativeQuery = true)
    BigDecimal sumLatestApprovedRevenue(@Param("fromTime") java.time.LocalDateTime fromTime,
                                        @Param("toTime") java.time.LocalDateTime toTime);

    @Query(value = """
            SELECT COALESCE(SUM(latest.grand_total), 0)
            FROM (
                SELECT quotation.grand_total,
                       COALESCE(card.end_time, quotation.customer_approved_at, quotation.approved_at) AS settled_at,
                       ROW_NUMBER() OVER (
                           PARTITION BY quotation.job_card_id
                           ORDER BY quotation.quotation_version DESC,
                                    quotation.customer_approved_at DESC NULLS LAST,
                                    quotation.updated_at DESC NULLS LAST,
                                    quotation.created_at DESC NULLS LAST,
                                    quotation.quotation_id DESC
                       ) AS row_number
                FROM public.service_quotations quotation
                JOIN public.job_cards card ON card.job_card_id = quotation.job_card_id
                WHERE card.status IN ('COMPLETED', 'CLOSED')
                  AND card.billing_mode NOT IN ('WARRANTY_ONLY', 'RECALL_ONLY')
                  AND quotation.status IN ('APPROVED', 'PARTIALLY_APPROVED')
            ) latest
            WHERE latest.row_number = 1
              AND latest.settled_at IS NOT NULL
              AND latest.settled_at >= CAST(:fromTime AS timestamp)
              AND latest.settled_at < CAST(:toTime AS timestamp)
            """, nativeQuery = true)
    BigDecimal sumCustomerSettledRevenue(@Param("fromTime") java.time.LocalDateTime fromTime,
                                         @Param("toTime") java.time.LocalDateTime toTime);

    @Query(value = """
            SELECT latest.settled_at, latest.grand_total
            FROM (
                SELECT quotation.grand_total,
                       COALESCE(card.end_time, quotation.customer_approved_at, quotation.approved_at) AS settled_at,
                       ROW_NUMBER() OVER (
                           PARTITION BY quotation.job_card_id
                           ORDER BY quotation.quotation_version DESC,
                                    quotation.customer_approved_at DESC NULLS LAST,
                                    quotation.updated_at DESC NULLS LAST,
                                    quotation.created_at DESC NULLS LAST,
                                    quotation.quotation_id DESC
                       ) AS row_number
                FROM public.service_quotations quotation
                JOIN public.job_cards card ON card.job_card_id = quotation.job_card_id
                WHERE card.status IN ('COMPLETED', 'CLOSED')
                  AND card.billing_mode NOT IN ('WARRANTY_ONLY', 'RECALL_ONLY')
                  AND quotation.status IN ('APPROVED', 'PARTIALLY_APPROVED')
            ) latest
            WHERE latest.row_number = 1
              AND latest.settled_at IS NOT NULL
              AND latest.settled_at >= CAST(:fromTime AS timestamp)
              AND latest.settled_at < CAST(:toTime AS timestamp)
            ORDER BY latest.settled_at ASC
            """, nativeQuery = true)
    List<Object[]> findCustomerSettledRevenueEntries(@Param("fromTime") java.time.LocalDateTime fromTime,
                                                     @Param("toTime") java.time.LocalDateTime toTime);

    @Query("""
            select quotation from ServiceQuotation quotation
            where quotation.status in ('SENT_TO_CUSTOMER', 'SENT')
              and quotation.current = true
              and (
                    (quotation.sentAt is not null and quotation.sentAt < :cutoff)
                 or (quotation.sentAt is null and quotation.updatedAt is not null and quotation.updatedAt < :cutoff)
                 or (quotation.sentAt is null and quotation.updatedAt is null and quotation.createdAt < :cutoff)
              )
            order by quotation.sentAt asc, quotation.updatedAt asc, quotation.createdAt asc
            """)
    List<ServiceQuotation> findCurrentSentBefore(@Param("cutoff") LocalDateTime cutoff);
}
