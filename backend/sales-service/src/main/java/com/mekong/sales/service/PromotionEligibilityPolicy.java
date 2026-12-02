package com.mekong.sales.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.client.VehicleVariantInfo;
import com.mekong.sales.entity.Promotion;
import com.mekong.sales.entity.PromotionStatus;
import com.mekong.sales.exception.PromotionException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.LinkedHashSet;
import java.util.Set;
import org.springframework.stereotype.Component;

@Component
public class PromotionEligibilityPolicy {
    private static final Set<String> ALLOWED_KEYS = Set.of(
            "schema_version", "applicable_variants", "applicable_models", "max_discount");
    private static final BigDecimal MAX_MONETARY_AMOUNT = new BigDecimal("9999999999999.99");

    public ValidatedTerms validateTerms(JsonNode terms) {
        if (terms == null || !terms.isObject()) {
            throw invalidTerms();
        }
        var fieldNames = terms.fieldNames();
        while (fieldNames.hasNext()) {
            if (!ALLOWED_KEYS.contains(fieldNames.next())) {
                throw invalidTerms();
            }
        }
        JsonNode versionNode = terms.get("schema_version");
        if (versionNode == null || !versionNode.isIntegralNumber() || versionNode.asInt() != 1) {
            throw invalidTerms();
        }

        JsonNode variantsNode = terms.get("applicable_variants");
        if (variantsNode == null || !variantsNode.isArray() || variantsNode.isEmpty()) {
            throw invalidTerms();
        }
        Set<Integer> variants = new LinkedHashSet<>();
        for (JsonNode entry : variantsNode) {
            if (entry == null || !entry.isIntegralNumber() || !entry.canConvertToInt() || entry.asInt() <= 0) {
                throw invalidTerms();
            }
            variants.add(entry.asInt());
        }

        Set<String> models = Set.of();
        JsonNode modelsNode = terms.get("applicable_models");
        if (modelsNode != null && !modelsNode.isNull()) {
            if (!modelsNode.isArray() || modelsNode.isEmpty()) {
                throw invalidTerms();
            }
            Set<String> parsedModels = new LinkedHashSet<>();
            for (JsonNode entry : modelsNode) {
                if (entry == null || !entry.isTextual()) {
                    throw invalidTerms();
                }
                String modelCode = entry.asText().strip();
                if (modelCode.isEmpty() || !modelCode.equals(modelCode.toUpperCase())) {
                    throw invalidTerms();
                }
                parsedModels.add(modelCode);
            }
            models = Set.copyOf(parsedModels);
        }

        BigDecimal maxDiscount = null;
        JsonNode maxNode = terms.get("max_discount");
        if (maxNode != null && !maxNode.isNull()) {
            if (!maxNode.isNumber()) {
                throw invalidTerms();
            }
            if (maxNode.isFloatingPointNumber() && !maxNode.isBigDecimal() && !Double.isFinite(maxNode.doubleValue())) {
                throw invalidTerms();
            }
            BigDecimal raw = maxNode.decimalValue();
            if (raw.signum() < 0 || raw.compareTo(MAX_MONETARY_AMOUNT) > 0) {
                throw invalidTerms();
            }
            if (raw.signum() == 0) {
                maxDiscount = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            } else {
                BigDecimal normalized = raw.stripTrailingZeros();
                if (normalized.scale() > 2) {
                    throw invalidTerms();
                }
                maxDiscount = normalized.setScale(2, RoundingMode.HALF_UP);
            }
        }

        return new ValidatedTerms(1, Set.copyOf(variants), models, maxDiscount);
    }

    public void requireEligible(
            Promotion promotion,
            ValidatedTerms terms,
            VehicleVariantInfo variant,
            OffsetDateTime now) {
        if (promotion == null || terms == null || variant == null || now == null) {
            throw new PromotionException(422, "PROMOTION_NOT_APPLICABLE");
        }
        if (promotion.getStatus() != PromotionStatus.ACTIVE) {
            throw new PromotionException(422, "PROMOTION_NOT_ACTIVE");
        }
        if (now.isBefore(promotion.getStartAt())) {
            throw new PromotionException(422, "PROMOTION_NOT_ACTIVE");
        }
        if (!now.isBefore(promotion.getEndAt())) {
            throw new PromotionException(422, "PROMOTION_EXPIRED");
        }
        if (!terms.applicableVariants().contains(variant.variantId())) {
            throw new PromotionException(422, "PROMOTION_NOT_APPLICABLE");
        }
        if (!terms.applicableModels().isEmpty()) {
            String modelCode = variant.modelCode();
            if (modelCode == null || !terms.applicableModels().contains(modelCode)) {
                throw new PromotionException(422, "PROMOTION_NOT_APPLICABLE");
            }
        }
    }

    private static PromotionException invalidTerms() {
        return new PromotionException(422, "PROMOTION_TERMS_INVALID");
    }

    public record ValidatedTerms(
            int schemaVersion,
            Set<Integer> applicableVariants,
            Set<String> applicableModels,
            BigDecimal maxDiscount) { }
}
