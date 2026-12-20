package com.mekong.sales.config;

import com.mekong.sales.client.DevJdbcVehicleClient;
import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.net.URI;
import java.sql.SQLException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

@Configuration(proxyBeanMethods = false)
@Profile("dev & !prod & !production & !stage & !staging")
@ConditionalOnProperty(prefix = "sales.vehicle", name = "dev-jdbc-enabled", havingValue = "true")
@EnableConfigurationProperties(VehicleClientProperties.class)
public class VehicleClientConfig {
    @Bean(destroyMethod = "close")
    VehicleConnection vehicleConnection(VehicleClientProperties properties, Environment environment,
            SalesFeatureProperties features) {
        String database = properties.devJdbcDatabase();
        HikariDataSource pool = null;
        try {
            var config = new HikariConfig();
            config.setJdbcUrl(vehicleUrl(environment.getRequiredProperty("spring.datasource.url"), database));
            config.setUsername(environment.getRequiredProperty("spring.datasource.username"));
            config.setPassword(environment.getRequiredProperty("spring.datasource.password"));
            config.addDataSourceProperty("ApplicationName", "sales-vehicle-dev");
            config.addDataSourceProperty("options", "-c default_transaction_read_only=on");
            config.addDataSourceProperty("connectTimeout", "2");
            config.addDataSourceProperty("socketTimeout", "3");
            config.setPoolName("sales-vehicle-dev");
            config.setMaximumPoolSize(2);
            config.setMinimumIdle(0);
            config.setReadOnly(true);
            config.setConnectionTimeout(2000);
            config.setValidationTimeout(1000);
            config.setInitializationFailTimeout(-1);
            pool = new HikariDataSource(config);
            var adapter = new DevJdbcVehicleClient(pool);
            boolean needsVin = features.testDrivesEnabled()
                    || features.vinReservationsEnabled()
                    || features.vehicleHandoversEnabled();
            if (needsVin || features.quotationsEnabled()) {
                adapter.probe(database, needsVin, features.quotationsEnabled());
            }
            return new VehicleConnection(pool, adapter);
        } catch (RuntimeException | SQLException failure) {
            if (pool != null)
                pool.close();
            throw new IllegalStateException("Vehicle JDBC startup failed: check database, catalog and read-only mode");
        }
    }

    @Bean
    DevJdbcVehicleClient devJdbcVehicleClient(VehicleConnection connection) {
        return connection.adapter();
    }

    static String vehicleUrl(String salesUrl, String database) {
        if (database == null || !database.matches("[a-zA-Z_][a-zA-Z0-9_]{0,62}")
                || !salesUrl.startsWith("jdbc:postgresql://")) {
            throw new IllegalArgumentException("Invalid Vehicle JDBC configuration");
        }
        URI uri = URI.create(salesUrl.substring("jdbc:".length()));
        String source = uri.getPath();
        if (uri.getHost() == null || uri.getRawUserInfo() != null || uri.getRawFragment() != null
                || source == null || !source.matches("/[a-zA-Z_][a-zA-Z0-9_]*")
                || database.equalsIgnoreCase(source.substring(1)) || "mekong_sales".equalsIgnoreCase(database)) {
            throw new IllegalArgumentException("Vehicle JDBC requires a distinct database on the Sales host");
        }
        return "jdbc:postgresql://" + uri.getRawAuthority() + "/" + database
                + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery());
    }

    // Keep the Vehicle pool out of Spring's DataSource candidates for Sales JPA.
    record VehicleConnection(HikariDataSource pool, DevJdbcVehicleClient adapter) implements AutoCloseable {
        @Override
        public void close() {
            pool.close();
        }
    }
}
