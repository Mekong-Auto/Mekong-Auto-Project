package com.mekong.sales.client;

import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.dto.response.VehicleCatalogModelResponse;
import com.mekong.sales.dto.response.VehicleCatalogVariantResponse;
import java.sql.Array;
import com.mekong.sales.exception.VinReservationException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.List;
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

    private static final String LIST_INVENTORY = """
            SELECT i.vin, v.model_id, m.model_name, i.variant_id, v.variant_name,
                   i.color, i.status, i.pdi_status, i.location
            FROM public.vehicle_inventory i
            JOIN public.vehicle_variants v ON v.variant_id = i.variant_id
            JOIN public.vehicle_models m ON m.model_id = v.model_id
            ORDER BY m.model_name, v.variant_name, i.vin
            """;

    private static final String FIND_BY_VARIANT = """
            SELECT v.variant_id, v.model_id, v.variant_name, m.model_name, m.model_code, v.listed_price
            FROM public.vehicle_variants v
            JOIN public.vehicle_models m ON m.model_id = v.model_id
            WHERE v.variant_id = ?
            """;

    private static final String FIND_ACTIVE_MODELS = """
            SELECT model_id, model_code, model_name, segment, manufacturer
            FROM public.vehicle_models
            WHERE is_active = TRUE
            ORDER BY model_name, model_id
            """;

    private static final String FIND_ACTIVE_VARIANTS_BY_MODEL = """
            SELECT v.variant_id, v.model_id, v.variant_name, v.listed_price
            FROM public.vehicle_variants v
            JOIN public.vehicle_models m ON m.model_id = v.model_id
            WHERE v.model_id = ? AND v.is_active = TRUE AND m.is_active = TRUE
            ORDER BY v.variant_name, v.variant_id
            """;

    private static final String FIND_DISPLAY_BY_VINS = """
            SELECT i.vin, v.model_id, m.model_code, m.model_name, i.variant_id, v.variant_name
            FROM public.vehicle_inventory i
            JOIN public.vehicle_variants v ON v.variant_id = i.variant_id
            JOIN public.vehicle_models m ON m.model_id = v.model_id
            WHERE i.vin = ANY (?)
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
            if (quotationsEnabled) {
                findVariant(connection, 0);
                listModels(connection);
                listVariantsByModelId(connection, 0);
            }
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
    public List<VehicleInventoryInfo> listInventory() {
        try (Connection connection = dataSource.getConnection();
             PreparedStatement lookup = readQuery(connection, LIST_INVENTORY);
             var rows = lookup.executeQuery()) {
            List<VehicleInventoryInfo> inventory = new ArrayList<>();
            while (rows.next()) {
                inventory.add(new VehicleInventoryInfo(
                        rows.getString(1), rows.getInt(2), rows.getString(3), rows.getInt(4),
                        rows.getString(5), rows.getString(6), rows.getString(7), rows.getString(8),
                        rows.getString(9)));
            }
            return List.copyOf(inventory);
        } catch (SQLException failure) {
            throw new VinReservationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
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

    @Override
    public List<VehicleCatalogModelResponse> listModels() {
        try (Connection connection = dataSource.getConnection()) {
            return listModels(connection);
        } catch (SQLException failure) {
            throw new QuotationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        }
    }

    @Override
    public List<VehicleCatalogVariantResponse> listVariantsByModelId(int modelId) {
        try (Connection connection = dataSource.getConnection()) {
            return listVariantsByModelId(connection, modelId);
        } catch (SQLException failure) {
            throw new QuotationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        }
    }

    private static List<VehicleCatalogModelResponse> listModels(Connection connection) throws SQLException {
        try (PreparedStatement lookup = readQuery(connection, FIND_ACTIVE_MODELS);
             var rows = lookup.executeQuery()) {
            List<VehicleCatalogModelResponse> models = new ArrayList<>();
            while (rows.next()) {
                models.add(new VehicleCatalogModelResponse(
                        rows.getInt(1), rows.getString(2), rows.getString(3), rows.getString(4), rows.getString(5)));
            }
            return List.copyOf(models);
        }
    }

    private static List<VehicleCatalogVariantResponse> listVariantsByModelId(
            Connection connection,
            int modelId
    ) throws SQLException {
        try (PreparedStatement lookup = readQuery(connection, FIND_ACTIVE_VARIANTS_BY_MODEL)) {
            lookup.setInt(1, modelId);
            try (var rows = lookup.executeQuery()) {
                List<VehicleCatalogVariantResponse> variants = new ArrayList<>();
                while (rows.next()) {
                    variants.add(new VehicleCatalogVariantResponse(
                            rows.getInt(1), rows.getInt(2), rows.getString(3), rows.getBigDecimal(4)));
                }
                return List.copyOf(variants);
            }
        }
    }

    @Override
    public Map<String, VehicleDisplayInfo> findVehicleDisplayByVins(Collection<String> vins) {
        if (vins == null || vins.isEmpty()) return Map.of();
        List<String> distinct = vins.stream().filter(Objects::nonNull).distinct().toList();
        if (distinct.isEmpty()) return Map.of();
        try (Connection connection = dataSource.getConnection();
             PreparedStatement lookup = readQuery(connection, FIND_DISPLAY_BY_VINS)) {
            Array vinArray = connection.createArrayOf("text", distinct.toArray(String[]::new));
            try {
                lookup.setArray(1, vinArray);
                try (var rows = lookup.executeQuery()) {
                    Map<String, VehicleDisplayInfo> result = new LinkedHashMap<>();
                    while (rows.next()) {
                        result.put(rows.getString(1), new VehicleDisplayInfo(
                                rows.getInt(2), rows.getString(3), rows.getString(4),
                                rows.getInt(5), rows.getString(6)));
                    }
                    return result;
                }
            } finally {
                vinArray.free();
            }
        } catch (SQLException failure) {
            throw TestDriveException.vehicleUnavailable();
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
