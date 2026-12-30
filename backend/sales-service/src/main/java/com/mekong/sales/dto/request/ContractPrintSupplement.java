package com.mekong.sales.dto.request;

import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.exception.ContractException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.Map;

public final class ContractPrintSupplement {
    private static final Map<String, Integer> FIELD_LIMITS = Map.ofEntries(
            Map.entry("signingDate", 10), Map.entry("signingLocation", 100), Map.entry("sellerName", 100),
            Map.entry("sellerRepresentative", 90), Map.entry("sellerAddress", 180), Map.entry("companyName", 160),
            Map.entry("companyTaxCode", 32), Map.entry("companyAddress", 240), Map.entry("companyRepresentative", 120),
            Map.entry("companyRepresentativeTitle", 100), Map.entry("deliveryDate", 10), Map.entry("deliveryLocation", 160),
            Map.entry("deliveryRecipient", 120), Map.entry("deliveryItems", 1000), Map.entry("deliveryConditions", 2000),
            Map.entry("numberOfCopies", 4), Map.entry("paymentSchedule", 4000));

    private ContractPrintSupplement() { }

    public static Map<String, String> parse(JsonNode node) {
        if (node == null || !node.isObject()) throw invalid();
        Map<String, String> values = new HashMap<>();
        node.fields().forEachRemaining(field -> {
            String key = field.getKey();
            Integer limit = FIELD_LIMITS.get(key);
            if (limit == null || !field.getValue().isTextual()) throw invalid();
            String value = field.getValue().textValue().strip();
            if (value.length() > limit || value.indexOf(0) >= 0) throw invalid();
            if (!value.isEmpty()) validateValue(key, value);
            values.put(key, value);
        });
        return Map.copyOf(values);
    }

    private static void validateValue(String key, String value) {
        switch (key) {
            case "signingDate", "deliveryDate" -> {
                try {
                    if (LocalDate.parse(value).getYear() < 1) throw invalid();
                } catch (DateTimeParseException invalidDate) {
                    throw invalid();
                }
            }
            case "numberOfCopies" -> {
                if (!value.matches("[0-9]{1,4}") || Integer.parseInt(value) < 1) throw invalid();
            }
            default -> { }
        }
    }

    private static ContractException invalid() {
        return new ContractException(400, "INVALID_CONTRACT_PRINT_SUPPLEMENT");
    }
}
