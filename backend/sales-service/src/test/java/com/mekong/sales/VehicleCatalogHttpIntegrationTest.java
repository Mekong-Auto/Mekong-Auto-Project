package com.mekong.sales;

import static org.assertj.core.api.Assertions.assertThat;

import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "debug=false",
        "sales.security.dev-auth-enabled=false",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.vehicle.http.enabled=true",
        "sales.vehicle.http.connect-timeout-ms=1000",
        "sales.vehicle.http.read-timeout-ms=2000",
        "sales.features.quotations-enabled=true",
        "sales.features.vin-reservations-enabled=false",
        "sales.features.test-drives-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,"
                + "org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"
})
class VehicleCatalogHttpIntegrationTest {

    private static final UUID STAFF_USER = UUID.fromString("11111111-1111-4111-8111-111111111101");
    private static final String ISSUER = "http://identity-service:8081";
    private static final RSAKey KEY;
    private static final HttpServer JWKS;
    private static final HttpServer VEHICLE_STUB;
    private static final AtomicReference<String> VEHICLE_MODE = new AtomicReference<>("OK");
    private static final AtomicReference<String> LAST_VEHICLE_AUTH = new AtomicReference<>();

    static {
        try {
            KEY = new RSAKeyGenerator(2048).keyID("test-key").generate();
            JWKS = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            JWKS.createContext("/.well-known/jwks.json", exchange -> {
                byte[] body = new JWKSet(KEY.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, body.length);
                try (var os = exchange.getResponseBody()) {
                    os.write(body);
                }
            });
            JWKS.start();

            VEHICLE_STUB = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            VEHICLE_STUB.createContext("/api/v1/vehicles", exchange -> {
                LAST_VEHICLE_AUTH.set(exchange.getRequestHeaders().getFirst("Authorization"));
                if ("ERROR_500".equals(VEHICLE_MODE.get())) {
                    exchange.sendResponseHeaders(500, -1);
                    return;
                }
                String path = exchange.getRequestURI().getPath();
                String body;
                if ("/api/v1/vehicles/catalog/models".equals(path)) {
                    body = """
                            {"data":[{"id":4,"modelCode":"CAMRY","modelName":"Toyota Camry","segment":"SEDAN","manufacturer":"Toyota"}]}
                            """;
                } else if ("/api/v1/vehicles/catalog/models/4/variants".equals(path)) {
                    body = """
                            {"data":[{"id":13,"modelId":4,"name":"Camry HEV","price":1542000000.00}]}
                            """;
                } else {
                    exchange.sendResponseHeaders(404, -1);
                    return;
                }
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, bytes.length);
                try (var os = exchange.getResponseBody()) {
                    os.write(bytes);
                }
            });
            VEHICLE_STUB.start();
        } catch (Exception ex) {
            throw new ExceptionInInitializerError(ex);
        }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("sales.security.issuer", () -> ISSUER);
        registry.add("sales.security.audience", () -> "mekong-sales");
        registry.add("sales.security.jwk-set-uri",
                () -> "http://127.0.0.1:" + JWKS.getAddress().getPort() + "/.well-known/jwks.json");
        registry.add("sales.security.roles-claim", () -> "roles");
        registry.add("sales.vehicle.http.base-url",
                () -> "http://127.0.0.1:" + VEHICLE_STUB.getAddress().getPort());
    }

    @AfterAll
    static void stopServers() {
        JWKS.stop(0);
        VEHICLE_STUB.stop(0);
    }

    @Autowired
    private TestRestTemplate rest;

    @MockitoBean com.mekong.sales.repository.RegistrationExpenseRepository registrationExpenses;
    @MockitoBean com.mekong.sales.repository.BankLoanDossierRepository bankLoanDossiers;
    @MockitoBean com.mekong.sales.repository.VehicleHandoverRepository handovers;
    @MockitoBean com.mekong.sales.repository.PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequests;
    @MockitoBean com.mekong.sales.repository.CustomerTestDriveRequestRepository customerTestDriveRequests;
    @MockitoBean com.mekong.sales.repository.PreDeliveryAccessoryItemRepository preDeliveryAccessoryItems;
    @MockitoBean com.mekong.sales.repository.PreDeliveryAccessoryOperationRepository preDeliveryAccessoryOperations;
    @MockitoBean com.mekong.sales.repository.LeadActivityRepository leadActivities;
    @MockitoBean JdbcTemplate jdbc;
    @MockitoBean com.mekong.sales.repository.VinReservationRepository vinReservations;
    @MockitoBean jakarta.persistence.EntityManager entityManager;
    @MockitoBean com.mekong.sales.repository.LeadAssignmentRepository leadAssignments;
    @MockitoBean com.mekong.sales.repository.ContractRepository contracts;
    @MockitoBean com.mekong.sales.repository.ContractItemRepository contractItems;
    @MockitoBean org.springframework.transaction.PlatformTransactionManager transactionManager;
    @MockitoBean com.mekong.sales.repository.CustomerRepository customers;
    @MockitoBean com.mekong.sales.repository.PromotionRepository promotions;
    @MockitoBean com.mekong.sales.repository.LeadRepository leads;
    @MockitoBean com.mekong.sales.repository.TestDriveRepository testDrives;
    @MockitoBean com.mekong.sales.repository.QuotationRepository quotations;

    @Test
    void callsVehicleCatalogModelsAndVariantsThroughSalesHttpAdapterAndMaps503OnUpstreamError() throws Exception {
        String token = sign(STAFF_USER, List.of("CAR_SALES_STAFF"));
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);

        VEHICLE_MODE.set("OK");
        ResponseEntity<String> modelsResp = rest.exchange(
                "/api/v1/sales/vehicle-catalog/models",
                HttpMethod.GET,
                new HttpEntity<>(headers),
                String.class);
        assertThat(modelsResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(modelsResp.getBody()).contains("CAMRY").contains("Toyota Camry");
        assertThat(LAST_VEHICLE_AUTH.get()).isEqualTo("Bearer " + token);

        ResponseEntity<String> variantsResp = rest.exchange(
                "/api/v1/sales/vehicle-catalog/models/4/variants",
                HttpMethod.GET,
                new HttpEntity<>(headers),
                String.class);
        assertThat(variantsResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(variantsResp.getBody()).contains("Camry HEV").contains("1542000000.00");

        VEHICLE_MODE.set("ERROR_500");
        ResponseEntity<String> errResp = rest.exchange(
                "/api/v1/sales/vehicle-catalog/models",
                HttpMethod.GET,
                new HttpEntity<>(headers),
                String.class);
        assertThat(errResp.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(errResp.getBody()).contains("VEHICLE_SERVICE_UNAVAILABLE");
    }

    private static String sign(UUID subject, List<String> roles) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(subject.toString())
                .issuer(ISSUER)
                .audience(List.of("mekong-sales", "mekong-3s", "mekong-workshop"))
                .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .claim("roles", roles)
                .build();
        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("test-key").type(JOSEObjectType.JWT).build(),
                claims);
        jwt.sign(new RSASSASigner(KEY));
        return jwt.serialize();
    }
}
