package com.mekong.sales.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.entity.AiClassification;
import com.mekong.sales.entity.LeadSource;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.SocketTimeoutException;
import java.net.http.HttpTimeoutException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static com.mekong.sales.client.LeadScoringResult.Status.*;

/** Scores a new or existing Lead snapshot, with no personal/contact information. No retries or DB writes. */
public class LeadScoringClient {
    public static final String INTERNAL_API_KEY_HEADER = "X-AI-Api-Key";
    private static final int MIN_EXPLAIN_TOP_K = 1;
    private static final int MAX_EXPLAIN_TOP_K = 8;
    private static final Set<String> VALID_DIRECTIONS = Set.of("positive", "negative", "neutral");
    private static final Logger log = LoggerFactory.getLogger(LeadScoringClient.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    private final RestClient http;
    private final boolean enabled;
    private final Set<Integer> supportedModels;
    private final String internalApiKey;

    public record LeadScoringInput(
            UUID leadId,
            LeadSource source,
            Integer modelId,
            BigDecimal budgetMin,
            BigDecimal budgetMax,
            Long daysSinceLastContact,
            long leadAgeDays,
            Long daysToNextFollowUp,
            boolean hasTestDrive,
            boolean hasQuotation
    ) { }

    public LeadScoringClient(RestClient http, boolean enabled, List<Integer> supportedModels) {
        this(http, enabled, supportedModels, null);
    }

    public LeadScoringClient(RestClient http, boolean enabled, List<Integer> supportedModels, String internalApiKey) {
        this.http = http;
        this.enabled = enabled;
        this.supportedModels = Set.copyOf(supportedModels);
        this.internalApiKey = normalizeApiKey(internalApiKey);
    }

    private static String normalizeApiKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            return null;
        }
        String trimmed = rawKey.strip();
        if (trimmed.chars().anyMatch(Character::isISOControl)) {
            throw new IllegalArgumentException("AI scoring internal API key must not contain control characters");
        }
        return trimmed;
    }

    public LeadScoringResult scoreNew(LeadSource source, Integer modelId, BigDecimal minimum, BigDecimal maximum) {
        if (!enabled) return LeadScoringResult.unscored(DISABLED);
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("AI scoring must run outside a database transaction");
        }
        if (source == null || modelId == null) return LeadScoringResult.unscored(INSUFFICIENT_DATA);
        if (!supportedModels.contains(modelId)) return LeadScoringResult.unscored(UNSUPPORTED_INPUT);
        if (hasInvalidBudget(minimum, maximum)) {
            return LeadScoringResult.unscored(UNSUPPORTED_INPUT);
        }
        // This is an inference correlation ID; inference runs before the Lead INSERT assigns its DB UUID.
        String correlationId = UUID.randomUUID().toString();
        Map<String, Object> payload = buildPayload(
                correlationId,
                source,
                modelId,
                minimum,
                maximum,
                null,
                0L,
                null,
                false,
                false);
        return postScore(correlationId, payload);
    }

    public LeadScoringResult scoreLead(LeadScoringInput input) {
        if (!enabled) return LeadScoringResult.unscored(DISABLED);
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("AI scoring must run outside a database transaction");
        }
        if (input == null || input.leadId() == null || input.source() == null || input.modelId() == null) {
            return LeadScoringResult.unscored(INSUFFICIENT_DATA);
        }
        if (!supportedModels.contains(input.modelId())) return LeadScoringResult.unscored(UNSUPPORTED_INPUT);
        if (hasInvalidBudget(input.budgetMin(), input.budgetMax())) {
            return LeadScoringResult.unscored(UNSUPPORTED_INPUT);
        }
        String correlationId = input.leadId().toString();
        Map<String, Object> payload = buildPayload(
                correlationId,
                input.source(),
                input.modelId(),
                input.budgetMin(),
                input.budgetMax(),
                input.daysSinceLastContact(),
                input.leadAgeDays(),
                input.daysToNextFollowUp(),
                input.hasTestDrive(),
                input.hasQuotation());
        return postScore(correlationId, payload);
    }

    public LeadScoringExplanation explainLead(LeadScoringInput input, int topK) {
        if (!enabled) return LeadScoringExplanation.unavailable(DISABLED);
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("AI scoring must run outside a database transaction");
        }
        if (input == null || input.leadId() == null || input.source() == null || input.modelId() == null) {
            return LeadScoringExplanation.unavailable(INSUFFICIENT_DATA);
        }
        if (topK < MIN_EXPLAIN_TOP_K || topK > MAX_EXPLAIN_TOP_K
                || !supportedModels.contains(input.modelId())
                || hasInvalidBudget(input.budgetMin(), input.budgetMax())) {
            return LeadScoringExplanation.unavailable(UNSUPPORTED_INPUT);
        }
        String correlationId = input.leadId().toString();
        Map<String, Object> payload = buildPayload(
                correlationId,
                input.source(),
                input.modelId(),
                input.budgetMin(),
                input.budgetMax(),
                input.daysSinceLastContact(),
                input.leadAgeDays(),
                input.daysToNextFollowUp(),
                input.hasTestDrive(),
                input.hasQuotation());
        return postExplain(correlationId, payload, topK);
    }

    private ResponseEntity<byte[]> executePost(String uri, Map<String, Object> payload) {
        var requestSpec = http.post().uri(uri).contentType(MediaType.APPLICATION_JSON);
        if (internalApiKey != null) {
            requestSpec = requestSpec.header(INTERNAL_API_KEY_HEADER, internalApiKey);
        }
        return requestSpec.body(payload).retrieve().toEntity(byte[].class);
    }

    private static boolean hasInvalidBudget(BigDecimal minimum, BigDecimal maximum) {
        return (minimum != null && minimum.signum() < 0)
                || (maximum != null && maximum.signum() < 0)
                || (minimum != null && maximum != null && minimum.compareTo(maximum) > 0);
    }

    private static Map<String, Object> buildPayload(
            String leadId,
            LeadSource source,
            Integer modelId,
            BigDecimal minimum,
            BigDecimal maximum,
            Long daysSinceLastContact,
            long leadAgeDays,
            Long daysToNextFollowUp,
            boolean hasTestDrive,
            boolean hasQuotation) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("lead_id", leadId);
        payload.put("source", switch (source) {
            case WEB_PORTAL, WEBSITE -> "WEBSITE";
            case SHOWROOM_DIRECT, SHOWROOM -> "SHOWROOM";
            case HOTLINE, PHONE -> "PHONE";
            case FACEBOOK -> "FACEBOOK";
            case OTHER -> "OTHER";
            default -> source.name();
        });
        payload.put("interested_model_id", modelId.toString());
        payload.put("budget_min", minimum);
        payload.put("budget_max", maximum);
        payload.put("days_since_last_contact", daysSinceLastContact == null ? null : Math.max(0L, daysSinceLastContact));
        payload.put("lead_age_days", Math.max(0L, leadAgeDays));
        payload.put("days_to_next_follow_up", daysToNextFollowUp == null ? null : Math.max(0L, daysToNextFollowUp));
        payload.put("has_test_drive", hasTestDrive ? 1 : 0);
        payload.put("has_quotation", hasQuotation ? 1 : 0);
        return payload;
    }

    private LeadScoringResult postScore(String correlationId, Map<String, Object> payload) {
        long startedAtNanos = System.nanoTime();
        try {
            var entity = executePost("/api/ai/lead-score", payload);
            JsonNode response = readAndValidateEnvelope(correlationId, entity, startedAtNanos);
            if (response == null) {
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            return parseCoreResult(correlationId, response, entity.getStatusCode().value(), startedAtNanos);
        } catch (RestClientResponseException failure) {
            return LeadScoringResult.unscored(classifyHttpFailure(correlationId, failure, startedAtNanos));
        } catch (RestClientException failure) {
            logTransportError(correlationId, failure, startedAtNanos);
            return LeadScoringResult.unscored(UNAVAILABLE);
        }
    }

    private LeadScoringExplanation postExplain(String correlationId, Map<String, Object> payload, int topK) {
        long startedAtNanos = System.nanoTime();
        try {
            var entity = executePost("/api/ai/lead-score/explain?top_k=" + topK, payload);
            int httpStatus = entity.getStatusCode().value();
            JsonNode response = readAndValidateEnvelope(correlationId, entity, startedAtNanos);
            if (response == null) {
                return LeadScoringExplanation.unavailable(INVALID_RESPONSE);
            }
            LeadScoringResult core = parseCoreResult(correlationId, response, httpStatus, startedAtNanos);
            if (core.status() != SCORED) {
                return LeadScoringExplanation.unavailable(INVALID_RESPONSE);
            }
            BigDecimal baseProbability = parseUnitProbability(response.get("base_probability"));
            if (baseProbability == null || !response.path("top_factors").isArray()) {
                logInvalidResponse(correlationId, "INVALID_EXPLAIN_SCHEMA", httpStatus, startedAtNanos);
                return LeadScoringExplanation.unavailable(INVALID_RESPONSE);
            }
            List<LeadScoringExplanation.Factor> factors = new ArrayList<>();
            for (JsonNode item : response.get("top_factors")) {
                if (!item.isObject()
                        || !item.path("feature").isTextual()
                        || !item.path("label").isTextual()
                        || !item.path("impact").isNumber()
                        || !item.path("direction").isTextual()) {
                    logInvalidResponse(correlationId, "INVALID_FACTOR_ITEM", httpStatus, startedAtNanos);
                    return LeadScoringExplanation.unavailable(INVALID_RESPONSE);
                }
                String feature = item.get("feature").textValue();
                String label = item.get("label").textValue();
                String direction = item.get("direction").textValue();
                double impactDouble = item.get("impact").doubleValue();
                if (feature.isBlank() || label.isBlank()
                        || !VALID_DIRECTIONS.contains(direction)
                        || !Double.isFinite(impactDouble)
                        || Math.abs(impactDouble) > 1.0) {
                    logInvalidResponse(correlationId, "INVALID_FACTOR_VALUE", httpStatus, startedAtNanos);
                    return LeadScoringExplanation.unavailable(INVALID_RESPONSE);
                }
                factors.add(new LeadScoringExplanation.Factor(
                        feature, label, item.get("impact").decimalValue(), direction));
            }
            return new LeadScoringExplanation(
                    SCORED,
                    core.score(),
                    core.temperature(),
                    core.modelVersion(),
                    baseProbability,
                    factors);
        } catch (RestClientResponseException failure) {
            return LeadScoringExplanation.unavailable(classifyHttpFailure(correlationId, failure, startedAtNanos));
        } catch (RestClientException failure) {
            logTransportError(correlationId, failure, startedAtNanos);
            return LeadScoringExplanation.unavailable(UNAVAILABLE);
        }
    }

    private JsonNode readAndValidateEnvelope(
            String correlationId, ResponseEntity<byte[]> entity, long startedAtNanos) {
        int httpStatus = entity.getStatusCode().value();
        if (!entity.getStatusCode().is2xxSuccessful()) {
            logInvalidResponse(correlationId, "NON_2XX_STATUS", httpStatus, startedAtNanos);
            return null;
        }
        byte[] rawBody = entity.getBody();
        if (rawBody == null || rawBody.length == 0) {
            logInvalidResponse(correlationId, "EMPTY_BODY", httpStatus, startedAtNanos);
            return null;
        }
        JsonNode response;
        try {
            response = JSON.readTree(rawBody);
        } catch (IOException | RuntimeException failure) {
            logInvalidResponse(correlationId, "MALFORMED_JSON", httpStatus, startedAtNanos);
            return null;
        }
        if (response == null || !response.isObject() || !response.path("lead_id").isTextual()
                || !correlationId.equals(response.path("lead_id").textValue())
                || !response.path("probability").isNumber()
                || !response.path("level").isTextual() || !response.path("model_version").isTextual()) {
            logInvalidResponse(correlationId, "SCHEMA_MISMATCH", httpStatus, startedAtNanos);
            return null;
        }
        return response;
    }

    private LeadScoringResult parseCoreResult(
            String correlationId, JsonNode response, int httpStatus, long startedAtNanos) {
        BigDecimal probability = parseUnitProbability(response.get("probability"));
        if (probability == null) {
            logInvalidResponse(correlationId, "INVALID_PROBABILITY", httpStatus, startedAtNanos);
            return LeadScoringResult.unscored(INVALID_RESPONSE);
        }
        String version = response.get("model_version").textValue();
        if (version.isBlank() || version.length() > 120 || version.chars().anyMatch(Character::isISOControl)) {
            logInvalidResponse(correlationId, "INVALID_MODEL_VERSION", httpStatus, startedAtNanos);
            return LeadScoringResult.unscored(INVALID_RESPONSE);
        }
        AiClassification level;
        try {
            level = AiClassification.valueOf(response.get("level").textValue());
        } catch (IllegalArgumentException failure) {
            logInvalidResponse(correlationId, "INVALID_LEVEL", httpStatus, startedAtNanos);
            return LeadScoringResult.unscored(INVALID_RESPONSE);
        }
        return new LeadScoringResult(SCORED, probability.movePointRight(2).setScale(2, RoundingMode.HALF_UP), level, version);
    }

    private static BigDecimal parseUnitProbability(JsonNode probNode) {
        if (probNode == null || !probNode.isNumber()) {
            return null;
        }
        double probDouble = probNode.doubleValue();
        if (!Double.isFinite(probDouble) || probDouble < 0.0 || probDouble > 1.0) {
            return null;
        }
        try {
            BigDecimal probability = probNode.decimalValue();
            if (probability.signum() < 0 || probability.compareTo(BigDecimal.ONE) > 0) {
                return null;
            }
            return probability;
        } catch (ArithmeticException | NumberFormatException failure) {
            return null;
        }
    }

    private static LeadScoringResult.Status classifyHttpFailure(
            String correlationId, RestClientResponseException failure, long startedAtNanos) {
        int status = failure.getStatusCode().value();
        long elapsedMs = elapsedMs(startedAtNanos);
        if (status == 400 || status == 422) {
            log.warn("AI lead scoring rejected input: correlationId={}, errorType=HTTP_CLIENT_REJECTED, httpStatus={}, elapsedMs={}",
                    correlationId, status, elapsedMs);
            return UNSUPPORTED_INPUT;
        }
        String errorType = status >= 500 ? "HTTP_5XX" : "HTTP_4XX";
        log.warn("AI lead scoring upstream error: correlationId={}, errorType={}, httpStatus={}, elapsedMs={}",
                correlationId, errorType, status, elapsedMs);
        return UNAVAILABLE;
    }

    private static void logTransportError(
            String correlationId, RestClientException failure, long startedAtNanos) {
        String errorType = isTimeout(failure) ? "TIMEOUT" : "CONNECTION_ERROR";
        log.warn("AI lead scoring transport error: correlationId={}, errorType={}, httpStatus=N/A, elapsedMs={}",
                correlationId, errorType, elapsedMs(startedAtNanos));
    }

    private static void logInvalidResponse(
            String correlationId, String errorType, int httpStatus, long startedAtNanos) {
        log.warn("AI lead scoring invalid response: correlationId={}, errorType={}, httpStatus={}, elapsedMs={}",
                correlationId, errorType, httpStatus, elapsedMs(startedAtNanos));
    }

    private static long elapsedMs(long startedAtNanos) {
        return Math.max(0L, (System.nanoTime() - startedAtNanos) / 1_000_000L);
    }

    private static boolean isTimeout(Throwable failure) {
        Throwable cur = failure;
        while (cur != null) {
            if (cur instanceof SocketTimeoutException || cur instanceof HttpTimeoutException) {
                return true;
            }
            cur = cur.getCause();
        }
        return false;
    }
}
