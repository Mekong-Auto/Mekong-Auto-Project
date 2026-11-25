package com.mekong.sales.dto.request;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.exception.HandoverException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.Set;

public record HandoverDetails(OffsetDateTime handoverDate, int odometerReading,
        JsonNode checklistResult, String customerSignatureUrl) {
    private static final int MAX_CHECKLIST_BYTES = 16 * 1024;
    private static final Set<String> FIELDS =
            Set.of("handoverDate", "odometerReading", "checklistResult", "customerSignatureUrl");

    public HandoverDetails {
        handoverDate = handoverDate.withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }

    public static HandoverDetails create(ObjectNode body) {
        if (!FIELDS.stream().allMatch(body::has)) throw invalid();
        return merge(body, null);
    }

    public static HandoverDetails merge(ObjectNode body, HandoverDetails previous) {
        body.fieldNames().forEachRemaining(name -> {
            if (!FIELDS.contains(name)) throw invalid();
        });
        var date = body.has("handoverDate") ? date(body.get("handoverDate")) : previous.handoverDate();
        int odometer = body.has("odometerReading") ? odometer(body.get("odometerReading")) : previous.odometerReading();
        var checklist = body.has("checklistResult") ? checklist(body.get("checklistResult")) : previous.checklistResult();
        var signature = body.has("customerSignatureUrl")
                ? signature(body.get("customerSignatureUrl")) : previous.customerSignatureUrl();
        return new HandoverDetails(date, odometer, checklist, signature);
    }

    public boolean sameValues(HandoverDetails other) {
        return handoverDate.equals(other.handoverDate) && odometerReading == other.odometerReading
                && customerSignatureUrl.equals(other.customerSignatureUrl)
                && checklistResult.equals((a, b) -> a.isNumber() && b.isNumber()
                        ? a.decimalValue().compareTo(b.decimalValue()) : a.equals(b) ? 0 : 1, other.checklistResult);
    }

    public void validateForCompletion() {
        checklist(checklistResult);
        validateSignature(customerSignatureUrl);
    }

    private static OffsetDateTime date(JsonNode node) {
        try {
            return OffsetDateTime.parse(text(node));
        } catch (DateTimeParseException exception) {
            throw invalid();
        }
    }

    private static int odometer(JsonNode node) {
        if (!node.isIntegralNumber() || !node.canConvertToInt() || node.intValue() < 0) throw invalid();
        return node.intValue();
    }

    private static JsonNode checklist(JsonNode node) {
        if (!node.isContainerNode() || node.isEmpty()) throw invalid();
        if (node.toString().getBytes(StandardCharsets.UTF_8).length > MAX_CHECKLIST_BYTES || containsNul(node)) throw invalid();
        return node;
    }

    private static boolean containsNul(JsonNode node) {
        if (node.isTextual()) return node.textValue().indexOf(0) >= 0;
        var keys = node.fieldNames();
        while (keys.hasNext()) {
            if (keys.next().indexOf(0) >= 0) return true;
        }
        for (JsonNode child : node) {
            if (containsNul(child)) return true;
        }
        return false;
    }

    private static String signature(JsonNode node) {
        var value = text(node).strip();
        validateSignature(value);
        return value;
    }

    private static void validateSignature(String value) {
        try {
            var uri = URI.create(value);
            if (uri.getHost() == null || uri.getUserInfo() != null
                    || !("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))) {
                throw invalid();
            }
        } catch (IllegalArgumentException exception) {
            throw invalid();
        }
    }

    private static String text(JsonNode node) {
        if (!node.isTextual() || node.textValue().isBlank()) throw invalid();
        return node.textValue();
    }

    private static HandoverException invalid() { return new HandoverException(400, "INVALID_REQUEST"); }
}
