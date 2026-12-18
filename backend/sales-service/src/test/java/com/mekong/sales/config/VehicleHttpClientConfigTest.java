package com.mekong.sales.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.mekong.sales.client.RestVehicleClient;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.controller.VehicleCatalogController;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.http.HttpMessageConvertersAutoConfiguration;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.boot.autoconfigure.web.client.RestClientAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class VehicleHttpClientConfigTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(
                    JacksonAutoConfiguration.class,
                    HttpMessageConvertersAutoConfiguration.class,
                    RestClientAutoConfiguration.class))
            .withUserConfiguration(VehicleHttpClientConfig.class, VehicleCatalogController.class);

    @Test
    void registersRestVehicleClientAndCatalogControllerWhenHttpEnabled() {
        contextRunner
                .withPropertyValues(
                        "sales.vehicle.http.enabled=true",
                        "sales.vehicle.http.base-url=http://127.0.0.1:8083",
                        "sales.vehicle.http.connect-timeout-ms=1000",
                        "sales.vehicle.http.read-timeout-ms=2000")
                .run(context -> {
                    assertThat(context).hasSingleBean(VehicleClient.class);
                    assertThat(context.getBean(VehicleClient.class)).isInstanceOf(RestVehicleClient.class);
                    assertThat(context).hasSingleBean(VehicleCatalogController.class);
                });
    }

    @Test
    void rejectsBothDevJdbcAndHttpEnabledAtSameTime() {
        contextRunner
                .withPropertyValues(
                        "sales.vehicle.dev-jdbc-enabled=true",
                        "sales.vehicle.http.enabled=true",
                        "sales.vehicle.http.base-url=http://127.0.0.1:8083")
                .run(context -> assertThat(context).hasFailed());
    }
}
