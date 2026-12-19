package com.mekong.sales.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.entity.AiClassification;
import com.mekong.sales.entity.LeadSource;
import com.mekong.sales.entity.LeadStatus;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.SocketTimeoutException;
import java.net.http.HttpTimeoutException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static com.mekong.sales.client.LeadScoringResult.Status.*;

/** Scores a new or existing Lead snapshot, with no personal/contact information. No retries or DB writes. */
public class LeadScoringClient {
    private static final Logger log = LoggerFactory.getLogger(LeadScoringClient.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    private final RestClient http;
    private final boolean enabled;
    private final Set<Integer> supportedModels;

    public record LeadScoringInput(
            UUID leadId,
            LeadSource source,
            Integer modelId,
            BigDecimal budgetMin,
            BigDecimal budgetMax,
            LeadStatus status,
            BigDecimal currentScore,
            AiClassification currentClassification,
            long daysSinceLastContact,
            long leadAgeDays,
            long daysToNextFollowUp,
            boolean hasTestDrive,
            boolean hasQuotation,
            boolean isRecentContact,
            boolean isFollowUpSoon
    ) { }

    public LeadScoringClient(RestClient http, boolean enabled, List<Integer> supportedModels) {
        this.http = http;
        this.enabled = enabled;
        this.supportedModels = Set.copyOf(supportedModels);
    }

    public LeadScoringResult scoreNew(LeadSource source, Integer modelId, BigDecimal minimum, BigDecimal maximum) {
        if (!enabled) return LeadScoringResult.unscored(DISABLED);
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("AI scoring must run outside a database transaction");
        }
        if (source == null || modelId == null) return LeadScoringResult.unscored(INSUFFICIENT_DATA);
        if (!supportedModels.contains(modelId)) return LeadScoringResult.unscored(UNSUPPORTED_INPUT);
        if (minimum == null || maximum == null) return LeadScoringResult.unscored(INSUFFICIENT_DATA);
        if (minimum.signum() < 0 || maximum.signum() < 0 || minimum.compareTo(maximum) > 0) {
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
                LeadStatus.NEW,
                BigDecimal.ZERO,
                AiClassification.COLD,
                0L,
                0L,
                0L,
                false,
                false,
                false,
                false);
        return postScore(correlationId, payload);
    }

    public LeadScoringResult scoreLead(LeadScoringInput input) {
        if (!enabled) return LeadScoringResult.unscored(DISABLED);
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("AI scoring must run outside a database transaction");
        }
        if (input == null || input.leadId() == null || input.source() == null || input.modelId() == null
                || input.budgetMin() == null || input.budgetMax() == null || input.status() == null) {
            return LeadScoringResult.unscored(INSUFFICIENT_DATA);
        }
        if (!supportedModels.contains(input.modelId())) return LeadScoringResult.unscored(UNSUPPORTED_INPUT);
        if (input.budgetMin().signum() < 0 || input.budgetMax().signum() < 0
                || input.budgetMin().compareTo(input.budgetMax()) > 0) {
            return LeadScoringResult.unscored(UNSUPPORTED_INPUT);
        }
        String correlationId = input.leadId().toString();
        Map<String, Object> payload = buildPayload(
                correlationId,
                input.source(),
                input.modelId(),
                input.budgetMin(),
                input.budgetMax(),
                input.status(),
                input.currentScore(),
                input.currentClassification(),
                input.daysSinceLastContact(),
                input.leadAgeDays(),
                input.daysToNextFollowUp(),
                input.hasTestDrive(),
                input.hasQuotation(),
                input.isRecentContact(),
                input.isFollowUpSoon());
        return postScore(correlationId, payload);
    }

    private static Map<String, Object> buildPayload(
            String leadId,
            LeadSource source,
            Integer modelId,
            BigDecimal minimum,
            BigDecimal maximum,
            LeadStatus status,
            BigDecimal currentScore,
            AiClassification currentClassification,
            long daysSinceLastContact,
            long leadAgeDays,
            long daysToNextFollowUp,
            boolean hasTestDrive,
            boolean hasQuotation,
            boolean isRecentContact,
            boolean isFollowUpSoon) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("lead_id", leadId);
        payload.put("source", switch (source) {
            case WEB_PORTAL, WEBSITE -> "WEBSITE";
            case SHOWROOM_DIRECT, SHOWROOM -> "SHOWROOM";
            case HOTLINE, PHONE -> "PHONE";
            case FACEBOOK, OTHER -> "OTHER";
            default -> source.name();
        });
        payload.put("interested_model_id", modelId.toString());
        payload.put("budget_min", minimum);
        payload.put("budget_max", maximum);
        payload.put("budget_ratio", maximum.signum() == 0 ? BigDecimal.ZERO
                : minimum.divide(maximum, 8, RoundingMode.HALF_UP));
        payload.put("lead_status", status.name());
        payload.put("ai_score", currentScore == null ? BigDecimal.ZERO : currentScore);
        payload.put("ai_classification", currentClassification == null ? "COLD" : currentClassification.name());
        payload.put("days_since_last_contact", Math.max(0L, daysSinceLastContact));
        payload.put("lead_age_days", Math.max(0L, leadAgeDays));
        payload.put("days_to_next_follow_up", Math.max(0L, daysToNextFollowUp));
        payload.put("has_test_drive", hasTestDrive ? 1 : 0);
        payload.put("has_quotation", hasQuotation ? 1 : 0);
        payload.put("is_recent_contact", isRecentContact ? 1 : 0);
        payload.put("is_follow_up_soon", isFollowUpSoon ? 1 : 0);
        return payload;
    }

    private LeadScoringResult postScore(String correlationId, Map<String, Object> payload) {
        long startedAtNanos = System.nanoTime();
        try {
            var entity = http.post().uri("/api/ai/lead-score")
                    .contentType(MediaType.APPLICATION_JSON).body(payload).retrieve().toEntity(byte[].class);
            int httpStatus = entity.getStatusCode().value();
            if (!entity.getStatusCode().is2xxSuccessful()) {
                logInvalidResponse(correlationId, "NON_2XX_STATUS", httpStatus, startedAtNanos);
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            byte[] rawBody = entity.getBody();
            if (rawBody == null || rawBody.length == 0) {
                logInvalidResponse(correlationId, "EMPTY_BODY", httpStatus, startedAtNanos);
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            JsonNode response;
            try {
                response = JSON.readTree(rawBody);
            } catch (IOException | RuntimeException failure) {
                logInvalidResponse(correlationId, "MALFORMED_JSON", httpStatus, startedAtNanos);
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            if (response == null || !response.isObject() || !response.path("lead_id").isTextual()
                    || !correlationId.equals(response.path("lead_id").textValue())
                    || !response.path("probability").isNumber()
                    || !response.path("level").isTextual() || !response.path("model_version").isTextual()) {
                logInvalidResponse(correlationId, "SCHEMA_MISMATCH", httpStatus, startedAtNanos);
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            JsonNode probNode = response.get("probability");
            double probDouble = probNode.doubleValue();
            if (!Double.isFinite(probDouble) || probDouble < 0.0 || probDouble > 1.0) {
                logInvalidResponse(correlationId, "INVALID_PROBABILITY", httpStatus, startedAtNanos);
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            BigDecimal probability;
            try {
                probability = probNode.decimalValue();
            } catch (ArithmeticException | NumberFormatException failure) {
                logInvalidResponse(correlationId, "INVALID_PROBABILITY", httpStatus, startedAtNanos);
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            String version = response.get("model_version").textValue();
            if (probability.signum() < 0 || probability.compareTo(BigDecimal.ONE) > 0) {
                logInvalidResponse(correlationId, "INVALID_PROBABILITY", httpStatus, startedAtNanos);
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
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
        } catch (RestClientResponseException failure) {
            int status = failure.getStatusCode().value();
            long elapsedMs = elapsedMs(startedAtNanos);
            if (status == 400 || status == 422) {
                log.warn("AI lead scoring rejected input: correlationId={}, errorType=HTTP_CLIENT_REJECTED, httpStatus={}, elapsedMs={}",
                        correlationId, status, elapsedMs);
                return LeadScoringResult.unscored(UNSUPPORTED_INPUT);
            }
            String errorType = status >= 500 ? "HTTP_5XX" : "HTTP_4XX";
            log.warn("AI lead scoring upstream error: correlationId={}, errorType={}, httpStatus={}, elapsedMs={}",
                    correlationId, errorType, status, elapsedMs);
            return LeadScoringResult.unscored(UNAVAILABLE);
        } catch (RestClientException failure) {
            String errorType = isTimeout(failure) ? "TIMEOUT" : "CONNECTION_ERROR";
            log.warn("AI lead scoring transport error: correlationId={}, errorType={}, httpStatus=N/A, elapsedMs={}",
                    correlationId, errorType, elapsedMs(startedAtNanos));
            return LeadScoringResult.unscored(UNAVAILABLE);
        }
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
