package com.mekong.sales;

import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.config.VehicleClientConfig;
import com.mekong.sales.controller.VehicleCatalogController;
import com.mekong.sales.dto.response.VehicleCatalogModelResponse;
import com.mekong.sales.dto.response.VehicleCatalogVariantResponse;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import org.junit.jupiter.api.Test;

class VehicleCatalogControllerTest {
    private final VehicleClient vehicleClient = mock(VehicleClient.class);
    private final VehicleCatalogController controller = new VehicleCatalogController(vehicleClient);

    @Test
    void returnsModelsFromTheVehicleCatalogClient() {
        var model = new VehicleCatalogModelResponse(4, "CAMRY", "Toyota Camry", "SEDAN", "Toyota");
        when(vehicleClient.listModels()).thenReturn(List.of(model));

        assertThat(controller.listModels().data()).containsExactly(model);
        verify(vehicleClient).listModels();
    }

    @Test
    void returnsVariantsForTheSelectedModel() {
        var variant = new VehicleCatalogVariantResponse(13, 4, "Camry HEV Luxury", new BigDecimal("1542000000"));
        when(vehicleClient.listVariantsByModelId(4)).thenReturn(List.of(variant));

        assertThat(controller.listVariants(4).data()).containsExactly(variant);
        verify(vehicleClient).listVariantsByModelId(4);
    }

    @Test
    void doesNotRegisterVehicleCatalogOutsideDevProfileEvenWhenEnabled() {
        new ApplicationContextRunner()
                .withUserConfiguration(VehicleClientConfig.class, VehicleCatalogController.class)
                .withPropertyValues(
                        "spring.profiles.active=stage",
                        "sales.vehicle.dev-jdbc-enabled=true")
                .run(context -> assertThat(context).doesNotHaveBean(VehicleCatalogController.class));
    }
}
