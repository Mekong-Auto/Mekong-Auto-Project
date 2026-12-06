package com.mekong.sales.config;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import static org.assertj.core.api.Assertions.*;

class LeadScoringConfigTest {
    private final LeadScoringConfig config = new LeadScoringConfig();

    @Test void acceptsValidHttpAndHttpsOriginsAndTimeouts() {
        assertThat(config.leadScoringClient(RestClient.builder(), true, "http://ai-service:8000", 500, 1500, List.of(1, 2, 3))).isNotNull();
        assertThat(config.leadScoringClient(RestClient.builder(), false, "https://ai.example.com/", 1, 5000, List.of(1))).isNotNull();
    }

    @Test void rejectsNonOriginBaseUrlsAndInvalidTimeouts() {
        for (String badUrl : new String[]{
                null,
                "",
                "   ",
                "ftp://ai.example.com",
                "http://user:pass@ai.example.com",
                "http://ai.example.com/api",
                "http://ai.example.com?x=1",
                "http://ai.example.com#frag",
                "/relative"
        }) {
            assertThatThrownBy(() -> config.leadScoringClient(RestClient.builder(), true, badUrl, 500, 1500, List.of(1)))
                    .isInstanceOf(IllegalArgumentException.class);
        }
        assertThatThrownBy(() -> config.leadScoringClient(RestClient.builder(), true, "http://ai:8000", 0, 1500, List.of(1)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> config.leadScoringClient(RestClient.builder(), true, "http://ai:8000", 5001, 1500, List.of(1)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> config.leadScoringClient(RestClient.builder(), true, "http://ai:8000", 500, 0, List.of(1)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> config.leadScoringClient(RestClient.builder(), true, "http://ai:8000", 500, 5001, List.of(1)))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
