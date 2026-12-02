package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.client.VehicleVariantInfo;
import com.mekong.sales.entity.Promotion;
import com.mekong.sales.entity.PromotionDiscountType;
import com.mekong.sales.entity.PromotionStatus;
import com.mekong.sales.exception.PromotionException;
import com.mekong.sales.service.PromotionEligibilityPolicy;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PromotionEligibilityPolicyTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final PromotionEligibilityPolicy policy = new PromotionEligibilityPolicy();
    private final OffsetDateTime start = OffsetDateTime.parse("2026-01-01T00:00:00Z");
    private final OffsetDateTime end = OffsetDateTime.parse("2026-12-31T23:59:59Z");
    private final VehicleVariantInfo variant = new VehicleVariantInfo(
            1, 1, "Corolla Cross 1.8HEV", "Toyota Corolla Cross", "COROLLA-CROSS", new BigDecimal("873000000.00"));

    @Test
    void validatesTermsWithStrictWhitelistAndRejectsLegacySeedTerms() throws Exception {
        var valid = policy.validateTerms(mapper.readTree("""
                {"schema_version":1,"applicable_variants":[1,2],"applicable_models":["COROLLA-CROSS"],"max_discount":15000000}
                """));
        assertThat(valid.schemaVersion()).isEqualTo(1);
        assertThat(valid.applicableVariants()).containsExactlyInAnyOrder(1, 2);
        assertThat(valid.applicableModels()).containsExactly("COROLLA-CROSS");
        assertThat(valid.maxDiscount()).isEqualTo(new BigDecimal("15000000.00"));

        for (String bad : new String[]{
                "null",
                "{}",
                "{\"max_discount\":15000000,\"applicable_models\":[\"COROLLA-CROSS\"]}",
                "{\"schema_version\":2,\"applicable_variants\":[1]}",
                "{\"schema_version\":1,\"applicable_variants\":[]}",
                "{\"schema_version\":1,\"applicable_variants\":[1],\"unknown_key\":true}",
                "{\"schema_version\":1,\"applicable_variants\":[1],\"applicable_models\":[\"corolla-cross\"]}"
        }) {
            assertThatThrownBy(() -> policy.validateTerms(mapper.readTree(bad)))
                    .isInstanceOfSatisfying(PromotionException.class, e -> {
                        assertThat(e.getStatus()).isEqualTo(422);
                        assertThat(e.getCode()).isEqualTo("PROMOTION_TERMS_INVALID");
                    });
        }
    }

    @Test
    void enforcesHalfOpenWindowAndVariantAndModelAndCondition() throws Exception {
        Promotion promo = activePromotion();
        var terms = policy.validateTerms(promo.getTerms());

        policy.requireEligible(promo, terms, variant, start);
        policy.requireEligible(promo, terms, variant, end.minusNanos(1));

        assertThatThrownBy(() -> policy.requireEligible(promo, terms, variant, start.minusNanos(1)))
                .isInstanceOfSatisfying(PromotionException.class, e -> assertThat(e.getCode()).isEqualTo("PROMOTION_NOT_ACTIVE"));

        assertThatThrownBy(() -> policy.requireEligible(promo, terms, variant, end))
                .isInstanceOfSatisfying(PromotionException.class, e -> assertThat(e.getCode()).isEqualTo("PROMOTION_EXPIRED"));

        VehicleVariantInfo wrongModel = new VehicleVariantInfo(
                1, 2, "Other", "Other", "COROLLA-ALTIS", new BigDecimal("800000000.00"));
        assertThatThrownBy(() -> policy.requireEligible(promo, terms, wrongModel, start))
                .isInstanceOfSatisfying(PromotionException.class, e -> assertThat(e.getCode()).isEqualTo("PROMOTION_NOT_APPLICABLE"));

        promo.setStatus(PromotionStatus.PAUSED);
        assertThatThrownBy(() -> policy.requireEligible(promo, terms, variant, start))
                .isInstanceOfSatisfying(PromotionException.class, e -> assertThat(e.getCode()).isEqualTo("PROMOTION_NOT_ACTIVE"));
    }

    private Promotion activePromotion() throws Exception {
        Promotion p = new Promotion();
        p.setPromotionCode("TMV-2026");
        p.setPromotionName("Test");
        p.setDiscountType(PromotionDiscountType.AMOUNT);
        p.setDiscountValue(new BigDecimal("15000000.00"));
        p.setStartAt(start);
        p.setEndAt(end);
        p.setStatus(PromotionStatus.ACTIVE);
        p.setTerms(mapper.readTree("{\"schema_version\":1,\"applicable_variants\":[1],\"applicable_models\":[\"COROLLA-CROSS\"]}"));
        return p;
    }
}
