package com.mekong.sales.dto.response;

import com.mekong.sales.entity.BankLoanDossier;
import com.mekong.sales.entity.BankLoanDossierStatus;
import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.entity.RegistrationExpense;
import com.mekong.sales.entity.RegistrationExpenseStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.entity.SalesContractItem;
import com.mekong.sales.entity.VehicleHandover;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservation;
import com.mekong.sales.entity.VinReservationStatus;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

public record CustomerContractProgressDto(
        CustomerContractSummaryDto contract,
        List<ItemDto> items,
        ReservationDto reservation,
        List<RegistrationExpenseDto> registrationExpenses,
        List<BankLoanDossierDto> bankLoanDossiers,
        HandoverDto handover) {

    public static CustomerContractProgressDto of(
            SalesContract contract,
            List<ItemDto> items,
            ReservationDto reservation,
            List<RegistrationExpenseDto> registrationExpenses,
            List<BankLoanDossierDto> bankLoanDossiers,
            HandoverDto handover) {
        return new CustomerContractProgressDto(
                CustomerContractSummaryDto.from(contract),
                items,
                reservation,
                registrationExpenses,
                bankLoanDossiers,
                handover);
    }

    public record ItemDto(
            UUID id,
            ContractItemType itemType,
            String itemName,
            int quantity,
            BigDecimal unitPrice,
            BigDecimal discountAmount,
            BigDecimal lineTotal) {
        public static ItemDto from(SalesContractItem item) {
            return new ItemDto(
                    item.getId(),
                    item.getItemType(),
                    item.getItemName(),
                    item.getQuantity(),
                    money(item.getUnitPrice()),
                    money(item.getDiscountAmount()),
                    money(item.getLineTotal()));
        }
    }

    public record ReservationDto(
            UUID id,
            VinHoldType holdType,
            VinReservationStatus status,
            OffsetDateTime expiresAt,
            boolean depositConfirmed) {
        public static ReservationDto from(VinReservation reservation) {
            return new ReservationDto(
                    reservation.getId(),
                    reservation.getHoldType(),
                    reservation.getStatus(),
                    utc(reservation.getExpiresAt()),
                    reservation.getDepositId() != null);
        }
    }

    public record RegistrationExpenseDto(
            UUID id,
            String caseCode,
            RegistrationExpenseStatus status,
            BigDecimal taxFeeEstimated,
            BigDecimal plateFeeEstimated,
            BigDecimal inspectionFeeEstimated,
            BigDecimal serviceFee,
            BigDecimal estimatedTotal,
            BigDecimal totalCollected,
            BigDecimal totalActualSpent,
            BigDecimal refundOrSupplementAmount,
            String licensePlateIssued,
            OffsetDateTime updatedAt) {
        public static RegistrationExpenseDto from(RegistrationExpense row) {
            BigDecimal tax = money(row.getTaxFeeEstimated());
            BigDecimal plate = money(row.getPlateFeeEstimated());
            BigDecimal inspection = money(row.getInspectionFeeEstimated());
            BigDecimal service = money(row.getServiceFee());
            BigDecimal estimatedTotal = tax.add(plate).add(inspection).add(service).setScale(2, RoundingMode.HALF_UP);
            BigDecimal actualSpent = moneyOrNull(row.getTotalActualSpent());
            BigDecimal refundOrSupplement = actualSpent == null ? null : moneyOrNull(row.getRefundOrSupplementAmount());
            return new RegistrationExpenseDto(
                    row.getId(),
                    row.getCaseCode(),
                    row.getStatus(),
                    tax,
                    plate,
                    inspection,
                    service,
                    estimatedTotal,
                    money(row.getTotalCollected()),
                    actualSpent,
                    refundOrSupplement,
                    row.getLicensePlateIssued(),
                    utc(row.getUpdatedAt()));
        }
    }

    public record BankLoanDossierDto(
            UUID id,
            String bankName,
            BankLoanDossierStatus status,
            BigDecimal loanAmountRequested,
            BigDecimal loanAmountApproved,
            Integer loanTermMonths,
            OffsetDateTime disbursedAt,
            OffsetDateTime updatedAt) {
        public static BankLoanDossierDto from(BankLoanDossier row) {
            return new BankLoanDossierDto(
                    row.getId(),
                    row.getBankName(),
                    row.getStatus(),
                    money(row.getLoanAmountRequested()),
                    moneyOrNull(row.getLoanAmountApproved()),
                    row.getLoanTermMonths(),
                    utc(row.getDisbursedAt()),
                    utc(row.getUpdatedAt()));
        }
    }

    public record HandoverDto(
            UUID id,
            String vin,
            HandoverStatus status,
            OffsetDateTime handoverDate) {
        public static HandoverDto from(VehicleHandover row) {
            return new HandoverDto(
                    row.getId(),
                    row.getVin(),
                    row.getStatus(),
                    utc(row.details().handoverDate()));
        }
    }

    private static BigDecimal money(BigDecimal value) {
        return value == null ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : value.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal moneyOrNull(BigDecimal value) {
        return value == null ? null : value.setScale(2, RoundingMode.HALF_UP);
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }

    @Override
    public String toString() {
        return "CustomerContractProgressDto";
    }
}
