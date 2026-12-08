package com.mekong.sales.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.entity.AiClassification;
import com.mekong.sales.entity.LeadSource;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static com.mekong.sales.client.LeadScoringResult.Status.*;

/** Scores only a new Lead snapshot, with no personal/contact information. No retries or DB writes. */
public class LeadScoringClient {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final RestClient http;
    private final boolean enabled;
    private final Set<Integer> supportedModels;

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
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("lead_id", correlationId);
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
        payload.put("lead_status", "NEW");
        // Required bootstrap inputs for the current prototype. These are priors, not a previous inference.
        payload.put("ai_score", BigDecimal.ZERO);
        payload.put("ai_classification", "COLD");
        payload.put("days_since_last_contact", 0);
        payload.put("lead_age_days", 0);
        payload.put("days_to_next_follow_up", 0);
        payload.put("has_test_drive", 0);
        payload.put("has_quotation", 0);
        payload.put("is_recent_contact", 0);
        payload.put("is_follow_up_soon", 0);
        try {
            var entity = http.post().uri("/api/ai/lead-score")
                    .contentType(MediaType.APPLICATION_JSON).body(payload).retrieve().toEntity(byte[].class);
            if (!entity.getStatusCode().is2xxSuccessful()) {
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            byte[] rawBody = entity.getBody();
            if (rawBody == null || rawBody.length == 0) {
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            JsonNode response;
            try {
                response = JSON.readTree(rawBody);
            } catch (IOException | RuntimeException failure) {
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            if (response == null || !response.isObject() || !response.path("lead_id").isTextual()
                    || !correlationId.equals(response.path("lead_id").textValue())
                    || !response.path("probability").isNumber()
                    || !response.path("level").isTextual() || !response.path("model_version").isTextual()) {
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            JsonNode probNode = response.get("probability");
            double probDouble = probNode.doubleValue();
            if (!Double.isFinite(probDouble) || probDouble < 0.0 || probDouble > 1.0) {
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            BigDecimal probability;
            try {
                probability = probNode.decimalValue();
            } catch (ArithmeticException | NumberFormatException failure) {
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            String version = response.get("model_version").textValue();
            if (probability.signum() < 0 || probability.compareTo(BigDecimal.ONE) > 0
                    || version.isBlank() || version.length() > 120 || version.chars().anyMatch(Character::isISOControl)) {
                return LeadScoringResult.unscored(INVALID_RESPONSE);
            }
            AiClassification level;
            try { level = AiClassification.valueOf(response.get("level").textValue()); }
            catch (IllegalArgumentException failure) { return LeadScoringResult.unscored(INVALID_RESPONSE); }
            return new LeadScoringResult(SCORED, probability.movePointRight(2).setScale(2, RoundingMode.HALF_UP), level, version);
        } catch (RestClientResponseException failure) {
            int status = failure.getStatusCode().value();
            return LeadScoringResult.unscored((status == 400 || status == 422) ? UNSUPPORTED_INPUT : UNAVAILABLE);
        } catch (RestClientException failure) {
            return LeadScoringResult.unscored(UNAVAILABLE);
        }
    }
}
