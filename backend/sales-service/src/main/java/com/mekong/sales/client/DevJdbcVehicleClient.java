package com.mekong.sales.client;

import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.exception.QuotationException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.Optional;
import javax.sql.DataSource;

/** Temporary dev-only architecture exception. This adapter reads the Vehicle catalog directly. */
public final class DevJdbcVehicleClient implements VehicleClient {
    private static final String CHECK_SESSION = """
            SELECT current_database(), current_setting('transaction_read_only')
            """;
    private static final String FIND_BY_VIN = """
            SELECT i.vin, i.status, i.pdi_status, i.variant_id, v.model_id
            FROM public.vehicle_inventory i
            JOIN public.vehicle_variants v ON v.variant_id = i.variant_id
            JOIN public.vehicle_models m ON m.model_id = v.model_id
            WHERE i.vin = ?
            """;

    private static final String FIND_BY_VARIANT = """
            SELECT v.variant_id, v.model_id, v.variant_name, m.model_name, m.model_code, v.listed_price
            FROM public.vehicle_variants v
            JOIN public.vehicle_models m ON m.model_id = v.model_id
            WHERE v.variant_id = ?
            """;

    private final DataSource dataSource;

    public DevJdbcVehicleClient(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    public void probe(String expectedDatabase, boolean needsVin, boolean quotationsEnabled) throws SQLException {
        try (Connection connection = dataSource.getConnection();
             PreparedStatement check = readQuery(connection, CHECK_SESSION);
             var session = check.executeQuery()) {
            if (!session.next() || !expectedDatabase.equals(session.getString(1)) || !"on".equals(session.getString(2))) {
                throw new SQLException("Vehicle database or transaction read-only mode did not match");
            }
            // Verify the exact projection and catalog joins before enabling the feature.
            if (needsVin) find(connection, "");
            if (quotationsEnabled) findVariant(connection, 0);
        }
    }

    @Override
    public Optional<VehicleInfo> findByVin(String vin) {
        try (Connection connection = dataSource.getConnection()) {
            return find(connection, vin);
        } catch (SQLException failure) {
            throw TestDriveException.vehicleUnavailable();
        }
    }

    @Override
    public Optional<VehicleVariantInfo> findVariantById(int variantId) {
        try (Connection connection = dataSource.getConnection()) {
            return findVariant(connection, variantId);
        } catch (SQLException failure) {
            throw new QuotationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        }
    }

    private static Optional<VehicleVariantInfo> findVariant(Connection connection, int variantId) throws SQLException {
        try (PreparedStatement lookup = readQuery(connection, FIND_BY_VARIANT)) {
            lookup.setInt(1, variantId);
            try (var rows = lookup.executeQuery()) {
                if (!rows.next()) return Optional.empty();
                return Optional.of(new VehicleVariantInfo(rows.getInt(1), rows.getInt(2), rows.getString(3),
                        rows.getString(4), rows.getString(5), rows.getBigDecimal(6)));
            }
        }
    }

    private static Optional<VehicleInfo> find(Connection connection, String vin) throws SQLException {
        try (PreparedStatement lookup = readQuery(connection, FIND_BY_VIN)) {
            lookup.setString(1, vin);
            try (var rows = lookup.executeQuery()) {
                if (!rows.next()) return Optional.empty();
                return Optional.of(new VehicleInfo(rows.getString(1), rows.getString(2), rows.getString(3),
                        rows.getInt(4), rows.getInt(5)));
            }
        }
    }

    private static PreparedStatement readQuery(Connection connection, String sql) throws SQLException {
        PreparedStatement statement = connection.prepareStatement(sql);
        try {
            statement.setQueryTimeout(2);
            return statement;
        } catch (SQLException failure) {
            statement.close();
            throw failure;
        }
    }
}
