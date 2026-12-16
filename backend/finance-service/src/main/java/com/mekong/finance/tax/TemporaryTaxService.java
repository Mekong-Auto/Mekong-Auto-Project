package com.mekong.finance.tax;

import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.service.MoneyUtils;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Provisional vehicle simulation from the user document. Never persists or creates an invoice. */
@Service
@EnableConfigurationProperties(TemporaryTaxProperties.class)
public class TemporaryTaxService {
    private static final BigDecimal ZERO = new BigDecimal("0.00");
    private static final BigDecimal MAX = new BigDecimal("9999999999999.99");
    private final TemporaryTaxProperties properties;

    public TemporaryTaxService(TemporaryTaxProperties properties) {
        this.properties = properties;
    }

    @PreAuthorize("hasAnyRole('CAR_SALES_STAFF','SALES_MANAGER','FINANCE_CASHIER','GENERAL_MANAGER')")
    public TemporaryTaxResponse preview(TemporaryTaxRequest request) {
        if (!properties.enabled()) {
            throw new FinanceException(HttpStatus.SERVICE_UNAVAILABLE, "TEMPORARY_TAX_DISABLED",
                    "Chế độ tính thử thuế tạm thời đang tắt.");
        }
        if (request == null || request.priceBasis() == null || request.paymentMethod() == null
                || request.roadMaintenanceMonths() < 0 || request.roadMaintenanceMonths() > 36) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_TAX_PREVIEW", "Dữ liệu tính thử không hợp lệ.");
        }
        BigDecimal price = amount(request.vehiclePrice(), false, "vehiclePrice");
        BigDecimal interest = amount(request.loanInterestAmount(), true, "loanInterestAmount");
        if (request.paymentMethod() != TemporaryTaxRequest.PaymentMethod.FINANCING && interest.signum() > 0) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INTEREST_REQUIRES_FINANCING",
                    "Chỉ cung cấp lãi vay trong kịch bản FINANCING.");
        }
        BigDecimal rate = properties.vehicleVatRate().setScale(2, RoundingMode.UNNECESSARY);
        BigDecimal net;
        BigDecimal tax;
        BigDecimal gross;
        if (request.priceBasis() == TemporaryTaxRequest.PriceBasis.BEFORE_VAT) {
            net = price;
            tax = net.multiply(rate).setScale(2, RoundingMode.HALF_UP);
            gross = checked(net.add(tax));
        } else {
            gross = price;
            net = gross.divide(BigDecimal.ONE.add(rate), 2, RoundingMode.HALF_UP);
            tax = gross.subtract(net);
        }

        // Only explicit opt-ins use reference fees. 2% is a second-registration test case, not a new-car default.
        BigDecimal registration = request.secondRegistrationAssessment() == null ? ZERO
                : amount(request.secondRegistrationAssessment(), false, "secondRegistrationAssessment")
                .multiply(new BigDecimal("0.02")).setScale(2, RoundingMode.HALF_UP);
        BigDecimal notary = request.notaryContractAssessment() == null ? ZERO
                : checked(amount(request.notaryContractAssessment(), false, "notaryContractAssessment")
                .multiply(new BigDecimal("0.001")).setScale(2, RoundingMode.HALF_UP).add(new BigDecimal("300000.00")));
        BigDecimal plate = switch (request.plateReference() == null
                ? TemporaryTaxRequest.PlateReference.NONE : request.plateReference()) {
            case NONE -> ZERO;
            case REFERENCE_35000 -> new BigDecimal("35000.00");
            case REFERENCE_105000 -> new BigDecimal("105000.00");
            case REFERENCE_14000000 -> new BigDecimal("14000000.00");
        };
        BigDecimal inspection = request.includeInspection() ? new BigDecimal("340000.00") : ZERO;
        BigDecimal road = new BigDecimal("130000.00").multiply(BigDecimal.valueOf(request.roadMaintenanceMonths()));
        BigDecimal insurance = request.includeCompulsoryInsurance() ? new BigDecimal("437000.00") : ZERO;
        BigDecimal fees = checked(registration.add(notary).add(plate).add(inspection).add(road).add(insurance));
        return new TemporaryTaxResponse(true, properties.policyVersion(), "DU_LIEU_THUE_PHI_VAY_MUA_O_TO.md", "VND",
                request.paymentMethod(), rate, net, tax, gross, interest, "NOT_SUBJECT_TO_VAT_TEST_ASSUMPTION",
                registration, notary, plate, inspection, road, insurance, fees, checked(gross.add(fees)),
                "Số liệu giả định để test, chưa xác minh pháp lý. Phí chọn theo tham chiếu; lãi vay tách riêng khỏi giá xe/VAT. Không phải hóa đơn hoặc xác nhận tiền.");
    }

    private BigDecimal amount(BigDecimal value, boolean nullable, String field) {
        if (nullable && value == null) return ZERO;
        BigDecimal result = MoneyUtils.requireNonNegativeScale2(value, field);
        if (!nullable && result.signum() <= 0) {
            throw new FinanceException(HttpStatus.BAD_REQUEST, "INVALID_AMOUNT", field + " phải lớn hơn 0.");
        }
        return checked(result);
    }

    private BigDecimal checked(BigDecimal value) {
        if (value.compareTo(MAX) > 0) {
            throw new FinanceException(HttpStatus.UNPROCESSABLE_ENTITY, "TAX_PREVIEW_AMOUNT_OUT_OF_RANGE",
                    "Số tiền tính thử vượt giới hạn.");
        }
        return value.setScale(2, RoundingMode.HALF_UP);
    }
}
