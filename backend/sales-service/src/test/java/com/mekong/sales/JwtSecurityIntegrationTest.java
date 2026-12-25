package com.mekong.sales;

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
import java.util.Date;
import java.util.List;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "debug=false",
        "sales.security.dev-auth-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,"
                + "org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"
})
@AutoConfigureMockMvc
@Import(SecurityTestEndpoints.class)
class JwtSecurityIntegrationTest {
    private static final String USER = "11111111-1111-4111-8111-111111111111";
    private static final String ISSUER = "https://identity.test.example";
    private static final RSAKey KEY;
    private static final HttpServer JWKS;
    static {
        try {
            KEY = new RSAKeyGenerator(2048).keyID("test-key").generate();
            JWKS = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            JWKS.createContext("/jwks", exchange -> {
                byte[] body = new JWKSet(KEY.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, body.length);
                try (var output = exchange.getResponseBody()) { output.write(body); }
            });
            JWKS.start();
        } catch (Exception ex) { throw new ExceptionInInitializerError(ex); }
    }

    @DynamicPropertySource
    static void jwtProperties(DynamicPropertyRegistry registry) {
        registry.add("sales.security.issuer", () -> ISSUER);
        registry.add("sales.security.audience", () -> "sales-test");
        registry.add("sales.security.jwk-set-uri", () -> "http://127.0.0.1:" + JWKS.getAddress().getPort() + "/jwks");
        registry.add("sales.security.roles-claim", () -> "sales_roles");
    }

    @AfterAll static void stopJwks() { JWKS.stop(0); }
    @Autowired MockMvc mvc;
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
    @MockitoBean com.mekong.sales.repository.PromotionRepository promotions;
    @MockitoBean jakarta.persistence.EntityManager entityManager;
    @MockitoBean com.mekong.sales.repository.LeadAssignmentRepository leadAssignments;
    @MockitoBean com.mekong.sales.repository.ContractRepository contracts;
    @MockitoBean com.mekong.sales.repository.ContractItemRepository contractItems;
    @MockitoBean org.springframework.transaction.PlatformTransactionManager transactionManager;
    @MockitoBean com.mekong.sales.repository.CustomerRepository customers;
    @MockitoBean com.mekong.sales.repository.LeadRepository leads;
    @MockitoBean com.mekong.sales.repository.TestDriveRepository testDrives;
    @MockitoBean com.mekong.sales.repository.TestDriveLockRepository testDriveLocks;
    @MockitoBean com.mekong.sales.repository.QuotationRepository quotations;

    private JWTClaimsSet.Builder claims() {
        return new JWTClaimsSet.Builder().subject(USER).issuer(ISSUER).audience("sales-test")
                .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .claim("sales_roles", List.of("ROLE_SALES_MANAGER", "SALES_MANAGER", "ADMIN", "ROLE_ROLE_CUSTOMER"));
    }

    private String sign(JWTClaimsSet.Builder claims, RSAKey key) throws Exception {
        var jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("test-key")
                .type(JOSEObjectType.JWT).build(), claims.build());
        jwt.sign(new RSASSASigner(key));
        return jwt.serialize();
    }

    @Test
    void verifiesSignatureAndMapsOnlyApprovedRolesOnce() throws Exception {
        String token = sign(claims(), KEY);
        mvc.perform(get("/api/v1/sales/test-only/actor").header("Authorization", "Bearer " + token)
                .header("X-Dev-User-Id", "22222222-2222-4222-8222-222222222222")
                .header("X-Dev-Role", "SYSTEM_ADMIN"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.userId").value(USER))
                .andExpect(jsonPath("$.data.roles.length()").value(1))
                .andExpect(jsonPath("$.data.roles[0]").value("SALES_MANAGER"));
        mvc.perform(get("/api/v1/sales/test-only/manager").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        String staff = sign(claims().claim("sales_roles", List.of("CAR_SALES_STAFF")), KEY);
        mvc.perform(get("/api/v1/sales/test-only/manager").header("Authorization", "Bearer " + staff))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void healthAllowsAnonymousWithoutAuthorizationOriginOrDevHeadersInJwtMode() throws Exception {
        org.mockito.Mockito.when(jdbc.queryForObject("SELECT 1", Integer.class)).thenReturn(1);
        mvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.service").value("sales-service"))
                .andExpect(jsonPath("$.data.status").value("UP"))
                .andExpect(jsonPath("$.data.database").value("UP"));

        org.mockito.Mockito.when(jdbc.queryForObject("SELECT 1", Integer.class))
                .thenThrow(new org.springframework.dao.DataAccessResourceFailureException("db down"));
        mvc.perform(get("/health"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503))
                .andExpect(jsonPath("$.code").value("DATABASE_UNAVAILABLE"));
    }

    @Test
    void rejectsInvalidTokensWithoutFallingBackToDevHeaders() throws Exception {
        List<String> tokens = List.of(
                sign(claims().issuer("https://wrong.example"), KEY),
                sign(claims().audience("another-service"), KEY),
                sign(claims().expirationTime(Date.from(Instant.now().minusSeconds(120))), KEY),
                sign(claims().notBeforeTime(Date.from(Instant.now().plusSeconds(300))), KEY),
                sign(claims().expirationTime(null), KEY),
                sign(claims().subject("not-a-uuid"), KEY),
                sign(claims(), new RSAKeyGenerator(2048).generate()),
                "malformed"
        );
        for (String token : tokens) {
            mvc.perform(get("/api/v1/sales/test-only/actor").header("Authorization", "Bearer " + token)
                    .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.status").value(401))
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        }
    }

    @Test
    void devHeadersCannotAuthenticateInJwtModeOrPassCorsPreflight() throws Exception {
        mvc.perform(get("/api/v1/sales/test-only/actor").header("X-Dev-User-Id", USER)
                .header("X-Dev-Role", "SALES_MANAGER")).andExpect(status().isUnauthorized());
        mvc.perform(options("/api/v1/sales/test-only/actor").header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "GET")
                .header("Access-Control-Request-Headers", "X-Dev-User-Id,X-Dev-Role"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CORS_REJECTED"));
    }
}
