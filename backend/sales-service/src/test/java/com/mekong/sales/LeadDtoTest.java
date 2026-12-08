package com.mekong.sales;

import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.mapper.LeadMapper;
import jakarta.validation.Validation;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class LeadDtoTest {
    @Test void aiSortUsesEntityNameAndStableIdTieBreak() {
        for (String direction : new String[]{"asc", "desc"}) {
            var request = new LeadListRequest(); request.setSort("aiScore,"+direction);
            assertThat(request.pageable().getSort().getOrderFor("aiScore").getDirection().name()).isEqualTo(direction.toUpperCase());
            assertThat(request.pageable().getSort().getOrderFor("leadId").isAscending()).isTrue();
        }
    }
    private final com.fasterxml.jackson.databind.ObjectMapper json = JsonMapper.builder().findAndAddModules()
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS).build();
    @Test void patchDistinguishesAbsentAndNullAndConvertsOffset() throws Exception {
        var request = json.readValue("{\"lastContactDate\":null,\"nextFollowUpDate\":\"2026-11-21T09:00:00+07:00\"}", PatchLeadRequest.class);
        assertThat(request.hasField("lastContactDate")).isTrue(); assertThat(request.getLastContactDate()).isNull();
        assertThat(request.hasField("source")).isFalse();
        assertThat(request.getNextFollowUpDate()).isEqualTo(OffsetDateTime.parse("2026-11-21T02:00:00Z"));
        assertThatThrownBy(() -> json.readValue("{\"lastContactDate\":\"2026-11-21T09:00:00\"}", PatchLeadRequest.class))
                .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
    }
    @Test void readonlyAndUnknownFieldsAreRejected() {
        for (String field : new String[]{"id", "leadId", "leadCode", "status", "score", "temperature", "aiScore", "aiClassification", "createdAt", "updatedAt", "fullName"}) {
            assertThatThrownBy(() -> json.readValue("{\""+field+"\":null}", CreateLeadRequest.class))
                    .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        }
        assertThatThrownBy(() -> json.readValue("{\"leadCode\":\"LEAD-2026-9999\"}", CreateLeadRequest.class))
                .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        for (String field : new String[]{"customerId", "assignedSalesStaffId", "leadCode", "status", "aiScore", "createdAt"}) {
            assertThatThrownBy(() -> json.readValue("{\""+field+"\":null}", PatchLeadRequest.class))
                    .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        }
        assertThatThrownBy(() -> json.readValue("{\"leadCode\":\"LEAD-2026-9999\"}", PatchLeadRequest.class))
                .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        assertThatThrownBy(() -> json.readValue("{\"customerId\":\"1-1-1-1-1\"}", CreateLeadRequest.class))
                .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
    }
    @Test void legacyCustomerIdReplacesStandaloneContactRequirements() throws Exception {
        var request = json.readValue("{\"customerId\":\"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb\","
                + "\"interestedModelId\":1,\"source\":\"EVENT\"}", CreateLeadRequest.class);
        assertThat(request.getCustomerId()).isEqualTo(java.util.UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"));
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            assertThat(factory.getValidator().validate(request))
                    .noneMatch(violation -> violation.getPropertyPath().toString().equals("contactPresent"));
        }
    }
    @Test void scoreRespectsDatabaseRangeAndPrecision() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator(); var lead = new Lead();
            for (String value : new String[]{"0.00", "100.00", "99.99"}) {
                lead.setAiScore(new BigDecimal(value)); assertThat(validator.validate(lead)).isEmpty();
            }
            for (String value : new String[]{"-0.01", "100.01", "1.001"}) {
                lead.setAiScore(new BigDecimal(value)); assertThat(validator.validate(lead)).isNotEmpty();
            }
        }
    }
    @Test void mapperUsesScoreTemperatureAndPreservesUtcInstant() throws Exception {
        var lead = new Lead(); lead.setLeadCode("LEAD-2026-1001");
        lead.setAiScore(new BigDecimal("0.00")); lead.setAiClassification(AiClassification.COLD);
        var date = OffsetDateTime.parse("2026-11-21T09:00:00.123+07:00");
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "createdAt", date);
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "updatedAt", date);
        var response = json.readTree(json.writeValueAsString(new LeadMapper().response(lead, null)));
        assertThat(response.get("leadCode").asText()).isEqualTo("LEAD-2026-1001");
        assertThat(response.get("customer").isNull()).isTrue(); assertThat(response.get("score").decimalValue()).isEqualByComparingTo("0");
        assertThat(response.get("temperature").asText()).isEqualTo("COLD");
        assertThat(response.get("aiScoringStatus").asText()).isEqualTo("NOT_SCORED");
        assertThat(response.get("aiModelVersion").isNull()).isTrue();
        assertThat(response.get("aiScoredAt").isNull()).isTrue();
        var parsed = OffsetDateTime.parse(response.get("createdAt").asText());
        assertThat(parsed.getOffset()).isEqualTo(ZoneOffset.UTC); assertThat(parsed.toInstant()).isEqualTo(date.toInstant());
    }
    @Test void leadPagingStartsAtOneAndSortIsStable() {
        var request = new LeadListRequest(); assertThat(request.pageable().getPageNumber()).isZero();
        assertThat(request.pageable().getSort().getOrderFor("createdAt").isDescending()).isTrue();
        request.setSort("nextFollowUpDate,asc");
        assertThat(request.pageable().getSort().getOrderFor("nextFollowUpDate").isAscending()).isTrue();
        assertThat(request.pageable().getSort().getOrderFor("leadId")).isNotNull();
    }

    @Test void entityRecordsValidScoredMetadataAndPreservesExistingScoreOnFailure() {
        var scoredAt = OffsetDateTime.parse("2026-12-06T16:00:00Z");
        var lead = new Lead();
        lead.setAiScore(new BigDecimal("12.50"));
        lead.setAiClassification(AiClassification.COLD);

        lead.recordInitialScoring(new com.mekong.sales.client.LeadScoringResult(
                com.mekong.sales.client.LeadScoringResult.Status.SCORED,
                new BigDecimal("91.25"), AiClassification.HOT, "rf-2026-12"), scoredAt);
        assertThat(lead.getAiScore()).isEqualByComparingTo("91.25");
        assertThat(lead.getAiClassification()).isEqualTo(AiClassification.HOT);
        assertThat(lead.getAiScoringStatus()).isEqualTo("SCORED");
        assertThat(lead.getAiModelVersion()).isEqualTo("rf-2026-12");
        assertThat(lead.getAiScoredAt()).isEqualTo(scoredAt);

        for (var invalid : new com.mekong.sales.client.LeadScoringResult[]{
                new com.mekong.sales.client.LeadScoringResult(com.mekong.sales.client.LeadScoringResult.Status.SCORED, new BigDecimal("-0.01"), AiClassification.COLD, "v1"),
                new com.mekong.sales.client.LeadScoringResult(com.mekong.sales.client.LeadScoringResult.Status.SCORED, new BigDecimal("100.01"), AiClassification.HOT, "v1"),
                new com.mekong.sales.client.LeadScoringResult(com.mekong.sales.client.LeadScoringResult.Status.SCORED, null, AiClassification.HOT, "v1"),
                new com.mekong.sales.client.LeadScoringResult(com.mekong.sales.client.LeadScoringResult.Status.SCORED, new BigDecimal("50.00"), null, "v1"),
                new com.mekong.sales.client.LeadScoringResult(com.mekong.sales.client.LeadScoringResult.Status.SCORED, new BigDecimal("50.00"), AiClassification.WARM, "  ")
        }) {
            lead.recordInitialScoring(invalid, scoredAt.plusMinutes(1));
            assertThat(lead.getAiScore()).isEqualByComparingTo("91.25");
            assertThat(lead.getAiClassification()).isEqualTo(AiClassification.HOT);
            assertThat(lead.getAiScoringStatus()).isEqualTo("INVALID_RESPONSE");
            assertThat(lead.getAiModelVersion()).isNull();
            assertThat(lead.getAiScoredAt()).isNull();
        }

        lead.recordInitialScoring(com.mekong.sales.client.LeadScoringResult.unscored(
                com.mekong.sales.client.LeadScoringResult.Status.UNAVAILABLE), scoredAt.plusMinutes(2));
        assertThat(lead.getAiScore()).isEqualByComparingTo("91.25");
        assertThat(lead.getAiClassification()).isEqualTo(AiClassification.HOT);
        assertThat(lead.getAiScoringStatus()).isEqualTo("UNAVAILABLE");
        assertThat(lead.getAiModelVersion()).isNull();
        assertThat(lead.getAiScoredAt()).isNull();
    }
}
