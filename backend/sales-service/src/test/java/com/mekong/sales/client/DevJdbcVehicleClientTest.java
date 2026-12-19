package com.mekong.sales.client;

import com.mekong.sales.exception.TestDriveException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class DevJdbcVehicleClientTest {
    private final DataSource pool = mock(DataSource.class);
    private final Connection connection = mock(Connection.class);
    private final PreparedStatement session = mock(PreparedStatement.class);
    private final PreparedStatement lookup = mock(PreparedStatement.class);
    private final ResultSet identity = mock(ResultSet.class);
    private final ResultSet inventory = mock(ResultSet.class);
    private final DevJdbcVehicleClient adapter = new DevJdbcVehicleClient(pool);

    @Test void everySqlStatementIsASingleSelectAndLookupBindsVin() throws Exception {
        when(pool.getConnection()).thenReturn(connection);
        when(connection.prepareStatement(startsWith("SELECT current_database()"))).thenReturn(session);
        when(connection.prepareStatement(startsWith("SELECT i.vin"))).thenReturn(lookup);
        when(session.executeQuery()).thenReturn(identity);
        when(identity.next()).thenReturn(true);
        when(identity.getString(1)).thenReturn("mekong_vehicle");
        when(identity.getString(2)).thenReturn("on");
        when(lookup.executeQuery()).thenReturn(inventory);
        when(inventory.next()).thenReturn(false, true);
        when(inventory.getString(1)).thenReturn("MR2KUAAG4N0040869");
        when(inventory.getString(2)).thenReturn("DISPLAY");
        when(inventory.getString(3)).thenReturn("PENDING");
        when(inventory.getInt(4)).thenReturn(5);
        when(inventory.getInt(5)).thenReturn(2);
        adapter.probe("mekong_vehicle", true, false);
        assertThat(adapter.findByVin("MR2KUAAG4N0040869")).contains(
                new VehicleInfo("MR2KUAAG4N0040869", "DISPLAY", "PENDING", 5, 2));
        var sql = ArgumentCaptor.forClass(String.class);
        verify(connection, times(3)).prepareStatement(sql.capture());
        for (String query : sql.getAllValues()) {
            assertThat(query).startsWith("SELECT ").doesNotContain(";")
                    .doesNotMatch("(?is).*\\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE)\\b.*");
        }
        verify(lookup).setString(1, "MR2KUAAG4N0040869");
        verify(lookup, times(2)).setQueryTimeout(2);
        verify(connection, times(2)).close();
        verify(connection, never()).createStatement();
    }

    @Test void inventoryProjectionMapsAllVehicleFieldsUsingReadOnlySelect() throws Exception {
        when(pool.getConnection()).thenReturn(connection);
        when(connection.prepareStatement(startsWith("SELECT i.vin, v.model_id, m.model_name")))
                .thenReturn(lookup);
        when(lookup.executeQuery()).thenReturn(inventory);
        when(inventory.next()).thenReturn(true, false);
        when(inventory.getString(1)).thenReturn("MR0BA8CD4N0024201");
        when(inventory.getInt(2)).thenReturn(4);
        when(inventory.getString(3)).thenReturn("Toyota Camry");
        when(inventory.getInt(4)).thenReturn(13);
        when(inventory.getString(5)).thenReturn("Camry HEV Luxury");
        when(inventory.getString(6)).thenReturn("Trắng Ngọc Trai");
        when(inventory.getString(7)).thenReturn("IN_WAREHOUSE");
        when(inventory.getString(8)).thenReturn("PASSED");
        when(inventory.getString(9)).thenReturn("Kho A");

        assertThat(adapter.listInventory()).containsExactly(new VehicleInventoryInfo(
                "MR0BA8CD4N0024201", 4, "Toyota Camry", 13, "Camry HEV Luxury",
                "Trắng Ngọc Trai", "IN_WAREHOUSE", "PASSED", "Kho A"));

        var query = ArgumentCaptor.forClass(String.class);
        verify(connection).prepareStatement(query.capture());
        assertThat(query.getValue()).contains("FROM public.vehicle_inventory i",
                "JOIN public.vehicle_variants v ON v.variant_id = i.variant_id",
                "JOIN public.vehicle_models m ON m.model_id = v.model_id")
                .doesNotContain(";")
                .doesNotMatch("(?is).*\\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE)\\b.*");
        verify(lookup).setQueryTimeout(2);
        verify(inventory).close();
        verify(lookup).close();
        verify(connection).close();
    }

    @Test void startupProbeRejectsWritableOrWrongDatabase() throws Exception {
        when(pool.getConnection()).thenReturn(connection);
        when(connection.prepareStatement(anyString())).thenReturn(session);
        when(session.executeQuery()).thenReturn(identity);
        when(identity.next()).thenReturn(true);
        when(identity.getString(1)).thenReturn("mekong_vehicle", "mekong_sales");
        when(identity.getString(2)).thenReturn("off", "on");
        assertThatThrownBy(() -> adapter.probe("mekong_vehicle", true, false)).isInstanceOf(SQLException.class);
        assertThatThrownBy(() -> adapter.probe("mekong_vehicle", true, false)).isInstanceOf(SQLException.class);
        verify(connection, times(2)).close();
    }

    @Test void variantLookupAndStartupProjectionUseOnlyBoundSelects() throws Exception {
        when(pool.getConnection()).thenReturn(connection);
        when(connection.prepareStatement(startsWith("SELECT current_database()"))).thenReturn(session);
        var models = mock(PreparedStatement.class);
        var variants = mock(PreparedStatement.class);
        var modelRows = mock(ResultSet.class);
        var variantRows = mock(ResultSet.class);
        when(connection.prepareStatement(startsWith("SELECT v.variant_id, v.model_id, v.variant_name, m.model_name")))
                .thenReturn(lookup);
        when(connection.prepareStatement(startsWith("SELECT model_id, model_code"))).thenReturn(models);
        when(connection.prepareStatement(startsWith("SELECT v.variant_id, v.model_id, v.variant_name, v.listed_price")))
                .thenReturn(variants);
        when(session.executeQuery()).thenReturn(identity);
        when(identity.next()).thenReturn(true);
        when(identity.getString(1)).thenReturn("mekong_vehicle");
        when(identity.getString(2)).thenReturn("on");
        when(lookup.executeQuery()).thenReturn(inventory);
        when(inventory.next()).thenReturn(false, true);
        when(models.executeQuery()).thenReturn(modelRows);
        when(modelRows.next()).thenReturn(false);
        when(variants.executeQuery()).thenReturn(variantRows);
        when(variantRows.next()).thenReturn(false);
        when(inventory.getInt(1)).thenReturn(7);
        when(inventory.getInt(2)).thenReturn(2);
        when(inventory.getString(3)).thenReturn("Corolla Altis 1.8G CVT - Đen Ánh Kim");
        when(inventory.getString(4)).thenReturn("Toyota Corolla Altis");
        when(inventory.getString(5)).thenReturn("COROLLA-ALTIS");
        when(inventory.getBigDecimal(6)).thenReturn(new java.math.BigDecimal("725000000.00"));
        adapter.probe("mekong_vehicle", false, true);
        assertThat(adapter.findVariantById(7)).contains(new VehicleVariantInfo(7, 2,
                "Corolla Altis 1.8G CVT - Đen Ánh Kim", "Toyota Corolla Altis", "COROLLA-ALTIS",
                new java.math.BigDecimal("725000000.00")));
        var queries = ArgumentCaptor.forClass(String.class);
        verify(connection, times(5)).prepareStatement(queries.capture());
        for (String sql : queries.getAllValues()) {
            assertThat(sql).startsWith("SELECT ").doesNotContain(";")
                    .doesNotMatch("(?is).*\\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE)\\b.*");
        }
        verify(lookup).setInt(1, 0);
        verify(lookup).setInt(1, 7);
        verify(connection, never()).createStatement();
    }

    @Test void modelCatalogReturnsActiveDatabaseRowsUsingAReadOnlySelect() throws Exception {
        when(pool.getConnection()).thenReturn(connection);
        when(connection.prepareStatement(startsWith("SELECT model_id, model_code"))).thenReturn(lookup);
        when(lookup.executeQuery()).thenReturn(inventory);
        when(inventory.next()).thenReturn(true, false);
        when(inventory.getInt(1)).thenReturn(4);
        when(inventory.getString(2)).thenReturn("CAMRY");
        when(inventory.getString(3)).thenReturn("Toyota Camry");
        when(inventory.getString(4)).thenReturn("SEDAN");
        when(inventory.getString(5)).thenReturn("Toyota");

        assertThat(adapter.listModels()).containsExactly(
                new com.mekong.sales.dto.response.VehicleCatalogModelResponse(
                        4, "CAMRY", "Toyota Camry", "SEDAN", "Toyota"));

        var query = ArgumentCaptor.forClass(String.class);
        verify(connection).prepareStatement(query.capture());
        assertThat(query.getValue()).contains("FROM public.vehicle_models", "WHERE is_active = TRUE")
                .doesNotContain(";")
                .doesNotMatch("(?is).*\\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE)\\b.*");
        verify(lookup).setQueryTimeout(2);
        verify(inventory).close();
        verify(lookup).close();
        verify(connection).close();
    }

    @Test void variantCatalogFiltersBySelectedModelAndReturnsDatabasePrice() throws Exception {
        when(pool.getConnection()).thenReturn(connection);
        when(connection.prepareStatement(startsWith("SELECT v.variant_id, v.model_id, v.variant_name, v.listed_price")))
                .thenReturn(lookup);
        when(lookup.executeQuery()).thenReturn(inventory);
        when(inventory.next()).thenReturn(true, false);
        when(inventory.getInt(1)).thenReturn(7);
        when(inventory.getInt(2)).thenReturn(2);
        when(inventory.getString(3)).thenReturn("Corolla Altis 1.8G CVT");
        when(inventory.getBigDecimal(4)).thenReturn(new java.math.BigDecimal("725000000.00"));

        assertThat(adapter.listVariantsByModelId(2)).containsExactly(
                new com.mekong.sales.dto.response.VehicleCatalogVariantResponse(
                        7, 2, "Corolla Altis 1.8G CVT", new java.math.BigDecimal("725000000.00")));

        var query = ArgumentCaptor.forClass(String.class);
        verify(connection).prepareStatement(query.capture());
        assertThat(query.getValue()).contains("FROM public.vehicle_variants v", "v.is_active = TRUE",
                "m.is_active = TRUE", "WHERE v.model_id = ?")
                .doesNotContain(";")
                .doesNotMatch("(?is).*\\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE)\\b.*");
        verify(lookup).setInt(1, 2);
        verify(lookup).setQueryTimeout(2);
        verify(inventory).close();
        verify(lookup).close();
        verify(connection).close();
    }

    // Explicit catalog fixtures from 02_vehicle.sql, not an ID-to-model formula in Sales.
    @ParameterizedTest(name = "variant {0} belongs to model {1}")
    @CsvSource(textBlock = """
            13,4,CAMRY,Toyota Camry,Camry HEV Luxury (2026) - Trắng Ngọc Trai,1542000000.00
            14,4,CAMRY,Toyota Camry,Camry HEV Premium (2026) - Đen,1460000000.00
            15,4,CAMRY,Toyota Camry,Camry 2.5HV (2024) - Đen,1495000000.00
            16,4,CAMRY,Toyota Camry,Camry 2.0Q (2025) - Xám Ánh Bạc,1220000000.00
            17,5,VIOS,Toyota Vios,Vios 1.5G CVT (2026) - Trắng Ngọc Trai,553000000.00
            18,5,VIOS,Toyota Vios,Vios 1.5G CVT (2026) - Đen,545000000.00
            19,5,VIOS,Toyota Vios,Vios 1.5E CVT (2026) - Đỏ,488000000.00
            20,5,VIOS,Toyota Vios,Vios 1.5E MT (2026) - Bạc,458000000.00
            21,6,FORTUNER,Toyota Fortuner,Fortuner Legender 2.8 AT 4x4 - Trắng Ngọc Trai,1358000000.00
            22,6,FORTUNER,Toyota Fortuner,Fortuner Legender 2.4 AT 4x2 - Đen,1185000000.00
            23,6,FORTUNER,Toyota Fortuner,Fortuner 2.4 AT 4x2 - Xám Ánh Kim,1055000000.00
            24,6,FORTUNER,Toyota Fortuner,Fortuner 2.7 AT 4x4 - Trắng Ngọc Trai,1250000000.00
            25,7,INNOVA-CROSS,Toyota Innova Cross,Innova Cross 2.0HEV Hybrid - Trắng Ngọc Trai,968000000.00
            26,7,INNOVA-CROSS,Toyota Innova Cross,Innova Cross 2.0HEV Hybrid - Đen Ánh Kim,960000000.00
            27,7,INNOVA-CROSS,Toyota Innova Cross,Innova Cross 2.0V - Đen Ánh Kim,825000000.00
            28,7,INNOVA-CROSS,Toyota Innova Cross,Innova Cross 2.0G - Bạc Ánh Kim,730000000.00
            29,8,VELOZ-CROSS,Toyota Veloz Cross,Veloz Cross CVT Top - Trắng Ngọc Trai,668000000.00
            30,8,VELOZ-CROSS,Toyota Veloz Cross,Veloz Cross CVT Top - Đen Ánh Kim,660000000.00
            31,8,VELOZ-CROSS,Toyota Veloz Cross,Veloz Cross CVT - Trắng Ngọc Trai,646000000.00
            32,8,VELOZ-CROSS,Toyota Veloz Cross,Veloz Cross CVT - Bạc Ánh Tím,638000000.00
            """)
    void expandedCatalogRowsPreserveTheirIdentityNamesAndExactPrices(
            int variantId, int modelId, String modelCode, String modelName, String variantName,
            java.math.BigDecimal listedPrice) throws Exception {
        when(pool.getConnection()).thenReturn(connection);
        when(connection.prepareStatement(anyString())).thenReturn(lookup);
        when(lookup.executeQuery()).thenReturn(inventory);
        when(inventory.next()).thenReturn(true);
        when(inventory.getInt(1)).thenReturn(variantId);
        when(inventory.getInt(2)).thenReturn(modelId);
        when(inventory.getString(3)).thenReturn(variantName);
        when(inventory.getString(4)).thenReturn(modelName);
        when(inventory.getString(5)).thenReturn(modelCode);
        when(inventory.getBigDecimal(6)).thenReturn(listedPrice);

        assertThat(adapter.findVariantById(variantId)).contains(
                new VehicleVariantInfo(variantId, modelId, variantName, modelName, modelCode, listedPrice));
        var query = ArgumentCaptor.forClass(String.class);
        verify(connection).prepareStatement(query.capture());
        assertThat(query.getValue().strip()).startsWith(
                "SELECT v.variant_id, v.model_id, v.variant_name, m.model_name, m.model_code, v.listed_price")
                .contains("FROM public.vehicle_variants v", "JOIN public.vehicle_models m ON m.model_id = v.model_id")
                .endsWith("WHERE v.variant_id = ?")
                .doesNotContain(";")
                .doesNotMatch("(?is).*\\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE)\\b.*");
        verify(lookup).setInt(1, variantId);
        verify(lookup).setQueryTimeout(2);
        verify(connection, never()).createStatement();
        verify(inventory).close();
        verify(lookup).close();
        verify(connection).close();
    }

    @Test void unknownVariantDoesNotFabricateAFallbackCatalogEntry() throws Exception {
        when(pool.getConnection()).thenReturn(connection);
        when(connection.prepareStatement(anyString())).thenReturn(lookup);
        when(lookup.executeQuery()).thenReturn(inventory);
        when(inventory.next()).thenReturn(false);

        assertThat(adapter.findVariantById(999)).isEmpty();
        verify(lookup).setInt(1, 999);
        verify(inventory, never()).getInt(anyInt());
    }

    @Test void connectionFailureDropsTheSQLExceptionFromTheClientError() throws Exception {
        when(pool.getConnection()).thenThrow(new SQLException("jdbc:private password=secret"));
        assertThatThrownBy(() -> adapter.findByVin("MR2KUAAG4N0040869"))
                .isInstanceOfSatisfying(TestDriveException.class, failure -> {
                    assertThat(failure.getCode()).isEqualTo("VEHICLE_SERVICE_UNAVAILABLE");
                    assertThat(failure.getStatus()).isEqualTo(503);
                    assertThat(failure.getCause()).isNull();
                });
    }

    @Test void batchDisplayLookupQueriesOnceAndReturnsEmptyMapForEmptyInput() throws Exception {
        assertThat(adapter.findVehicleDisplayByVins(java.util.List.of())).isEmpty();
        verifyNoInteractions(pool);

        var sqlArray = mock(java.sql.Array.class);
        when(pool.getConnection()).thenReturn(connection);
        when(connection.prepareStatement(anyString())).thenReturn(lookup);
        when(connection.createArrayOf(eq("text"), any())).thenReturn(sqlArray);
        when(lookup.executeQuery()).thenReturn(inventory);
        when(inventory.next()).thenReturn(true, false);
        when(inventory.getString(1)).thenReturn("MHFBA3FS2R1055002");
        when(inventory.getInt(2)).thenReturn(8);
        when(inventory.getString(3)).thenReturn("VELOZ-CROSS");
        when(inventory.getString(4)).thenReturn("Toyota Veloz Cross");
        when(inventory.getInt(5)).thenReturn(32);
        when(inventory.getString(6)).thenReturn("Veloz Cross CVT");

        var result = adapter.findVehicleDisplayByVins(java.util.List.of("MHFBA3FS2R1055002", "MHFBA3FS2R1055002"));
        assertThat(result).containsEntry("MHFBA3FS2R1055002",
                new VehicleDisplayInfo(8, "VELOZ-CROSS", "Toyota Veloz Cross", 32, "Veloz Cross CVT"));
        var query = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(connection).prepareStatement(query.capture());
        assertThat(query.getValue().strip()).startsWith(
                "SELECT i.vin, v.model_id, m.model_code, m.model_name, i.variant_id, v.variant_name");
        verify(sqlArray).free();
        verify(lookup).close();
        verify(connection).close();
    }
}
