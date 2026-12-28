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
        for (String rate : new String[]{"10", "-0.10", "0.08255"}) {
            assertThatThrownBy(() -> service(true, rate)).isInstanceOf(IllegalArgumentException.class);
        }
        assertThat(service(true, "0.0000").preview(request("100", TemporaryTaxRequest.PriceBasis.BEFORE_VAT,
                TemporaryTaxRequest.PaymentMethod.CASH, null)).vatAmount()).isEqualByComparingTo("0.00");
        assertThat(service(true, "0.08250").preview(request("1000", TemporaryTaxRequest.PriceBasis.BEFORE_VAT,
                TemporaryTaxRequest.PaymentMethod.CASH, null)).vatAmount()).isEqualByComparingTo("82.50");
    }

    @Test
    void calculateVehicleVatHandlesBeforeVatAndIncludesVatWithDocumentRate() {
        var beforeVat = service.calculateVehicleVat(
                new BigDecimal("1401818182.00"),
                TemporaryTaxService.ContractPriceBasis.BEFORE_VAT,
                new BigDecimal("0.10"));
        assertThat(beforeVat.priceBeforeVat()).isEqualByComparingTo("1401818182.00");
        assertThat(beforeVat.vatAmount()).isEqualByComparingTo("140181818.20");
        assertThat(beforeVat.priceIncludingVat()).isEqualByComparingTo("1542000000.20");
        assertThat(beforeVat.vatRate()).isEqualByComparingTo("0.10");

        var includesVat1 = service.calculateVehicleVat(
                new BigDecimal("553000000.00"),
                TemporaryTaxService.ContractPriceBasis.INCLUDES_VAT,
                new BigDecimal("0.10"));
        assertThat(includesVat1.priceBeforeVat()).isEqualByComparingTo("502727272.73");
        assertThat(includesVat1.vatAmount()).isEqualByComparingTo("50272727.27");
        assertThat(includesVat1.priceIncludingVat()).isEqualByComparingTo("553000000.00");
        assertThat(includesVat1.priceBeforeVat().add(includesVat1.vatAmount()))
                .isEqualByComparingTo(includesVat1.priceIncludingVat());

        var includesVat2 = service.calculateVehicleVat(
                new BigDecimal("873000000.00"),
                TemporaryTaxService.ContractPriceBasis.INCLUDES_VAT,
                new BigDecimal("0.10"));
        assertThat(includesVat2.priceBeforeVat()).isEqualByComparingTo("793636363.64");
        assertThat(includesVat2.vatAmount()).isEqualByComparingTo("79363636.36");
        assertThat(includesVat2.priceIncludingVat()).isEqualByComparingTo("873000000.00");
    }

    @Test
    void calculateVehicleVatSupportsZeroRateAndHalfUpRounding() {
        var zeroBefore = service.calculateVehicleVat(
                new BigDecimal("1000000000.00"),
                TemporaryTaxService.ContractPriceBasis.BEFORE_VAT,
                BigDecimal.ZERO);
        assertThat(zeroBefore.priceBeforeVat()).isEqualByComparingTo("1000000000.00");
        assertThat(zeroBefore.vatAmount()).isEqualByComparingTo("0.00");
        assertThat(zeroBefore.priceIncludingVat()).isEqualByComparingTo("1000000000.00");

        var zeroIncludes = service.calculateVehicleVat(
                new BigDecimal("1000000000.00"),
                TemporaryTaxService.ContractPriceBasis.INCLUDES_VAT,
                new BigDecimal("0.00"));
        assertThat(zeroIncludes.priceBeforeVat()).isEqualByComparingTo("1000000000.00");
        assertThat(zeroIncludes.vatAmount()).isEqualByComparingTo("0.00");
        assertThat(zeroIncludes.priceIncludingVat()).isEqualByComparingTo("1000000000.00");

        var halfUpBefore = service.calculateVehicleVat(
                new BigDecimal("100.05"),
                TemporaryTaxService.ContractPriceBasis.BEFORE_VAT,
                new BigDecimal("0.10"));
        assertThat(halfUpBefore.vatAmount()).isEqualByComparingTo("10.01");
        assertThat(halfUpBefore.priceIncludingVat()).isEqualByComparingTo("110.06");

        var halfUpIncludes = service.calculateVehicleVat(
                new BigDecimal("100.00"),
                TemporaryTaxService.ContractPriceBasis.INCLUDES_VAT,
                new BigDecimal("0.10"));
        assertThat(halfUpIncludes.priceBeforeVat()).isEqualByComparingTo("90.91");
        assertThat(halfUpIncludes.vatAmount()).isEqualByComparingTo("9.09");
        assertThat(halfUpIncludes.priceBeforeVat().add(halfUpIncludes.vatAmount()))
                .isEqualByComparingTo(halfUpIncludes.priceIncludingVat());

        var includes8Pct = service.calculateVehicleVat(
                new BigDecimal("100.00"),
                TemporaryTaxService.ContractPriceBasis.INCLUDES_VAT,
                new BigDecimal("0.08"));
        assertThat(includes8Pct.priceBeforeVat()).isEqualByComparingTo("92.59");
        assertThat(includes8Pct.vatAmount()).isEqualByComparingTo("7.41");
        assertThat(includes8Pct.priceIncludingVat()).isEqualByComparingTo("100.00");

        var rateOne = service.calculateVehicleVat(
                new BigDecimal("100.00"),
                TemporaryTaxService.ContractPriceBasis.BEFORE_VAT,
                BigDecimal.ONE);
        assertThat(rateOne.vatAmount()).isEqualByComparingTo("100.00");
        assertThat(rateOne.priceIncludingVat()).isEqualByComparingTo("200.00");
    }

    @Test
    void calculateVehicleVatRejectsInvalidInputs() {
        assertThatThrownBy(() -> service.calculateVehicleVat(
                new BigDecimal("100"), null, new BigDecimal("0.10")))
                .isInstanceOfSatisfying(FinanceException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("INVALID_TAX_PREVIEW"));

        for (BigDecimal invalidRate : new BigDecimal[]{null, new BigDecimal("-0.01"), new BigDecimal("1.01"),
                new BigDecimal("10"), new BigDecimal("0.08255")}) {
            assertThatThrownBy(() -> service.calculateVehicleVat(
                    new BigDecimal("100"), TemporaryTaxService.ContractPriceBasis.BEFORE_VAT, invalidRate))
                    .isInstanceOfSatisfying(FinanceException.class, ex -> {
                        assertThat(ex.getStatus().value()).isEqualTo(400);
                        assertThat(ex.getCode()).isEqualTo("INVALID_VAT_RATE");
                    });
        }

        assertThatThrownBy(() -> service.calculateVehicleVat(
                new BigDecimal("9999999999999.99"), TemporaryTaxService.ContractPriceBasis.BEFORE_VAT, new BigDecimal("0.10")))
                .isInstanceOfSatisfying(FinanceException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(422);
                    assertThat(ex.getCode()).isEqualTo("TAX_PREVIEW_AMOUNT_OUT_OF_RANGE");
                });

        for (BigDecimal invalidPrice : new BigDecimal[]{null, BigDecimal.ZERO, new BigDecimal("-1"),
                new BigDecimal("1.001"), new BigDecimal("9999999999999.99")}) {
            assertThatThrownBy(() -> service.calculateVehicleVat(
                    invalidPrice, TemporaryTaxService.ContractPriceBasis.BEFORE_VAT, new BigDecimal("0.10")))
                    .isInstanceOf(FinanceException.class);
        }
    }
}
