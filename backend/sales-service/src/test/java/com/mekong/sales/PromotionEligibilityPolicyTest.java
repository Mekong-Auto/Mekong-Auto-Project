package com.mekong.sales;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.DecimalNode;
import com.fasterxml.jackson.databind.node.DoubleNode;
import com.fasterxml.jackson.databind.node.FloatNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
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
                "{\"schema_version\":1,\"applicable_variants\":[1],\"applicable_models\":[\"corolla-cross\"]}",
                "{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":10000000000000.00}",
                "{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":1e1000000}",
                "{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":1.001}",
                "{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":-0.01}"
        }) {
            assertThatThrownBy(() -> policy.validateTerms(mapper.readTree(bad)))
                    .isInstanceOfSatisfying(PromotionException.class, e -> {
                        assertThat(e.getStatus()).isEqualTo(422);
                        assertThat(e.getCode()).isEqualTo("PROMOTION_TERMS_INVALID");
                    });
        }

        var maxValid = policy.validateTerms(mapper.readTree("""
                {"schema_version":1,"applicable_variants":[1],"max_discount":9999999999999.99}
                """));
        assertThat(maxValid.maxDiscount()).isEqualTo(new BigDecimal("9999999999999.99"));

        var trailingZero = policy.validateTerms(mapper.readTree("""
                {"schema_version":1,"applicable_variants":[1],"max_discount":1.000}
                """));
        assertThat(trailingZero.maxDiscount()).isEqualTo(new BigDecimal("1.00"));

        // Exact DecimalNode + non-finite DoubleNode/FloatNode checks
        for (var badNode : new com.fasterxml.jackson.databind.JsonNode[]{
                new DoubleNode(Double.POSITIVE_INFINITY),
                new DoubleNode(Double.NEGATIVE_INFINITY),
                new DoubleNode(Double.NaN),
                new FloatNode(Float.NaN),
                new DecimalNode(new BigDecimal("1e1000000")),
                new DecimalNode(new BigDecimal("1e-1000000")),
                new DecimalNode(new BigDecimal("1.001")),
                new DecimalNode(new BigDecimal("10000000000000.00"))
        }) {
            var obj = mapper.createObjectNode();
            obj.put("schema_version", 1);
            obj.putArray("applicable_variants").add(1);
            obj.set("max_discount", badNode);
            assertThatThrownBy(() -> policy.validateTerms(obj))
                    .isInstanceOfSatisfying(PromotionException.class, e -> {
                        assertThat(e.getStatus()).isEqualTo(422);
                        assertThat(e.getCode()).isEqualTo("PROMOTION_TERMS_INVALID");
                    });
        }

        // Exact BigDecimal JSON deserialization path (prevents DoubleNode underflow of 1e-1000000 -> 0.0)
        ObjectMapper exactMapper = new ObjectMapper()
                .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
                .setNodeFactory(JsonNodeFactory.withExactBigDecimals(true));
        for (String exactBad : new String[]{
                "{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":1e-1000000}",
                "{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":1e1000000}",
                "{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":1.001}",
                "{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":10000000000000.00}"
        }) {
            var tree = exactMapper.readTree(exactBad);
            assertThatThrownBy(() -> policy.validateTerms(tree))
                    .isInstanceOfSatisfying(PromotionException.class, e -> {
                        assertThat(e.getStatus()).isEqualTo(422);
                        assertThat(e.getCode()).isEqualTo("PROMOTION_TERMS_INVALID");
                    });
        }
        var exactTrailing = policy.validateTerms(exactMapper.readTree(
                "{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":1.000}"));
        assertThat(exactTrailing.maxDiscount()).isEqualTo(new BigDecimal("1.00"));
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
