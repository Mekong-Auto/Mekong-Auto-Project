package com.mekong.finance.tax;

import com.mekong.finance.exception.FinanceException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TemporaryTaxServiceTest {
    private final TemporaryTaxService service = service(true, "0.10");

    private static TemporaryTaxService service(boolean enabled, String rate) {
        return new TemporaryTaxService(new TemporaryTaxProperties(enabled, "TEMP-VEHICLE-20261216", new BigDecimal(rate)));
    }

    private TemporaryTaxRequest request(String price, TemporaryTaxRequest.PriceBasis basis,
            TemporaryTaxRequest.PaymentMethod method, String interest) {
        return new TemporaryTaxRequest(new BigDecimal(price), basis, method,
                interest == null ? null : new BigDecimal(interest), null, null, null, false, 0, false);
    }

    @Test
    void disabledPolicyReturns503BeforeCalculating() {
        assertThatThrownBy(() -> service(false, "0.10").preview(request("100", TemporaryTaxRequest.PriceBasis.BEFORE_VAT,
                TemporaryTaxRequest.PaymentMethod.CASH, null)))
                .isInstanceOfSatisfying(FinanceException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(503);
                    assertThat(ex.getCode()).isEqualTo("TEMPORARY_TAX_DISABLED");
                });
    }

    @ParameterizedTest
    @EnumSource(TemporaryTaxRequest.PaymentMethod.class)
    void paymentMethodNeverChangesVehicleVat(TemporaryTaxRequest.PaymentMethod method) {
        var result = service.preview(request("1000000000", TemporaryTaxRequest.PriceBasis.BEFORE_VAT, method, null));
        assertThat(result.priceBeforeVat()).isEqualByComparingTo("1000000000.00");
        assertThat(result.vatAmount()).isEqualByComparingTo("100000000.00");
        assertThat(result.priceIncludingVat()).isEqualByComparingTo("1100000000.00");
        assertThat(result.totalReferenceFees()).isEqualByComparingTo("0.00");
        assertThat(result.temporary()).isTrue();
    }

    @Test
    void inclusivePriceIsPreservedWithoutAddingVatAgain() {
        var result = service.preview(request("1100000000", TemporaryTaxRequest.PriceBasis.INCLUDING_VAT,
                TemporaryTaxRequest.PaymentMethod.FINANCING, "80000000"));
        assertThat(result.priceBeforeVat()).isEqualByComparingTo("1000000000.00");
        assertThat(result.vatAmount()).isEqualByComparingTo("100000000.00");
        assertThat(result.vehicleAndFeesTotal()).isEqualByComparingTo("1100000000.00");
        assertThat(result.loanInterestAmount()).isEqualByComparingTo("80000000.00");
        assertThat(result.loanInterestVatTreatment()).isEqualTo("NOT_SUBJECT_TO_VAT_TEST_ASSUMPTION");
    }

    @Test
    void roundsInclusivePriceWhileNetPlusVatStillEqualsInput() {
        var result = service.preview(request("100", TemporaryTaxRequest.PriceBasis.INCLUDING_VAT,
                TemporaryTaxRequest.PaymentMethod.CASH, null));
        assertThat(result.priceBeforeVat()).isEqualByComparingTo("90.91");
        assertThat(result.vatAmount()).isEqualByComparingTo("9.09");
        assertThat(result.priceBeforeVat().add(result.vatAmount())).isEqualByComparingTo(result.priceIncludingVat());
    }

    @Test
    void configurableVatIsNotInferredFromDomesticOrImportedStatus() {
        var result = service(true, "0.08").preview(request("100", TemporaryTaxRequest.PriceBasis.BEFORE_VAT,
                TemporaryTaxRequest.PaymentMethod.CASH, null));
        assertThat(result.vatAmount()).isEqualByComparingTo("8.00");
        assertThat(result.priceIncludingVat()).isEqualByComparingTo("108.00");
    }

    @Test
    void computesOnlyOptedInReferenceFeesFromSeparateAssessments() {
        var input = new TemporaryTaxRequest(new BigDecimal("1000000000"), TemporaryTaxRequest.PriceBasis.BEFORE_VAT,
                TemporaryTaxRequest.PaymentMethod.FINANCING, new BigDecimal("50000000"),
                new BigDecimal("500000000"), new BigDecimal("600000000"),
                TemporaryTaxRequest.PlateReference.REFERENCE_105000, true, 12, true);
        var result = service.preview(input);
        assertThat(result.secondRegistrationFee()).isEqualByComparingTo("10000000.00");
        assertThat(result.notaryFee()).isEqualByComparingTo("900000.00");
        assertThat(result.totalReferenceFees()).isEqualByComparingTo("13342000.00");
        assertThat(result.vehicleAndFeesTotal()).isEqualByComparingTo("1113342000.00");
    }

    @Test
    void rejectsInterestForNonFinancingAndInvalidPrecisionOrOverflow() {
        assertThatThrownBy(() -> service.preview(request("100", TemporaryTaxRequest.PriceBasis.BEFORE_VAT,
                TemporaryTaxRequest.PaymentMethod.CASH, "1")))
                .isInstanceOfSatisfying(FinanceException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("INTEREST_REQUIRES_FINANCING"));
        for (String price : new String[]{"-1", "0", "1.001", "9999999999999.99"}) {
            assertThatThrownBy(() -> service.preview(request(price, TemporaryTaxRequest.PriceBasis.BEFORE_VAT,
                    TemporaryTaxRequest.PaymentMethod.CASH, null))).isInstanceOf(FinanceException.class);
        }
    }

    @Test
    void rejectsInvalidServerRateRatherThanAcceptingPercentInsteadOfFraction() {
        for (String rate : new String[]{"10", "-0.10", "0.123"}) {
            assertThatThrownBy(() -> service(true, rate)).isInstanceOf(IllegalArgumentException.class);
        }
    }
}
