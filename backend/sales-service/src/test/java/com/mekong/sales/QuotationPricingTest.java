package com.mekong.sales;

import com.fasterxml.jackson.databind.json.JsonMapper;
import com.mekong.sales.config.QuotationProperties;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.service.QuotationPricingPolicy;
import jakarta.validation.Validation;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class QuotationPricingTest {
    private final com.fasterxml.jackson.databind.ObjectMapper json = JsonMapper.builder().findAndAddModules().build();
    private static BigDecimal decimal(String value) { return new BigDecimal(value); }
    private QuotationPricingPolicy policy(String percent) { return new QuotationPricingPolicy(new QuotationProperties(decimal(percent))); }
    @Test void jsonNumbersAreParsedDirectlyAsExactBigDecimalAndScientificInputIsNormalized() throws Exception {
        for (String value : new String[]{"0.1", "0.2", "1234567890123.45", "1.000", "100", "100.5", "1E2"}) {
            var request = json.readValue("{\"basePrice\":"+value+"}", CreateQuotationRequest.class);
            assertThat(request.getBasePrice()).isEqualByComparingTo(decimal(value));
            var result = policy("0").calculate(request.getBasePrice(), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);
            assertThat(result.totalAmount()).isEqualTo(decimal(value).setScale(2));
        }
        var request=json.readValue("{\"basePrice\":0.1,\"registrationFeeEstimated\":0.2}", CreateQuotationRequest.class);
        assertThat(policy("0").calculate(request.getBasePrice(), request.getDiscountAmount(), request.getRegistrationFeeEstimated(), request.getInsuranceEstimated()).totalAmount())
                .isEqualTo(decimal("0.30"));
    }
    @Test void validationRejectsRealExcessScaleButAcceptsTrailingZeros() throws Exception {
        try(var factory=Validation.buildDefaultValidatorFactory()) {
            for(String value:new String[]{"1.000","100","100.5","1E2"}) {
                var request=json.readValue("{\"variantId\":1,\"basePrice\":"+value+",\"leadId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\"}",CreateQuotationRequest.class);
                assertThat(factory.getValidator().validate(request)).isEmpty();
            }
            var invalid=json.readValue("{\"basePrice\":1.001}",PatchQuotationRequest.class);
            assertThat(factory.getValidator().validate(invalid)).isNotEmpty();
            for(String percent:new String[]{"-0.01","100.01"})assertThat(factory.getValidator().validate(new QuotationProperties(decimal(percent)))).isNotEmpty();
        }
    }
    @Test void exactFormulaAndInputBoundaryAndOverflowStatuses() {
        assertThat(policy("0").calculate(decimal("1234567.89"), decimal("0.10"), decimal("100.20"), decimal("50")).totalAmount())
                .isEqualTo(decimal("1234717.99"));
        assertThat(policy("0").calculate(QuotationPricingPolicy.MAX, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO).totalAmount())
                .isEqualTo(decimal("9999999999999.99"));
        for(String value:new String[]{"0","-1","1.001","10000000000000"}) {
            assertThatThrownBy(()->policy("0").calculate(decimal(value),BigDecimal.ZERO,BigDecimal.ZERO,BigDecimal.ZERO))
                    .isInstanceOfSatisfying(QuotationException.class,e->assertThat(e.getStatus()).isEqualTo(400));
        }
        assertThatThrownBy(()->policy("0").calculate(decimal("1"),decimal("1.01"),BigDecimal.ZERO,BigDecimal.ZERO))
                .isInstanceOfSatisfying(QuotationException.class,e->assertThat(e.getStatus()).isEqualTo(400));
        assertThatThrownBy(()->policy("0").calculate(QuotationPricingPolicy.MAX,BigDecimal.ZERO,decimal("0.01"),BigDecimal.ZERO))
                .isInstanceOfSatisfying(QuotationException.class,e->{assertThat(e.getStatus()).isEqualTo(422);assertThat(e.getCode()).isEqualTo("QUOTATION_AMOUNT_OUT_OF_RANGE");});
        for(String value:new String[]{"-0.01","1.001","10000000000000"}) {
            assertThatThrownBy(()->policy("0").calculate(decimal("100"),BigDecimal.ZERO,decimal(value),BigDecimal.ZERO)).isInstanceOf(QuotationException.class);
        }
    }
    @Test void accessoriesAreIncludedExactlyAndCanOverflowTotal() throws Exception {
        var request = json.readValue("{\"basePrice\":0.1,\"accessoriesAmount\":0.200}", CreateQuotationRequest.class);
        var amounts = policy("0").calculate(request.getBasePrice(), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                request.getAccessoriesAmount());
        assertThat(amounts.totalAmount()).isEqualTo(decimal("0.30"));
        assertThat(amounts.accessoriesAmount()).isEqualTo(decimal("0.20"));
        assertThatThrownBy(() -> policy("0").calculate(QuotationPricingPolicy.MAX, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, decimal("0.01"))).isInstanceOfSatisfying(QuotationException.class,
                e -> assertThat(e.getCode()).isEqualTo("QUOTATION_AMOUNT_OUT_OF_RANGE"));
    }

    @Test void approvalUsesExactUnroundedThreshold() {
        assertThat(policy("0").calculate(decimal("100"),decimal("0"),BigDecimal.ZERO,BigDecimal.ZERO).requiresManagerApproval()).isFalse();
        assertThat(policy("0").calculate(decimal("100"),decimal("0.01"),BigDecimal.ZERO,BigDecimal.ZERO).requiresManagerApproval()).isTrue();
        assertThat(policy("5").calculate(decimal("100"),decimal("5.00"),BigDecimal.ZERO,BigDecimal.ZERO).requiresManagerApproval()).isFalse();
        assertThat(policy("5").calculate(decimal("100"),decimal("5.01"),BigDecimal.ZERO,BigDecimal.ZERO).requiresManagerApproval()).isTrue();
        assertThat(policy("5").calculate(decimal("123.45"),decimal("6.17"),BigDecimal.ZERO,BigDecimal.ZERO).requiresManagerApproval()).isFalse();
        assertThat(policy("5").calculate(decimal("123.45"),decimal("6.18"),BigDecimal.ZERO,BigDecimal.ZERO).requiresManagerApproval()).isTrue();
        assertThat(policy("100").calculate(decimal("100"),decimal("100"),BigDecimal.ZERO,BigDecimal.ZERO).requiresManagerApproval()).isFalse();
    }
    @Test void readonlyFieldsNullAndNonIntegerVariantAreRejected() {
        for(String field:new String[]{"id","salesStaffId","totalAmount","requiresManagerApproval","approvalStatus","createdAt","color","selectedAccessories"}) {
            assertThatThrownBy(()->json.readValue("{\""+field+"\":null}",CreateQuotationRequest.class)).isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        }
        for(String field:new String[]{"variantId","basePrice","discountAmount","registrationFeeEstimated","insuranceEstimated","leadId"}) {
            assertThatThrownBy(()->json.readValue("{\""+field+"\":null}",PatchQuotationRequest.class)).isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        }
        assertThatThrownBy(()->json.readValue("{\"variantId\":1.5}",CreateQuotationRequest.class)).isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
    }
}
