package com.mekong.sales.config;

import com.mekong.sales.client.LeadScoringClient;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.annotation.UserConfigurations;
import org.springframework.boot.convert.ApplicationConversionService;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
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

    @Test void bindsDefaultSupportedModelIdsFromApplicationYml() {
        contextRunner(Map.of()).run(context -> {
            assertThat(context).hasSingleBean(LeadScoringClient.class);
            LeadScoringClient client = context.getBean(LeadScoringClient.class);
            assertThat(ReflectionTestUtils.getField(client, "enabled")).isEqualTo(false);
            assertThat(ReflectionTestUtils.getField(client, "supportedModels"))
                    .isEqualTo(Set.of(1, 2, 3, 4, 5, 6, 7, 8));
        });
    }

    @Test void bindsSupportedModelIdsFromPropertyOverride() {
        contextRunner(Map.of())
                .withPropertyValues("sales.ai-scoring.supported-model-ids=1,2,3,4,5,6,7,8")
                .run(context -> {
                    assertThat(context).hasSingleBean(LeadScoringClient.class);
                    LeadScoringClient client = context.getBean(LeadScoringClient.class);
                    assertThat(ReflectionTestUtils.getField(client, "supportedModels"))
                            .isEqualTo(Set.of(1, 2, 3, 4, 5, 6, 7, 8));
                });
    }

    @Test void bindsSupportedModelIdsFromEnvironmentPlaceholder() {
        contextRunner(Map.of("SALES_AI_SUPPORTED_MODEL_IDS", "1,2,3,4,5,6,7,8")).run(context -> {
            assertThat(context).hasSingleBean(LeadScoringClient.class);
            LeadScoringClient client = context.getBean(LeadScoringClient.class);
            assertThat(ReflectionTestUtils.getField(client, "supportedModels"))
                    .isEqualTo(Set.of(1, 2, 3, 4, 5, 6, 7, 8));
        });
    }

    @Test void bindsInternalApiKeyFromEnvironmentAndRejectsControlCharacters() {
        contextRunner(Map.of("AI_INTERNAL_API_KEY", "dummy-internal-key")).run(context -> {
            assertThat(context).hasSingleBean(LeadScoringClient.class);
            LeadScoringClient client = context.getBean(LeadScoringClient.class);
            assertThat(ReflectionTestUtils.getField(client, "internalApiKey"))
                    .isEqualTo("dummy-internal-key");
        });

        assertThatThrownBy(() -> config.leadScoringClient(
                RestClient.builder(), true, "http://ai-service:8000", 500, 1500, List.of(1), "bad\r\nkey"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private ApplicationContextRunner contextRunner(Map<String, Object> envOverrides) {
        return new ApplicationContextRunner()
                .withConfiguration(UserConfigurations.of(LeadScoringConfig.class))
                .withBean(RestClient.Builder.class, RestClient::builder)
                .withInitializer(context -> {
                    context.getBeanFactory().setConversionService(
                            ApplicationConversionService.getSharedInstance());
                    var envSource = new SystemEnvironmentPropertySource(
                            StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                            envOverrides);
                    var sources = context.getEnvironment().getPropertySources();
                    if (sources.contains(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME)) {
                        sources.replace(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME, envSource);
                    } else {
                        sources.addFirst(envSource);
                    }
                    new ConfigDataApplicationContextInitializer().initialize(context);
                });
    }
}
