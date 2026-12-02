package com.mekong.workshop.repository;

import com.mekong.workshop.entity.ServiceQuotation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface ServiceQuotationRepository extends JpaRepository<ServiceQuotation, UUID> {
    List<ServiceQuotation> findByJobCardId(UUID jobCardId);

    List<ServiceQuotation> findByJobCardIdAndStatus(UUID jobCardId, String status);

    List<ServiceQuotation> findByJobCardIdInAndStatus(List<UUID> jobCardIds, String status);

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
}
