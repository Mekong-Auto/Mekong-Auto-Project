package com.mekong.sales.client;

import com.mekong.sales.exception.TestDriveException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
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
        when(inventory.getInt(5)).thenReturn(3);
        adapter.probe("mekong_vehicle", true, false);
        assertThat(adapter.findByVin("MR2KUAAG4N0040869")).contains(
                new VehicleInfo("MR2KUAAG4N0040869", "DISPLAY", "PENDING", 5, 3));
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
        when(connection.prepareStatement(startsWith("SELECT v.variant_id"))).thenReturn(lookup);
        when(session.executeQuery()).thenReturn(identity);
        when(identity.next()).thenReturn(true);
        when(identity.getString(1)).thenReturn("mekong_vehicle");
        when(identity.getString(2)).thenReturn("on");
        when(lookup.executeQuery()).thenReturn(inventory);
        when(inventory.next()).thenReturn(false, true);
        when(inventory.getInt(1)).thenReturn(7);
        when(inventory.getInt(2)).thenReturn(3);
        when(inventory.getString(3)).thenReturn("Variant");
        when(inventory.getString(4)).thenReturn("Model");
        when(inventory.getString(5)).thenReturn("COROLLA-CROSS");
        when(inventory.getBigDecimal(6)).thenReturn(java.math.BigDecimal.TEN);
        adapter.probe("mekong_vehicle", false, true);
        assertThat(adapter.findVariantById(7)).contains(new VehicleVariantInfo(7, 3, "Variant", "Model", "COROLLA-CROSS", java.math.BigDecimal.TEN));
        var queries = ArgumentCaptor.forClass(String.class);
        verify(connection, times(3)).prepareStatement(queries.capture());
        for (String sql : queries.getAllValues()) {
            assertThat(sql).startsWith("SELECT ").doesNotContain(";")
                    .doesNotMatch("(?is).*\\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE)\\b.*");
        }
        verify(lookup).setInt(1, 0);
        verify(lookup).setInt(1, 7);
        verify(connection, never()).createStatement();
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
}
