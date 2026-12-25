package com.mekong.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.entity.RegistrationExpense;
import com.mekong.sales.repository.WorkshopDeliveryProjection;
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
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Date;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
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
        "sales.features.vehicle-handovers-enabled=true",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,"
                + "org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"
})
class WorkshopDeliveryHttpIntegrationTest {

    private static final UUID ADVISOR_USER = UUID.fromString("11111111-1111-4111-8111-111111111106");
    private static final UUID FOREMAN_USER = UUID.fromString("11111111-1111-4111-8111-111111111107");
    private static final UUID HANDOVER_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final UUID CONTRACT_ID = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    private static final UUID CUSTOMER_ID = UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
    private static final UUID IDENTITY_USER_ID = UUID.fromString("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
    private static final String VIN = "MR0BA8CD4N0239739";
    private static final String LICENSE_PLATE = "51K-888.99";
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
            VEHICLE_STUB.createContext("/api/v1/vehicles/batch-lookup", exchange -> {
                LAST_VEHICLE_AUTH.set(exchange.getRequestHeaders().getFirst("Authorization"));
                String body;
                if ("MISSING_MODEL_CODE".equals(VEHICLE_MODE.get())) {
                    body = """
                            {"data":{"%s":{"modelId":4,"modelCode":null,"modelName":"Toyota Camry","variantId":13,"variantName":"Camry HEV"}}}
                            """.formatted(VIN);
                } else {
                    body = """
                            {"data":{"%s":{"modelId":4,"modelCode":"CAMRY","modelName":"Toyota Camry","variantId":13,"variantName":"Camry HEV"}}}
                            """.formatted(VIN);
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

    @Autowired private TestRestTemplate rest;
    @Autowired private ObjectMapper mapper;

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

    @BeforeEach
    void setupFixture() {
        VEHICLE_MODE.set("OK");
        LAST_VEHICLE_AUTH.set(null);

        OffsetDateTime handoverDate = OffsetDateTime.of(2026, 12, 18, 9, 30, 0, 0, ZoneOffset.UTC);
        OffsetDateTime updatedAt = OffsetDateTime.of(2026, 12, 18, 10, 0, 0, 0, ZoneOffset.UTC);
        var row = new WorkshopDeliveryProjection(
                HANDOVER_ID,
                CONTRACT_ID,
                HandoverStatus.COMPLETED,
                VIN,
                handoverDate,
                12,
                updatedAt,
                CUSTOMER_ID,
                IDENTITY_USER_ID,
                "Nguyen Van A",
                "0901234567");

        Pageable pageable = PageRequest.of(0, 20, Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id")));
        when(handovers.findCompletedWorkshopDeliveries(any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(row), pageable, 1L));
        when(handovers.findCompletedWorkshopDeliveryById(eq(HANDOVER_ID)))
                .thenReturn(Optional.of(row));

        RegistrationExpense expense = org.mockito.Mockito.mock(RegistrationExpense.class);
        when(expense.getContractId()).thenReturn(CONTRACT_ID);
        when(expense.getLicensePlateIssued()).thenReturn(LICENSE_PLATE);
        when(registrationExpenses.findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(eq(List.of(CONTRACT_ID))))
                .thenReturn(List.of(expense));
    }

    @Test
    void listAndDetailForwardJwtAndExposeModelCodeBuyerIdentityAndLicensePlate() throws Exception {
        String advisorToken = sign(ADVISOR_USER, List.of("SERVICE_ADVISOR"));
        HttpHeaders advisorHeaders = new HttpHeaders();
        advisorHeaders.setBearerAuth(advisorToken);

        ResponseEntity<String> listResp = rest.exchange(
                "/api/v1/sales/integrations/workshop/deliveries?vin=" + VIN,
                HttpMethod.GET,
                new HttpEntity<>(advisorHeaders),
                String.class);
        assertThat(listResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(LAST_VEHICLE_AUTH.get()).isEqualTo("Bearer " + advisorToken);

        JsonNode listJson = mapper.readTree(listResp.getBody());
        assertThat(listJson.path("meta").path("total").asLong()).isEqualTo(1L);
        JsonNode item = listJson.path("data").get(0);
        assertThat(item.path("handoverId").asText()).isEqualTo(HANDOVER_ID.toString());
        assertThat(item.path("contractId").asText()).isEqualTo(CONTRACT_ID.toString());
        assertThat(item.path("vin").asText()).isEqualTo(VIN);
        assertThat(item.path("licensePlate").asText()).isEqualTo(LICENSE_PLATE);
        assertThat(item.path("contractBuyer").path("salesCustomerId").asText()).isEqualTo(CUSTOMER_ID.toString());
        assertThat(item.path("contractBuyer").path("identityUserId").asText()).isEqualTo(IDENTITY_USER_ID.toString());
        assertThat(item.path("contractBuyer").path("fullName").asText()).isEqualTo("Nguyen Van A");
        assertThat(item.path("vehicleInfo").path("modelCode").asText()).isEqualTo("CAMRY");

        String foremanToken = sign(FOREMAN_USER, List.of("FOREMAN_QC"));
        HttpHeaders foremanHeaders = new HttpHeaders();
        foremanHeaders.setBearerAuth(foremanToken);

        ResponseEntity<String> detailResp = rest.exchange(
                "/api/v1/sales/integrations/workshop/deliveries/" + HANDOVER_ID,
                HttpMethod.GET,
                new HttpEntity<>(foremanHeaders),
                String.class);
        assertThat(detailResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(LAST_VEHICLE_AUTH.get()).isEqualTo("Bearer " + foremanToken);

        JsonNode detail = mapper.readTree(detailResp.getBody()).path("data");
        assertThat(detail.path("vehicleInfo").path("modelCode").asText()).isEqualTo("CAMRY");
        assertThat(detail.path("contractBuyer").path("identityUserId").asText()).isEqualTo(IDENTITY_USER_ID.toString());
        assertThat(detail.path("licensePlate").asText()).isEqualTo(LICENSE_PLATE);
    }

    @Test
    void rejectsOutOfScopeRolesAndReturns503WhenModelCodeMissing() throws Exception {
        for (String role : List.of("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER", "CUSTOMER")) {
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(sign(ADVISOR_USER, List.of(role)));
            ResponseEntity<String> resp = rest.exchange(
                    "/api/v1/sales/integrations/workshop/deliveries",
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    String.class);
            assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        }
        assertThat(LAST_VEHICLE_AUTH.get()).isNull();

        VEHICLE_MODE.set("MISSING_MODEL_CODE");
        HttpHeaders advisorHeaders = new HttpHeaders();
        advisorHeaders.setBearerAuth(sign(ADVISOR_USER, List.of("SERVICE_ADVISOR")));
        ResponseEntity<String> errResp = rest.exchange(
                "/api/v1/sales/integrations/workshop/deliveries/" + HANDOVER_ID,
                HttpMethod.GET,
                new HttpEntity<>(advisorHeaders),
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
