package com.mekong.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.dto.request.ConfirmVehicleFinancialsRequest;
import com.mekong.sales.dto.request.ConfirmVehicleFinancialsRequest.PriceBasis;
import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.entity.SalesContractItem;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.repository.ContractItemRepository;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.service.VehicleFinancialsService;
import com.mekong.sales.service.VehicleFinancialsService.VehicleFinancials;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

class VehicleFinancialsServiceTest {
    private static final UUID CONTRACT = UUID.randomUUID();
    private static final UUID ACTOR = UUID.randomUUID();
    private static final String VIN = "MR0BA8CD4N0239739";
    private static final OffsetDateTime SIGNED_AT = OffsetDateTime.parse("2026-12-23T01:00:00Z");
    private static final BigDecimal NET = new BigDecimal("800000000.00");
    private static final BigDecimal VAT = new BigDecimal("80000000.00");
    private static final BigDecimal COST = new BigDecimal("740000000.00");
    private static final ConfirmVehicleFinancialsRequest DOCUMENT =
            new ConfirmVehicleFinancialsRequest(NET, VAT, "SALE-1", PriceBasis.INCLUDES_VAT);

    private final ContractRepository contracts = mock(ContractRepository.class);
    private final ContractItemRepository items = mock(ContractItemRepository.class);
    private final VehicleClient vehicles = mock(VehicleClient.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final SalesContract contract = mock(SalesContract.class);
    private VehicleFinancialsService service;

    @BeforeEach
    void setup() {
        var transactions = mock(PlatformTransactionManager.class);
        when(transactions.getTransaction(any())).thenAnswer(call -> new SimpleTransactionStatus());
        @SuppressWarnings("unchecked")
        ObjectProvider<VehicleClient> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(vehicles);
        service = new VehicleFinancialsService(contracts, items, provider, jdbc, transactions);
        when(contracts.findById(CONTRACT)).thenReturn(Optional.of(contract));
        when(contract.getSignedAt()).thenReturn(SIGNED_AT);
        when(contract.getVin()).thenReturn(VIN);
        when(contract.getContractStatus()).thenReturn(ContractStatus.FULLY_PAID);
    }

    @Test
    void confirmedDocumentSnapshotsVehicleCostAndCanReplayWithoutVehicle() {
        var saved = new VehicleFinancials(CONTRACT, VIN, NET, VAT, COST, "BUY-1", "SALE-1",
                PriceBasis.INCLUDES_VAT, ACTOR, SIGNED_AT);
        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<VehicleFinancials>>any(), eq(CONTRACT)))
                .thenReturn(List.of(), List.of(), List.of(saved), List.of(saved));
        when(vehicles.findAcquisitionCost(VIN)).thenReturn(Optional.of(new VehicleClient.AcquisitionCost(VIN, COST, "BUY-1")));
        when(contracts.lockById(CONTRACT)).thenReturn(Optional.of(contract));
        var line = mock(SalesContractItem.class);
        when(line.getItemType()).thenReturn(ContractItemType.VEHICLE);
        when(line.getLineTotal()).thenReturn(NET.add(VAT));
        when(items.findByContractIdOrderByIdAsc(CONTRACT)).thenReturn(List.of(line));

        assertThat(service.confirm(CONTRACT, DOCUMENT, ACTOR)).isEqualTo(saved);
        assertThat(service.confirm(CONTRACT, DOCUMENT, ACTOR)).isEqualTo(saved);
        verify(vehicles).findAcquisitionCost(VIN);
        verify(jdbc).update(anyString(), eq(CONTRACT), eq(VIN), eq(NET), eq(VAT), eq(COST), eq("BUY-1"),
                eq("SALE-1"), eq("INCLUDES_VAT"), eq(ACTOR));
    }

    @Test
    void missingActualCostDoesNotRecordFinancials() {
        when(vehicles.findAcquisitionCost(VIN)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.confirm(CONTRACT, DOCUMENT, ACTOR))
                .isInstanceOfSatisfying(ContractException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("VEHICLE_ACQUISITION_COST_REQUIRED"));
        verifyNoInteractions(items);
    }

    @Test
    void unsignedContractDoesNotLookUpCostOrPersistFinancials() {
        when(contract.getSignedAt()).thenReturn(null);
        assertThatThrownBy(() -> service.confirm(CONTRACT, DOCUMENT, ACTOR))
                .isInstanceOfSatisfying(ContractException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("CONTRACT_NOT_ELIGIBLE_FOR_VEHICLE_FINANCIALS"));
        verifyNoInteractions(vehicles, items, jdbc);
    }

    @Test
    void autoVatIncludesVatCalculatesAndReplaysWithoutVehicle() {
        var lineTotal = new BigDecimal("553000000.00");
        var expectedNet = new BigDecimal("502727272.73");
        var expectedVat = new BigDecimal("50272727.27");
        var request = new ConfirmVehicleFinancialsRequest(
                null, null, new BigDecimal("0.10"), "HDB-2026-0001", PriceBasis.INCLUDES_VAT);
        var saved = new VehicleFinancials(CONTRACT, VIN, expectedNet, expectedVat, COST, "PN-2026-0001",
                "HDB-2026-0001", PriceBasis.INCLUDES_VAT, ACTOR, SIGNED_AT);

        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<VehicleFinancials>>any(), eq(CONTRACT)))
                .thenReturn(List.of(), List.of(), List.of(saved), List.of(saved));
        when(vehicles.findAcquisitionCost(VIN))
                .thenReturn(Optional.of(new VehicleClient.AcquisitionCost(VIN, COST, "PN-2026-0001")));
        when(contracts.lockById(CONTRACT)).thenReturn(Optional.of(contract));
        var line = mock(SalesContractItem.class);
        when(line.getItemType()).thenReturn(ContractItemType.VEHICLE);
        when(line.getLineTotal()).thenReturn(lineTotal);
        when(items.findByContractIdOrderByIdAsc(CONTRACT)).thenReturn(List.of(line));

        assertThat(service.confirm(CONTRACT, request, ACTOR)).isEqualTo(saved);
        assertThat(service.confirm(CONTRACT, request, ACTOR)).isEqualTo(saved);
        verify(vehicles).findAcquisitionCost(VIN);
        verify(jdbc).update(anyString(), eq(CONTRACT), eq(VIN), eq(expectedNet), eq(expectedVat), eq(COST),
                eq("PN-2026-0001"), eq("HDB-2026-0001"), eq("INCLUDES_VAT"), eq(ACTOR));
    }

    @Test
    void autoVatBeforeVatCalculatesAndReplays() {
        var lineTotal = new BigDecimal("1401818182.00");
        var expectedNet = new BigDecimal("1401818182.00");
        var expectedVat = new BigDecimal("140181818.20");
        var request = new ConfirmVehicleFinancialsRequest(
                null, null, new BigDecimal("0.10"), "HDB-2026-0003", PriceBasis.BEFORE_VAT);
        var saved = new VehicleFinancials(CONTRACT, VIN, expectedNet, expectedVat, COST, "PN-2026-0003",
                "HDB-2026-0003", PriceBasis.BEFORE_VAT, ACTOR, SIGNED_AT);

        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<VehicleFinancials>>any(), eq(CONTRACT)))
                .thenReturn(List.of(), List.of(), List.of(saved), List.of(saved));
        when(vehicles.findAcquisitionCost(VIN))
                .thenReturn(Optional.of(new VehicleClient.AcquisitionCost(VIN, COST, "PN-2026-0003")));
        when(contracts.lockById(CONTRACT)).thenReturn(Optional.of(contract));
        var line = mock(SalesContractItem.class);
        when(line.getItemType()).thenReturn(ContractItemType.VEHICLE);
        when(line.getLineTotal()).thenReturn(lineTotal);
        when(items.findByContractIdOrderByIdAsc(CONTRACT)).thenReturn(List.of(line));

        assertThat(service.confirm(CONTRACT, request, ACTOR)).isEqualTo(saved);
        assertThat(service.confirm(CONTRACT, request, ACTOR)).isEqualTo(saved);
        verify(jdbc).update(anyString(), eq(CONTRACT), eq(VIN), eq(expectedNet), eq(expectedVat), eq(COST),
                eq("PN-2026-0003"), eq("HDB-2026-0003"), eq("BEFORE_VAT"), eq(ACTOR));
    }

    @Test
    void autoVatReplayWithDifferentRateThrowsConflict() {
        var lineTotal = new BigDecimal("553000000.00");
        var saved = new VehicleFinancials(CONTRACT, VIN, new BigDecimal("502727272.73"),
                new BigDecimal("50272727.27"), COST, "PN-2026-0001", "HDB-2026-0001",
                PriceBasis.INCLUDES_VAT, ACTOR, SIGNED_AT);
        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<VehicleFinancials>>any(), eq(CONTRACT)))
                .thenReturn(List.of(saved));
        var line = mock(SalesContractItem.class);
        when(line.getItemType()).thenReturn(ContractItemType.VEHICLE);
        when(line.getLineTotal()).thenReturn(lineTotal);
        when(items.findByContractIdOrderByIdAsc(CONTRACT)).thenReturn(List.of(line));

        var differentRate = new ConfirmVehicleFinancialsRequest(
                null, null, new BigDecimal("0.08"), "HDB-2026-0001", PriceBasis.INCLUDES_VAT);
        assertThatThrownBy(() -> service.confirm(CONTRACT, differentRate, ACTOR))
                .isInstanceOfSatisfying(ContractException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("VEHICLE_FINANCIALS_ALREADY_CONFIRMED"));
        verifyNoInteractions(vehicles);
    }

    @Test
    void mixedDocumentAndAutoVatInputsRejected() {
        var mixed = new ConfirmVehicleFinancialsRequest(
                NET, VAT, new BigDecimal("0.10"), "SALE-1", PriceBasis.INCLUDES_VAT);
        assertThatThrownBy(() -> service.confirm(CONTRACT, mixed, ACTOR))
                .isInstanceOfSatisfying(ContractException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("VALIDATION_ERROR"));
        verifyNoInteractions(vehicles, items, jdbc);
    }

    @Test
    void autoVatNormalizesTrailingZeroVatRateLike008250() {
        var lineTotal = new BigDecimal("1082500000.00");
        var expectedNet = new BigDecimal("1000000000.00");
        var expectedVat = new BigDecimal("82500000.00");
        var request = new ConfirmVehicleFinancialsRequest(
                null, null, new BigDecimal("0.08250"), "HDB-2026-0004", PriceBasis.INCLUDES_VAT);
        var saved = new VehicleFinancials(CONTRACT, VIN, expectedNet, expectedVat, COST, "PN-2026-0004",
                "HDB-2026-0004", PriceBasis.INCLUDES_VAT, ACTOR, SIGNED_AT);

        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<VehicleFinancials>>any(), eq(CONTRACT)))
                .thenReturn(List.of(), List.of(), List.of(saved));
        when(vehicles.findAcquisitionCost(VIN))
                .thenReturn(Optional.of(new VehicleClient.AcquisitionCost(VIN, COST, "PN-2026-0004")));
        when(contracts.lockById(CONTRACT)).thenReturn(Optional.of(contract));
        var line = mock(SalesContractItem.class);
        when(line.getItemType()).thenReturn(ContractItemType.VEHICLE);
        when(line.getLineTotal()).thenReturn(lineTotal);
        when(items.findByContractIdOrderByIdAsc(CONTRACT)).thenReturn(List.of(line));

        assertThat(service.confirm(CONTRACT, request, ACTOR)).isEqualTo(saved);
        verify(jdbc).update(anyString(), eq(CONTRACT), eq(VIN), eq(expectedNet), eq(expectedVat), eq(COST),
                eq("PN-2026-0004"), eq("HDB-2026-0004"), eq("INCLUDES_VAT"), eq(ACTOR));
    }

    @Test
    void documentModeRejectsSumExceedingMaxAmountWith422() {
        var request = new ConfirmVehicleFinancialsRequest(
                new BigDecimal("9500000000000.00"), new BigDecimal("950000000000.00"),
                "HDB-OVER", PriceBasis.BEFORE_VAT);
        assertThatThrownBy(() -> service.confirm(CONTRACT, request, ACTOR))
                .isInstanceOfSatisfying(ContractException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(422);
                    assertThat(ex.getCode()).isEqualTo("VEHICLE_AMOUNT_OUT_OF_RANGE");
                });
        verifyNoInteractions(vehicles, items, jdbc);
    }

    @Test
    void autoModeRejectsCalculatedGrossExceedingMaxAmountWith422() {
        var lineTotal = new BigDecimal("9500000000000.00");
        var request = new ConfirmVehicleFinancialsRequest(
                null, null, new BigDecimal("0.10"), "HDB-OVER-AUTO", PriceBasis.BEFORE_VAT);
        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<VehicleFinancials>>any(), eq(CONTRACT)))
                .thenReturn(List.of(), List.of());
        when(vehicles.findAcquisitionCost(VIN))
                .thenReturn(Optional.of(new VehicleClient.AcquisitionCost(VIN, COST, "PN-OVER")));
        when(contracts.lockById(CONTRACT)).thenReturn(Optional.of(contract));
        var line = mock(SalesContractItem.class);
        when(line.getItemType()).thenReturn(ContractItemType.VEHICLE);
        when(line.getLineTotal()).thenReturn(lineTotal);
        when(items.findByContractIdOrderByIdAsc(CONTRACT)).thenReturn(List.of(line));

        assertThatThrownBy(() -> service.confirm(CONTRACT, request, ACTOR))
                .isInstanceOfSatisfying(ContractException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(422);
                    assertThat(ex.getCode()).isEqualTo("VEHICLE_AMOUNT_OUT_OF_RANGE");
                });
    }
}
