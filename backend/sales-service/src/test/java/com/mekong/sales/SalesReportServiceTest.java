package com.mekong.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.mekong.sales.dto.request.AnalyticsRangeRequest;
import com.mekong.sales.dto.request.StaffRevenueSourceRequest;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservation;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.VinReservationRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.SalesReportService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.jpa.repository.Query;
import org.springframework.security.access.AccessDeniedException;

class SalesReportServiceTest {

    private final ContractRepository contracts = mock(ContractRepository.class);
    private final VinReservationRepository reservations = mock(VinReservationRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final SalesReportService service = new SalesReportService(contracts, reservations, actors);

    @ParameterizedTest
    @ValueSource(strings = {"SALES_MANAGER", "GENERAL_MANAGER", "SYSTEM_ADMIN"})
    void allowedRolesReturnNormalizedUtcSummaryAndVndCurrency(String role) {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of(role)));
        OffsetDateTime expectedFrom = OffsetDateTime.of(2026, 10, 1, 0, 0, 0, 0, ZoneOffset.UTC);
        OffsetDateTime expectedTo = OffsetDateTime.of(2026, 11, 1, 0, 0, 0, 0, ZoneOffset.UTC);
        when(contracts.summarizeSignedContractRevenue(expectedFrom, expectedTo))
                .thenReturn(List.<Object[]>of(new Object[]{3L, new BigDecimal("3250000000.00")}));

        var request = new AnalyticsRangeRequest();
        request.setFrom("2026-10-01T07:00:00+07:00");
        request.setTo("2026-11-01T07:00:00+07:00");

        var response = service.getContractRevenue(request);

        assertThat(response.from()).isEqualTo(expectedFrom);
        assertThat(response.to()).isEqualTo(expectedTo);
        assertThat(response.currency()).isEqualTo("VND");
        assertThat(response.signedContractCount()).isEqualTo(3L);
        assertThat(response.signedContractValue()).isEqualByComparingTo("3250000000.00");
        verify(contracts).summarizeSignedContractRevenue(expectedFrom, expectedTo);
    }

    @Test
    void emptyPeriodReturnsZeroCountAndZeroVndValue() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SYSTEM_ADMIN")));
        when(contracts.summarizeSignedContractRevenue(any(), any()))
                .thenReturn(List.<Object[]>of(new Object[]{0L, BigDecimal.ZERO}));

        var request = new AnalyticsRangeRequest();
        request.setFrom("2026-10-01T00:00:00Z");
        request.setTo("2026-10-02T00:00:00Z");

        var response = service.getContractRevenue(request);

        assertThat(response.currency()).isEqualTo("VND");
        assertThat(response.signedContractCount()).isZero();
        assertThat(response.signedContractValue()).isEqualByComparingTo("0.00");
    }

    @Test
    void vehicleMarginDistinguishesMissingFinancialsFromConfirmedNegativeMargin() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("GENERAL_MANAGER")));
        var covered = mock(ContractRepository.VehicleMarginRow.class);
        when(covered.getSignedContractCount()).thenReturn(3L);
        when(covered.getConfirmedVehicleCount()).thenReturn(1L);
        when(covered.getVehicleSaleBeforeVat()).thenReturn(new BigDecimal("800000000.00"));
        when(covered.getVehicleVatAmount()).thenReturn(new BigDecimal("80000000.00"));
        when(covered.getAcquisitionCostBeforeVat()).thenReturn(new BigDecimal("820000000.00"));
        when(covered.getVehicleGrossProfit()).thenReturn(new BigDecimal("-20000000.00"));
        var uncovered = mock(ContractRepository.VehicleMarginRow.class);
        when(uncovered.getSignedContractCount()).thenReturn(2L);
        when(contracts.summarizeSignedVehicleMargin(any(), any())).thenReturn(covered, uncovered);

        var request = new AnalyticsRangeRequest();
        request.setFrom("2026-10-01T07:00:00+07:00");
        request.setTo("2026-10-02T07:00:00+07:00");

        var confirmed = service.getVehicleMargin(request);
        assertThat(confirmed.confirmedVehicleCount()).isEqualTo(1);
        assertThat(confirmed.missingFinancialsCount()).isEqualTo(2);
        assertThat(confirmed.vehicleVatAmount()).isEqualByComparingTo("80000000.00");
        assertThat(confirmed.acquisitionCostBeforeVat()).isEqualByComparingTo("820000000.00");
        assertThat(confirmed.vehicleGrossProfit()).isEqualByComparingTo("-20000000.00");

        var missing = service.getVehicleMargin(request);
        assertThat(missing.confirmedVehicleCount()).isZero();
        assertThat(missing.missingFinancialsCount()).isEqualTo(2);
        assertThat(missing.vehicleVatAmount()).isNull();
        assertThat(missing.vehicleGrossProfit()).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"CAR_SALES_STAFF", "FINANCE_CASHIER", "CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC"})
    void disallowedRolesFailBeforeQueryingRepository(String role) {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of(role)));
        var request = new AnalyticsRangeRequest();
        request.setFrom("2026-10-01T00:00:00Z");
        request.setTo("2026-10-02T00:00:00Z");

        assertThatThrownBy(() -> service.getContractRevenue(request)).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(contracts);
    }

    @Test
    void repositoryQueryUsesSignedAtHalfOpenRangeAndExcludesCancelledAndUnsignedContracts() throws Exception {
        var method = ContractRepository.class.getMethod(
                "summarizeSignedContractRevenue", OffsetDateTime.class, OffsetDateTime.class);
        String jpql = method.getAnnotation(Query.class).value();

        assertThat(jpql).contains("c.signedAt is not null");
        assertThat(jpql).contains("c.signedAt >= :from");
        assertThat(jpql).contains("c.signedAt < :to");
        assertThat(jpql).contains("c.contractStatus <> com.mekong.sales.entity.ContractStatus.CANCELLED");
    }

    @Test
    void staffRevenueSourcesReturnsSignedContractsAndReferencedRecords() {
        UUID staffId = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("GENERAL_MANAGER")));
        OffsetDateTime from = OffsetDateTime.of(2026, 12, 1, 0, 0, 0, 0, ZoneOffset.ofHours(7));
        OffsetDateTime to = OffsetDateTime.of(2026, 12, 25, 0, 0, 0, 0, ZoneOffset.ofHours(7));
        OffsetDateTime fromUtc = from.withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime toUtc = to.withOffsetSameInstant(ZoneOffset.UTC);

        VinReservation res = new VinReservation(
                "JTNAG4CK5S3016206", UUID.randomUUID(), UUID.randomUUID(), staffId,
                VinHoldType.STOCK_HOLD, OffsetDateTime.now().plusDays(1));
        SalesContract contract = new SalesContract(
                "HD-2026-0001", res, UUID.randomUUID(),
                ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("800000000.00"));
        UUID refResId = UUID.randomUUID();

        when(contracts.findSignedContractsInRange(fromUtc, toUtc)).thenReturn(List.of(contract));
        when(contracts.findAllById(Set.of())).thenReturn(List.of());
        when(contracts.findByReservationIdIn(Set.of(refResId))).thenReturn(List.of());
        when(reservations.findAllById(Set.of(refResId))).thenReturn(List.of(res));

        var result = service.getStaffRevenueSources(
                new StaffRevenueSourceRequest(from, to, Set.of(), Set.of(refResId)));

        assertThat(result.from()).isEqualTo(fromUtc);
        assertThat(result.to()).isEqualTo(toUtc);
        assertThat(result.signedContractsInRange()).hasSize(1);
        assertThat(result.signedContractsInRange().get(0).salesStaffId()).isEqualTo(staffId);
        assertThat(result.signedContractsInRange().get(0).totalPrice()).isEqualByComparingTo("800000000.00");
        assertThat(result.referencedReservations()).hasSize(1);
        assertThat(result.referencedReservations().get(0).salesStaffId()).isEqualTo(staffId);
    }

    @Test
    void staffRevenueSourcesFiltersByCallerOwnershipForCarSalesStaffAndRejectsForeignStaffId() {
        UUID staffId = UUID.randomUUID();
        UUID otherStaffId = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));

        OffsetDateTime from = OffsetDateTime.of(2026, 12, 1, 0, 0, 0, 0, ZoneOffset.UTC);
        OffsetDateTime to = OffsetDateTime.of(2026, 12, 25, 0, 0, 0, 0, ZoneOffset.UTC);

        assertThatThrownBy(() -> service.getStaffRevenueSources(
                new StaffRevenueSourceRequest(from, to, otherStaffId, Set.of(), Set.of())))
                .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(contracts, reservations);

        VinReservation ownRes = new VinReservation(
                "JTNAG4CK5S3016206", UUID.randomUUID(), UUID.randomUUID(), staffId,
                VinHoldType.STOCK_HOLD, OffsetDateTime.now().plusDays(1));
        VinReservation otherRes = new VinReservation(
                "JTNAG4CK5S3016207", UUID.randomUUID(), UUID.randomUUID(), otherStaffId,
                VinHoldType.STOCK_HOLD, OffsetDateTime.now().plusDays(1));
        SalesContract ownContract = new SalesContract(
                "HD-2026-0001", ownRes, UUID.randomUUID(),
                ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("800000000.00"));
        SalesContract otherContract = new SalesContract(
                "HD-2026-0002", otherRes, UUID.randomUUID(),
                ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("900000000.00"));

        UUID refContractId = UUID.randomUUID();
        UUID refResId = UUID.randomUUID();
        when(contracts.findSignedContractsInRange(from, to)).thenReturn(List.of(ownContract, otherContract));
        when(contracts.findAllById(Set.of(refContractId))).thenReturn(List.of(ownContract, otherContract));
        when(contracts.findByReservationIdIn(Set.of(refResId))).thenReturn(List.of());
        when(reservations.findAllById(Set.of(refResId))).thenReturn(List.of(ownRes, otherRes));

        var result = service.getStaffRevenueSources(
                new StaffRevenueSourceRequest(from, to, null, Set.of(refContractId), Set.of(refResId)));

        assertThat(result.signedContractsInRange()).hasSize(1);
        assertThat(result.signedContractsInRange().get(0).salesStaffId()).isEqualTo(staffId);
        assertThat(result.referencedContracts()).hasSize(1);
        assertThat(result.referencedContracts().get(0).salesStaffId()).isEqualTo(staffId);
        assertThat(result.referencedReservations()).hasSize(1);
        assertThat(result.referencedReservations().get(0).salesStaffId()).isEqualTo(staffId);
    }
}
