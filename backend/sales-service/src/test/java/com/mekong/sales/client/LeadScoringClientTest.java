package com.mekong.sales.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.entity.LeadSource;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestClient;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static com.mekong.sales.client.LeadScoringResult.Status.*;

class LeadScoringClientTest {
    private MockRestServiceServer server;
    private LeadScoringClient client;
    private final BigDecimal min = new BigDecimal("500000000.00"), max = new BigDecimal("1000000000.00");
    @BeforeEach void setup() {
        var builder = RestClient.builder().baseUrl("http://ai.example");
        server = MockRestServiceServer.bindTo(builder).build();
        client = new LeadScoringClient(builder.build(), true, List.of(1, 2, 3));
    }
    @Test void callsCanonicalEndpointWithNewLeadFeaturesAndConvertsProbabilityToScore() throws Exception {
        server.expect(requestTo("http://ai.example/api/ai/lead-score")).andExpect(method(org.springframework.http.HttpMethod.POST))
                .andExpect(jsonPath("$.source").value("WEBSITE"))
                .andExpect(jsonPath("$.interested_model_id").value("1"))
                .andExpect(jsonPath("$.budget_min").value(500000000.00))
                .andExpect(jsonPath("$.budget_max").value(1000000000.00))
                .andExpect(jsonPath("$.has_test_drive").value(0))
                .andExpect(jsonPath("$.has_quotation").value(0))
                .andExpect(jsonPath("$.days_since_last_contact").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.lead_age_days").value(0))
                .andExpect(jsonPath("$.days_to_next_follow_up").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.budget_ratio").doesNotExist())
                .andExpect(jsonPath("$.lead_status").doesNotExist())
                .andExpect(jsonPath("$.ai_score").doesNotExist())
                .andExpect(jsonPath("$.ai_classification").doesNotExist())
                .andExpect(jsonPath("$.is_recent_contact").doesNotExist())
                .andExpect(jsonPath("$.is_follow_up_soon").doesNotExist())
                .andExpect(jsonPath("$.contactPhone").doesNotExist())
                .andRespond(request -> {
                    String json = ((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsString();
                    var id = new ObjectMapper().readTree(json).get("lead_id").asText();
                    return withSuccess("{\"lead_id\":\"" + id + "\",\"probability\":0.8123,\"level\":\"HOT\",\"model_version\":\"rf-clean-v2\"}", MediaType.APPLICATION_JSON).createResponse(request);
                });
        var result = client.scoreNew(LeadSource.WEB_PORTAL, 1, min, max);
        assertThat(result.status()).isEqualTo(SCORED);
        assertThat(result.score()).isEqualByComparingTo("81.23");
        assertThat(result.temperature().name()).isEqualTo("HOT");
        assertThat(result.modelVersion()).isEqualTo("rf-clean-v2");
        server.verify();
    }

    @Test void sendsRawFacebookSourceAndAllowsMissingBudgetBoundsWhileRejectingNegativeOrInverted() throws Exception {
        // 1. Raw FACEBOOK + missing budget_min
        server.expect(requestTo("http://ai.example/api/ai/lead-score")).andExpect(method(org.springframework.http.HttpMethod.POST))
                .andExpect(jsonPath("$.source").value("FACEBOOK"))
                .andExpect(jsonPath("$.budget_min").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.budget_max").value(1000000000.00))
                .andExpect(jsonPath("$.budget_ratio").doesNotExist())
                .andRespond(request -> {
                    String json = ((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsString();
                    var id = new ObjectMapper().readTree(json).get("lead_id").asText();
                    return withSuccess("{\"lead_id\":\"" + id + "\",\"probability\":0.55,\"level\":\"WARM\",\"model_version\":\"rf-clean-v2\"}", MediaType.APPLICATION_JSON).createResponse(request);
                });
        assertThat(client.scoreNew(LeadSource.FACEBOOK, 1, null, max).status()).isEqualTo(SCORED);
        server.verify();

        // 2. Missing budget_max
        setup();
        server.expect(requestTo("http://ai.example/api/ai/lead-score"))
                .andExpect(jsonPath("$.budget_min").value(500000000.00))
                .andExpect(jsonPath("$.budget_max").value(org.hamcrest.Matchers.nullValue()))
                .andRespond(request -> {
                    String json = ((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsString();
                    var id = new ObjectMapper().readTree(json).get("lead_id").asText();
                    return withSuccess("{\"lead_id\":\"" + id + "\",\"probability\":0.60,\"level\":\"WARM\",\"model_version\":\"rf-clean-v2\"}", MediaType.APPLICATION_JSON).createResponse(request);
                });
        assertThat(client.scoreNew(LeadSource.EVENT, 1, min, null).status()).isEqualTo(SCORED);
        server.verify();

        // 3. Missing both budget_min and budget_max
        setup();
        server.expect(requestTo("http://ai.example/api/ai/lead-score"))
                .andExpect(jsonPath("$.budget_min").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.budget_max").value(org.hamcrest.Matchers.nullValue()))
                .andRespond(request -> {
                    String json = ((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsString();
                    var id = new ObjectMapper().readTree(json).get("lead_id").asText();
                    return withSuccess("{\"lead_id\":\"" + id + "\",\"probability\":0.30,\"level\":\"COLD\",\"model_version\":\"rf-clean-v2\"}", MediaType.APPLICATION_JSON).createResponse(request);
                });
        assertThat(client.scoreNew(LeadSource.EVENT, 1, null, null).status()).isEqualTo(SCORED);
        server.verify();

        // 4. Negative budget_min, negative budget_max, or min > max -> UNSUPPORTED_INPUT without HTTP
        setup();
        assertThat(client.scoreNew(LeadSource.EVENT, 1, new BigDecimal("-1"), null).status()).isEqualTo(UNSUPPORTED_INPUT);
        assertThat(client.scoreNew(LeadSource.EVENT, 1, null, new BigDecimal("-1")).status()).isEqualTo(UNSUPPORTED_INPUT);
        assertThat(client.scoreNew(LeadSource.EVENT, 1, max, min).status()).isEqualTo(UNSUPPORTED_INPUT);
        server.verify();
    }
    @ParameterizedTest
    @ValueSource(ints = {0, 9, 99})
    void unsupportedCatalogModelsDoNotSendHttpOrInventScores(int modelId) {
        var result = client.scoreNew(LeadSource.EVENT, modelId, min, max);

        assertThat(result.status()).isEqualTo(UNSUPPORTED_INPUT);
        assertThat(result.score()).isNull();
        assertThat(result.temperature()).isNull();
        assertThat(result.modelVersion()).isNull();
        // No expectations: any HTTP request is a failure, including remapping to supported models.
        server.verify();
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3, 4, 5, 6, 7, 8})
    void expandedCapabilityForwardsOriginalModelIdToMockUpstream(int modelId) {
        // Contract readiness only: this mock does not claim the deployed AI model supports these IDs.
        var builder = RestClient.builder().baseUrl("http://expanded-ai.example");
        var expandedServer = MockRestServiceServer.bindTo(builder).build();
        var expandedClient = new LeadScoringClient(builder.build(), true, List.of(1, 2, 3, 4, 5, 6, 7, 8));
        expandedServer.expect(requestTo("http://expanded-ai.example/api/ai/lead-score"))
                .andExpect(method(org.springframework.http.HttpMethod.POST))
                .andExpect(jsonPath("$.interested_model_id").value(Integer.toString(modelId)))
                .andRespond(request -> {
                    String body = ((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsString();
                    String correlationId = new ObjectMapper().readTree(body).get("lead_id").asText();
                    assertThat(java.util.UUID.fromString(correlationId)).isNotNull();
                    return withSuccess("{\"lead_id\":\"" + correlationId
                            + "\",\"probability\":0.645678,\"level\":\"WARM\",\"model_version\":\"mock-expanded-v2\"}",
                            MediaType.APPLICATION_JSON).createResponse(request);
                });

        var result = expandedClient.scoreNew(LeadSource.EVENT, modelId, min, max);

        assertThat(result.status()).isEqualTo(SCORED);
        assertThat(result.score()).isEqualByComparingTo("64.57");
        assertThat(result.temperature().name()).isEqualTo("WARM");
        assertThat(result.modelVersion()).isEqualTo("mock-expanded-v2");
        expandedServer.verify();
        server.verify();
    }
    @Test void disabledDoesNotSendARequest() {
        var http = mock(RestClient.class);
        assertThat(new LeadScoringClient(http, false, List.of(1)).scoreNew(LeadSource.EVENT, 1, min, max).status()).isEqualTo(DISABLED);
        verifyNoInteractions(http);
    }
    @Test void rejectsResponseForAnotherCorrelationId() {
        server.expect(anything()).andRespond(withSuccess("{\"lead_id\":\"other\",\"probability\":0.9,\"level\":\"HOT\",\"model_version\":\"v1\"}", MediaType.APPLICATION_JSON));
        assertThat(client.scoreNew(LeadSource.EVENT, 1, min, max).status()).isEqualTo(INVALID_RESPONSE);
        server.verify();
    }
    @Test void upstreamFailureIsReportedWithoutRetry() {
        server.expect(anything()).andRespond(withServerError());
        var result = client.scoreNew(LeadSource.HOTLINE, 1, min, max);
        assertThat(result.status()).isEqualTo(UNAVAILABLE);
        assertThat(result.score()).isNull();
        server.verify();
    }
    @Test void refusesNetworkCallsInsideAnyDatabaseTransaction() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try { assertThatThrownBy(() -> client.scoreNew(LeadSource.EVENT, 1, min, max)).isInstanceOf(IllegalStateException.class); }
        finally { TransactionSynchronizationManager.clear(); }
        server.verify();
    }

    @Test void timeoutReturnsUnavailableWithoutRetry() {
        server.expect(anything()).andRespond(request -> {
            throw new java.net.SocketTimeoutException("Read timed out");
        });
        var result = client.scoreNew(LeadSource.SHOWROOM_DIRECT, 2, min, max);
        assertThat(result.status()).isEqualTo(UNAVAILABLE);
        assertThat(result.score()).isNull();
        server.verify();
    }

    @Test void redirectIsNotFollowedAndNeverScored() {
        server.expect(anything()).andRespond(withStatus(org.springframework.http.HttpStatus.FOUND)
                .location(java.net.URI.create("http://other.example/evil"))
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"lead_id\":\"x\",\"probability\":0.9,\"level\":\"HOT\",\"model_version\":\"v1\"}"));
        var result = client.scoreNew(LeadSource.EVENT, 1, min, max);
        assertThat(result.status()).isEqualTo(INVALID_RESPONSE);
        assertThat(result.score()).isNull();
        server.verify();
    }

    @Test void rejectsOutOfRangeAndMalformedResponses() {
        String[] badBodies = {
                "",
                "{not-json",
                "{\"lead_id\":\"%s\",\"probability\":1e1000000,\"level\":\"HOT\",\"model_version\":\"v1\"}",
                "{\"lead_id\":\"%s\",\"probability\":1.01,\"level\":\"HOT\",\"model_version\":\"v1\"}",
                "{\"lead_id\":\"%s\",\"probability\":-0.01,\"level\":\"HOT\",\"model_version\":\"v1\"}",
                "{\"lead_id\":\"%s\",\"probability\":\"NaN\",\"level\":\"HOT\",\"model_version\":\"v1\"}",
                "{\"lead_id\":\"%s\",\"probability\":0.5,\"level\":\"SUPER_HOT\",\"model_version\":\"v1\"}",
                "{\"lead_id\":\"%s\",\"probability\":0.5,\"level\":\"HOT\",\"model_version\":\"   \"}",
                "{\"lead_id\":\"%s\",\"probability\":0.5,\"level\":\"HOT\",\"model_version\":\"v1\\n\"}"
        };
        for (String template : badBodies) {
            setup();
            server.expect(anything()).andRespond(request -> {
                String json = ((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsString();
                var id = new ObjectMapper().readTree(json).get("lead_id").asText();
                String body = template.contains("%s") ? String.format(template, id) : template;
                return withSuccess(body, MediaType.APPLICATION_JSON).createResponse(request);
            });
            assertThat(client.scoreNew(LeadSource.FACEBOOK, 3, min, max).status()).isEqualTo(INVALID_RESPONSE);
            server.verify();
        }
    }

    @Test void classifiesHttpInputErrorsDifferentlyFromAuthRateLimitAndUpstreamErrors() {
        for (var status : new org.springframework.http.HttpStatus[]{
                org.springframework.http.HttpStatus.BAD_REQUEST,
                org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY
        }) {
            setup();
            server.expect(anything()).andRespond(withStatus(status));
            assertThat(client.scoreNew(LeadSource.EVENT, 1, min, max).status()).isEqualTo(UNSUPPORTED_INPUT);
            server.verify();
        }
        for (var status : new org.springframework.http.HttpStatus[]{
                org.springframework.http.HttpStatus.UNAUTHORIZED,
                org.springframework.http.HttpStatus.FORBIDDEN,
                org.springframework.http.HttpStatus.TOO_MANY_REQUESTS,
                org.springframework.http.HttpStatus.BAD_GATEWAY,
                org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE
        }) {
            setup();
            server.expect(anything()).andRespond(withStatus(status));
            assertThat(client.scoreNew(LeadSource.EVENT, 1, min, max).status()).isEqualTo(UNAVAILABLE);
            server.verify();
        }
    }

    @Test void handlesNullInputsAndInvertedBudgetWithoutThrowing() {
        assertThat(client.scoreNew(LeadSource.EVENT, null, min, max).status()).isEqualTo(INSUFFICIENT_DATA);
        assertThat(client.scoreNew(null, 1, min, max).status()).isEqualTo(INSUFFICIENT_DATA);
        assertThat(client.scoreNew(LeadSource.EVENT, 1, max, min).status()).isEqualTo(UNSUPPORTED_INPUT);
        server.verify();
    }

    @Test void logsStructuredErrorCategoriesWithoutLeakingPayloadOrResponseBody() {
        var logbackLogger = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(LeadScoringClient.class);
        var appender = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
        appender.start();
        logbackLogger.addAppender(appender);
        try {
            // 1. Timeout
            setup();
            server.expect(anything()).andRespond(req -> {
                throw new java.net.SocketTimeoutException("Read timed out SECRET_URL_OR_TOKEN");
            });
            assertThat(client.scoreNew(LeadSource.SHOWROOM_DIRECT, 2, min, max).status()).isEqualTo(UNAVAILABLE);
            server.verify();

            // 2. Connection error
            setup();
            server.expect(anything()).andRespond(req -> {
                throw new java.net.ConnectException("Connection refused SECRET_HOST");
            });
            assertThat(client.scoreNew(LeadSource.SHOWROOM_DIRECT, 2, min, max).status()).isEqualTo(UNAVAILABLE);
            server.verify();

            // 3. HTTP 422
            setup();
            server.expect(anything()).andRespond(withStatus(org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body("{\"detail\":\"SECRET_UPSTREAM_BODY\"}"));
            assertThat(client.scoreNew(LeadSource.EVENT, 1, min, max).status()).isEqualTo(UNSUPPORTED_INPUT);
            server.verify();

            // 4. HTTP 503
            setup();
            server.expect(anything()).andRespond(withStatus(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body("{\"detail\":\"SECRET_5XX_BODY\"}"));
            assertThat(client.scoreNew(LeadSource.EVENT, 1, min, max).status()).isEqualTo(UNAVAILABLE);
            server.verify();

            // 5. Invalid response (malformed JSON)
            setup();
            server.expect(anything()).andRespond(withSuccess("SECRET_MALFORMED_BODY", MediaType.APPLICATION_JSON));
            assertThat(client.scoreNew(LeadSource.EVENT, 1, min, max).status()).isEqualTo(INVALID_RESPONSE);
            server.verify();

            List<String> messages = appender.list.stream()
                    .map(ch.qos.logback.classic.spi.ILoggingEvent::getFormattedMessage)
                    .toList();
            assertThat(messages).hasSize(5);
            assertThat(messages.get(0)).contains("errorType=TIMEOUT", "httpStatus=N/A", "correlationId=", "elapsedMs=");
            assertThat(messages.get(1)).contains("errorType=CONNECTION_ERROR", "httpStatus=N/A", "correlationId=", "elapsedMs=");
            assertThat(messages.get(2)).contains("errorType=HTTP_CLIENT_REJECTED", "httpStatus=422", "correlationId=", "elapsedMs=");
            assertThat(messages.get(3)).contains("errorType=HTTP_5XX", "httpStatus=503", "correlationId=", "elapsedMs=");
            assertThat(messages.get(4)).contains("errorType=MALFORMED_JSON", "httpStatus=200", "correlationId=", "elapsedMs=");

            for (String msg : messages) {
                assertThat(msg)
                        .doesNotContain("500000000")
                        .doesNotContain("budget_min")
                        .doesNotContain("SECRET_URL_OR_TOKEN")
                        .doesNotContain("SECRET_HOST")
                        .doesNotContain("SECRET_UPSTREAM_BODY")
                        .doesNotContain("SECRET_5XX_BODY")
                        .doesNotContain("SECRET_MALFORMED_BODY");
            }
        } finally {
            logbackLogger.detachAppender(appender);
        }
    }

    @Test void attachesInternalApiKeyHeaderWhenConfiguredAndOmitsWhenBlank() throws Exception {
        var authBuilder = RestClient.builder().baseUrl("http://ai.example");
        var authServer = MockRestServiceServer.bindTo(authBuilder).build();
        var authClient = new LeadScoringClient(authBuilder.build(), true, List.of(1, 2, 3), "dummy-internal-key");

        authServer.expect(requestTo("http://ai.example/api/ai/lead-score"))
                .andExpect(method(org.springframework.http.HttpMethod.POST))
                .andExpect(header(LeadScoringClient.INTERNAL_API_KEY_HEADER, "dummy-internal-key"))
                .andRespond(request -> {
                    String json = ((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsString();
                    var id = new ObjectMapper().readTree(json).get("lead_id").asText();
                    return withSuccess("{\"lead_id\":\"" + id + "\",\"probability\":0.75,\"level\":\"HOT\",\"model_version\":\"rf-clean-v2\"}",
                            MediaType.APPLICATION_JSON).createResponse(request);
                });

        var result = authClient.scoreNew(LeadSource.WEBSITE, 1, min, max);
        assertThat(result.status()).isEqualTo(SCORED);
        assertThat(result.score()).isEqualByComparingTo("75.00");
        authServer.verify();

        // Blank key omits the header completely.
        server.expect(requestTo("http://ai.example/api/ai/lead-score"))
                .andExpect(headerDoesNotExist(LeadScoringClient.INTERNAL_API_KEY_HEADER))
                .andRespond(request -> {
                    String json = ((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsString();
                    var id = new ObjectMapper().readTree(json).get("lead_id").asText();
                    return withSuccess("{\"lead_id\":\"" + id + "\",\"probability\":0.45,\"level\":\"WARM\",\"model_version\":\"rf-clean-v2\"}",
                            MediaType.APPLICATION_JSON).createResponse(request);
                });
        assertThat(client.scoreNew(LeadSource.WEBSITE, 1, min, max).status()).isEqualTo(SCORED);
        server.verify();
    }

    @Test void explainLeadParsesFactorsSendsApiKeyAndEnforcesGuards() throws Exception {
        var leadId = java.util.UUID.randomUUID();
        var input = new LeadScoringClient.LeadScoringInput(
                leadId, LeadSource.SHOWROOM, 2, min, max, 1L, 5L, 2L, true, true);

        var explainBuilder = RestClient.builder().baseUrl("http://ai.example");
        var explainServer = MockRestServiceServer.bindTo(explainBuilder).build();
        var explainClient = new LeadScoringClient(explainBuilder.build(), true, List.of(1, 2, 3), "dummy-internal-key");

        explainServer.expect(requestTo("http://ai.example/api/ai/lead-score/explain?top_k=3"))
                .andExpect(method(org.springframework.http.HttpMethod.POST))
                .andExpect(header(LeadScoringClient.INTERNAL_API_KEY_HEADER, "dummy-internal-key"))
                .andExpect(jsonPath("$.lead_id").value(leadId.toString()))
                .andExpect(jsonPath("$.source").value("SHOWROOM"))
                .andExpect(jsonPath("$.has_test_drive").value(1))
                .andRespond(withSuccess(
                        "{\"lead_id\":\"" + leadId + "\",\"probability\":0.8123,\"level\":\"HOT\",\"model_version\":\"rf-clean-v2\","
                                + "\"base_probability\":0.42,\"top_factors\":["
                                + "{\"feature\":\"has_test_drive\",\"label\":\"Da lai thu\",\"impact\":0.21,\"direction\":\"positive\"},"
                                + "{\"feature\":\"has_quotation\",\"label\":\"Da co bao gia\",\"impact\":0.14,\"direction\":\"positive\"}"
                                + "]}",
                        MediaType.APPLICATION_JSON));

        var explanation = explainClient.explainLead(input, 3);
        assertThat(explanation.status()).isEqualTo(SCORED);
        assertThat(explanation.score()).isEqualByComparingTo("81.23");
        assertThat(explanation.temperature().name()).isEqualTo("HOT");
        assertThat(explanation.modelVersion()).isEqualTo("rf-clean-v2");
        assertThat(explanation.baseProbability()).isEqualByComparingTo("0.42");
        assertThat(explanation.topFactors()).hasSize(2);
        assertThat(explanation.topFactors().get(0).feature()).isEqualTo("has_test_drive");
        assertThat(explanation.topFactors().get(0).direction()).isEqualTo("positive");
        explainServer.verify();

        // Invalid topK rejected without HTTP
        assertThat(explainClient.explainLead(input, 0).status()).isEqualTo(UNSUPPORTED_INPUT);
        assertThat(explainClient.explainLead(input, 9).status()).isEqualTo(UNSUPPORTED_INPUT);

        // Transaction guard enforced
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            assertThatThrownBy(() -> explainClient.explainLead(input, 5))
                    .isInstanceOf(IllegalStateException.class);
        } finally {
            TransactionSynchronizationManager.clear();
        }

        // Rejects malformed factor payload
        server.expect(requestTo("http://ai.example/api/ai/lead-score/explain?top_k=5"))
                .andRespond(withSuccess(
                        "{\"lead_id\":\"" + leadId + "\",\"probability\":0.8,\"level\":\"HOT\",\"model_version\":\"rf-clean-v2\","
                                + "\"base_probability\":0.4,\"top_factors\":[{\"feature\":\"x\",\"label\":\"X\",\"impact\":0.1,\"direction\":\"bogus\"}]}",
                        MediaType.APPLICATION_JSON));
        assertThat(client.explainLead(input, 5).status()).isEqualTo(INVALID_RESPONSE);
        server.verify();
    }
}
