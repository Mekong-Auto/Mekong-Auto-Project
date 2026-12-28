package com.mekong.sales.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.sales.client.RestWorkshopPreDeliveryClient;
import com.mekong.sales.client.UnavailableWorkshopPreDeliveryClient;
import com.mekong.sales.client.WorkshopCancelAccessoryPayload;
import com.mekong.sales.client.WorkshopPreDeliveryClient;
import com.mekong.sales.client.WorkshopPutAccessoryPayload;
import com.mekong.sales.exception.PreDeliveryAccessoryException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.http.HttpMessageConvertersAutoConfiguration;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.boot.autoconfigure.web.client.RestClientAutoConfiguration;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.web.client.RestClient;

class WorkshopPreDeliveryClientConfigTest {

    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(
                    JacksonAutoConfiguration.class,
                    HttpMessageConvertersAutoConfiguration.class,
                    RestClientAutoConfiguration.class))
            .withUserConfiguration(WorkshopPreDeliveryClientConfig.class);

    @Test
    void bindsDefaultDisabledPropertiesViaBinderAndApplicationContextRunner() {
        var env = new MockEnvironment();
        var bound = Binder.get(env)
                .bind("sales.workshop", WorkshopPreDeliveryProperties.class)
                .orElse(new WorkshopPreDeliveryProperties(false, "", null, null));
        assertThat(bound.preDeliveryEnabled()).isFalse();
        assertThat(bound.effectiveConnectTimeoutMs()).isEqualTo(2000);
        assertThat(bound.effectiveReadTimeoutMs()).isEqualTo(10000);

        contextRunner.run(context -> {
            assertThat(context).hasSingleBean(WorkshopPreDeliveryClient.class);
            WorkshopPreDeliveryClient client = context.getBean(WorkshopPreDeliveryClient.class);
            assertThat(client).isInstanceOf(UnavailableWorkshopPreDeliveryClient.class);
            assertThat(context.getBean(WorkshopPreDeliveryProperties.class).effectiveReadTimeoutMs())
                    .isEqualTo(10000);

            UUID id = UUID.randomUUID();
            UUID opId = UUID.randomUUID();
            var putPayload = new WorkshopPutAccessoryPayload(
                    1, id, id, id, "RL4BZ3CDX00000001", 1, 1, null,
                    "PLHD-1", Map.of(), "sha256:abc", List.of());

            assertThatThrownBy(() -> client.putRequest(id, opId, putPayload))
                    .isInstanceOf(PreDeliveryAccessoryException.class)
                    .satisfies(ex -> {
                        var pde = (PreDeliveryAccessoryException) ex;
                        assertThat(pde.getStatus()).isEqualTo(503);
                        assertThat(pde.getCode()).isEqualTo("WORKSHOP_SERVICE_UNAVAILABLE");
                    });

            assertThatThrownBy(() -> client.getSummary(id))
                    .isInstanceOf(PreDeliveryAccessoryException.class)
                    .satisfies(ex -> {
                        var pde = (PreDeliveryAccessoryException) ex;
                        assertThat(pde.getStatus()).isEqualTo(503);
                        assertThat(pde.getCode()).isEqualTo("WORKSHOP_SERVICE_UNAVAILABLE");
                    });

            assertThatThrownBy(() -> client.requestCancel(id, opId, new WorkshopCancelAccessoryPayload(1, "cancel")))
                    .isInstanceOf(PreDeliveryAccessoryException.class)
                    .satisfies(ex -> {
                        var pde = (PreDeliveryAccessoryException) ex;
                        assertThat(pde.getStatus()).isEqualTo(503);
                        assertThat(pde.getCode()).isEqualTo("WORKSHOP_SERVICE_UNAVAILABLE");
                    });
        });
    }

    @Test
    void bindsEnabledPropertiesViaApplicationContextRunner() {
        contextRunner
                .withPropertyValues(
                        "sales.workshop.pre-delivery-enabled=true",
                        "sales.workshop.base-url=http://127.0.0.1:8083",
                        "sales.workshop.connect-timeout-ms=1000",
                        "sales.workshop.read-timeout-ms=2500")
                .run(context -> {
                    assertThat(context).hasSingleBean(WorkshopPreDeliveryClient.class);
                    assertThat(context.getBean(WorkshopPreDeliveryClient.class))
                            .isInstanceOf(RestWorkshopPreDeliveryClient.class);
                    WorkshopPreDeliveryProperties props = context.getBean(WorkshopPreDeliveryProperties.class);
                    assertThat(props.preDeliveryEnabled()).isTrue();
                    assertThat(props.baseUrl()).isEqualTo("http://127.0.0.1:8083");
                    assertThat(props.effectiveConnectTimeoutMs()).isEqualTo(1000);
                    assertThat(props.effectiveReadTimeoutMs()).isEqualTo(2500);
                });
    }

    @Test
    void rejectsEnabledContextWhenBaseUrlOrTimeoutsInvalid() {
        contextRunner
                .withPropertyValues(
                        "sales.workshop.pre-delivery-enabled=true",
                        "sales.workshop.base-url=")
                .run(context -> assertThat(context).hasFailed());

        contextRunner
                .withPropertyValues(
                        "sales.workshop.pre-delivery-enabled=true",
                        "sales.workshop.base-url=ftp://workshop:8083")
                .run(context -> assertThat(context).hasFailed());

        contextRunner
                .withPropertyValues(
                        "sales.workshop.pre-delivery-enabled=true",
                        "sales.workshop.base-url=http://workshop:8083",
                        "sales.workshop.connect-timeout-ms=0")
                .run(context -> assertThat(context).hasFailed());

        contextRunner
                .withPropertyValues(
                        "sales.workshop.pre-delivery-enabled=true",
                        "sales.workshop.base-url=http://workshop:8083",
                        "sales.workshop.read-timeout-ms=0")
                .run(context -> assertThat(context).hasFailed());

        contextRunner
                .withPropertyValues(
                        "sales.workshop.pre-delivery-enabled=true",
                        "sales.workshop.base-url=http://workshop:8083",
                        "sales.workshop.read-timeout-ms=15001")
                .run(context -> assertThat(context).hasFailed());

        contextRunner
                .withPropertyValues(
                        "sales.workshop.pre-delivery-enabled=true",
                        "sales.workshop.base-url=http://workshop:8083",
                        "sales.workshop.read-timeout-ms=1",
                        "sales.workshop.connect-timeout-ms=1")
                .run(context -> assertThat(context).hasNotFailed());

        contextRunner
                .withPropertyValues(
                        "sales.workshop.pre-delivery-enabled=true",
                        "sales.workshop.base-url=http://workshop:8083",
                        "sales.workshop.read-timeout-ms=15000")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context.getBean(WorkshopPreDeliveryProperties.class).effectiveReadTimeoutMs())
                            .isEqualTo(15000);
                });

        // Direct validation check for path rejection
        var config = new WorkshopPreDeliveryClientConfig();
        assertThatThrownBy(() -> config.workshopPreDeliveryClient(
                new WorkshopPreDeliveryProperties(true, "http://workshop:8083/extra", 2000, 5000),
                RestClient.builder(),
                objectMapper))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
