package com.mekong.sales.config;

import com.mekong.sales.client.VehicleClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class TestDriveStartupGuardTest {
    @Test void testDriveCannotStartWithoutAClient() {
        @SuppressWarnings("unchecked")
        ObjectProvider<VehicleClient> provider = mock(ObjectProvider.class);
        assertThatCode(() -> new TestDriveStartupGuard(new SalesFeatureProperties(false, false, false, false, false, false, false, false, false, false, false, false), provider))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> new TestDriveStartupGuard(new SalesFeatureProperties(true, false, false, false, false, false, false, false, false, false, false, false), provider))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("require the dev Vehicle JDBC adapter");
        assertThatThrownBy(() -> new TestDriveStartupGuard(new SalesFeatureProperties(false, true, false, false, false, false, false, false, false, false, false, false), provider))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("Quotations require the dev Vehicle JDBC adapter");
        assertThatThrownBy(() -> new TestDriveStartupGuard(new SalesFeatureProperties(false, false, false, true, false, false, false, false, false, false, false, false), provider))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("VIN reservations require the dev Vehicle JDBC adapter");
        when(provider.getIfAvailable()).thenReturn(mock(VehicleClient.class));
        assertThatCode(() -> new TestDriveStartupGuard(new SalesFeatureProperties(true, false, false, false, false, false, false, false, false, false, false, false), provider))
                .doesNotThrowAnyException();
    }

    @Test void replacesOnlyTheDatabaseAndRejectsInvalidNames() {
        assertThat(VehicleClientConfig.vehicleUrl("jdbc:postgresql://localhost:5432/mekong_sales?sslmode=disable", "mekong_vehicle"))
                .isEqualTo("jdbc:postgresql://localhost:5432/mekong_vehicle?sslmode=disable");
        assertThatThrownBy(() -> VehicleClientConfig.vehicleUrl("jdbc:postgresql://localhost/mekong_sales", "mekong_sales"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> VehicleClientConfig.vehicleUrl("jdbc:postgresql://localhost/mekong_sales", "vehicle?options=test"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
