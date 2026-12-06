package com.mekong.sales.config;

import com.mekong.sales.client.VehicleClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

@Component
public class TestDriveStartupGuard {
    public TestDriveStartupGuard(SalesFeatureProperties features, ObjectProvider<VehicleClient> client) {
        if (features.vinReservationsEnabled() && client.getIfAvailable() == null) {
            throw new IllegalStateException("VIN reservations require the dev Vehicle JDBC adapter (sales.vehicle.dev-jdbc-enabled=true)");
        }
        if (features.quotationsEnabled() && client.getIfAvailable() == null) {
            throw new IllegalStateException("Quotations require the dev Vehicle JDBC adapter (sales.vehicle.dev-jdbc-enabled=true)");
        }
        if (features.testDrivesEnabled() && client.getIfAvailable() == null) {
            throw new IllegalStateException("Test drives require the dev Vehicle JDBC adapter (sales.vehicle.dev-jdbc-enabled=true)");
        }
    }
}
