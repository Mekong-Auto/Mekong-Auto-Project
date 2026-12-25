package com.mekong.sales.service;

import com.mekong.common.tax.VatCalculator;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.dto.request.ConfirmVehicleFinancialsRequest;
import com.mekong.sales.dto.request.ConfirmVehicleFinancialsRequest.PriceBasis;
import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.repository.ContractItemRepository;
import com.mekong.sales.repository.ContractRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class VehicleFinancialsService {
    private final ContractRepository contracts;
    private final ContractItemRepository items;
    private final ObjectProvider<VehicleClient> vehicles;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate writes;

    public VehicleFinancialsService(ContractRepository contracts, ContractItemRepository items,
            ObjectProvider<VehicleClient> vehicles, JdbcTemplate jdbc, PlatformTransactionManager transactionManager) {
        this.contracts = contracts;
        this.items = items;
        this.vehicles = vehicles;
        this.jdbc = jdbc;
        this.writes = new TransactionTemplate(transactionManager);
    }

    @Transactional(propagation = Propagation.NEVER)
    public VehicleFinancials confirm(UUID contractId, ConfirmVehicleFinancialsRequest request, UUID actorId) {
        validateRequest(request);
        SalesContract contract = eligibleContract(contracts.findById(contractId));
        Optional<VehicleFinancials> existing = find(contractId);
        if (existing.isPresent()) {
            return replay(existing.get(), resolveForReplay(contractId, request), request);
        }

        String vin = contract.getVin();
        VehicleClient vehicleClient = vehicles.getIfAvailable();
        if (vehicleClient == null) {
            throw new ContractException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        }
        var purchase = vehicleClient.findAcquisitionCost(vin).orElseThrow(() ->
                new ContractException(422, "VEHICLE_ACQUISITION_COST_REQUIRED"));

        return writes.execute(status -> {
            SalesContract locked = eligibleContract(contracts.lockById(contractId));
            if (!vin.equals(locked.getVin())) {
                throw new ContractException(409, "CONTRACT_VIN_CHANGED");
            }
            Optional<VehicleFinancials> saved = find(contractId);
            if (saved.isPresent()) {
                return replay(saved.get(), resolveForReplay(contractId, request), request);
            }

            BigDecimal lineTotal = singleVehicleLineTotal(contractId);
            ResolvedAmounts resolved = resolveAndValidate(lineTotal, request);
            jdbc.update("""
                    insert into public.sales_vehicle_financials (
                        contract_id, vin, sale_before_vat, vat_amount, acquisition_cost_before_vat, purchase_reference,
                        sales_document_reference, contract_price_basis, recorded_by)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, contractId, vin, resolved.saleBeforeVat(), resolved.vatAmount(), purchase.costBeforeVat(),
                    purchase.purchaseReference(), request.salesDocumentReference().strip(),
                    request.contractPriceBasis().name(), actorId);
            return find(contractId).orElseThrow();
        });
    }

    private static void validateRequest(ConfirmVehicleFinancialsRequest request) {
        if (!request.isInputModeValid() || !request.isDocumentScaleValid() || !request.isVatRateValid()) {
            throw new ContractException(400, "VALIDATION_ERROR");
        }
        if (!request.isAutoVatMode()) {
            if (request.saleBeforeVat().signum() < 0 || request.vatAmount().signum() < 0) {
                throw new ContractException(400, "VALIDATION_ERROR");
            }
            checkDocumentCeiling(request.saleBeforeVat(), request.vatAmount());
        }
    }

    private static void checkDocumentCeiling(BigDecimal net, BigDecimal vat) {
        if (net.compareTo(VatCalculator.MAX_AMOUNT) > 0
                || vat.compareTo(VatCalculator.MAX_AMOUNT) > 0
                || net.add(vat).compareTo(VatCalculator.MAX_AMOUNT) > 0) {
            throw new ContractException(422, "VEHICLE_AMOUNT_OUT_OF_RANGE");
        }
    }

    private BigDecimal singleVehicleLineTotal(UUID contractId) {
        var vehicleLines = items.findByContractIdOrderByIdAsc(contractId).stream()
                .filter(item -> item.getItemType() == ContractItemType.VEHICLE).toList();
        if (vehicleLines.size() != 1) {
            throw new ContractException(422, "CONTRACT_VEHICLE_LINE_REQUIRED");
        }
        return vehicleLines.getFirst().getLineTotal();
    }

    private ResolvedAmounts resolveForReplay(UUID contractId, ConfirmVehicleFinancialsRequest request) {
        if (!request.isAutoVatMode()) {
            return new ResolvedAmounts(request.saleBeforeVat(), request.vatAmount());
        }
        return calculateWithVatCalculator(
                singleVehicleLineTotal(contractId), request.contractPriceBasis(), request.vatRate());
    }

    private static ResolvedAmounts resolveAndValidate(BigDecimal lineTotal, ConfirmVehicleFinancialsRequest request) {
        if (!request.isAutoVatMode()) {
            BigDecimal net = request.saleBeforeVat();
            BigDecimal vat = request.vatAmount();
            checkDocumentCeiling(net, vat);
            BigDecimal documentPrice = request.contractPriceBasis() == PriceBasis.BEFORE_VAT ? net : net.add(vat);
            if (documentPrice.compareTo(lineTotal) != 0) {
                throw new ContractException(422, "VEHICLE_SALES_DOCUMENT_AMOUNT_MISMATCH");
            }
            return new ResolvedAmounts(net, vat);
        }
        return calculateWithVatCalculator(lineTotal, request.contractPriceBasis(), request.vatRate());
    }

    private static ResolvedAmounts calculateWithVatCalculator(
            BigDecimal lineTotal, PriceBasis basis, BigDecimal vatRate) {
        try {
            VatCalculator.PriceBasis taxBasis = basis == PriceBasis.BEFORE_VAT
                    ? VatCalculator.PriceBasis.BEFORE_VAT
                    : VatCalculator.PriceBasis.INCLUDES_VAT;
            VatCalculator.Result result = VatCalculator.calculate(lineTotal, taxBasis, vatRate);
            return new ResolvedAmounts(result.netAmount(), result.vatAmount());
        } catch (VatCalculator.VatCalculationException ex) {
            if (ex.isOutOfRange()) {
                throw new ContractException(422, "VEHICLE_AMOUNT_OUT_OF_RANGE");
            }
            throw new ContractException(400, "VALIDATION_ERROR");
        }
    }

    private static SalesContract eligibleContract(Optional<SalesContract> source) {
        SalesContract contract = source.orElseThrow(() -> new ContractException(404, "CONTRACT_NOT_FOUND"));
        if (contract.getSignedAt() == null || contract.getContractStatus() == ContractStatus.CANCELLED) {
            throw new ContractException(409, "CONTRACT_NOT_ELIGIBLE_FOR_VEHICLE_FINANCIALS");
        }
        return contract;
    }

    private Optional<VehicleFinancials> find(UUID contractId) {
        return jdbc.query("""
                select vin, sale_before_vat, vat_amount, acquisition_cost_before_vat, purchase_reference,
                       sales_document_reference, contract_price_basis, recorded_by, recorded_at
                from public.sales_vehicle_financials where contract_id = ?
                """, (rs, row) -> new VehicleFinancials(contractId, rs.getString("vin"),
                rs.getBigDecimal("sale_before_vat"), rs.getBigDecimal("vat_amount"),
                rs.getBigDecimal("acquisition_cost_before_vat"), rs.getString("purchase_reference"),
                rs.getString("sales_document_reference"), PriceBasis.valueOf(rs.getString("contract_price_basis")),
                rs.getObject("recorded_by", UUID.class), rs.getObject("recorded_at", OffsetDateTime.class)),
                contractId).stream().findFirst();
    }

    private static VehicleFinancials replay(VehicleFinancials saved, ResolvedAmounts resolved,
            ConfirmVehicleFinancialsRequest request) {
        if (saved.saleBeforeVat().compareTo(resolved.saleBeforeVat()) != 0
                || saved.vatAmount().compareTo(resolved.vatAmount()) != 0
                || saved.contractPriceBasis() != request.contractPriceBasis()
                || !saved.salesDocumentReference().equals(request.salesDocumentReference().strip())) {
            throw new ContractException(409, "VEHICLE_FINANCIALS_ALREADY_CONFIRMED");
        }
        return saved;
    }

    private record ResolvedAmounts(BigDecimal saleBeforeVat, BigDecimal vatAmount) { }

    public record VehicleFinancials(UUID contractId, String vin, BigDecimal saleBeforeVat, BigDecimal vatAmount,
            BigDecimal acquisitionCostBeforeVat, String purchaseReference, String salesDocumentReference,
            PriceBasis contractPriceBasis, UUID recordedBy, OffsetDateTime recordedAt) { }
}
