package com.mekong.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mekong.sales.controller.PreDeliveryAccessoryController;
import com.mekong.sales.dto.response.PreDeliverySourceSnapshotResponse;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.security.JwtAuthoritiesConverter;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.PreDeliveryAccessoryService;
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
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(PreDeliveryAccessoryController.class)
@Import({
        SecurityConfig.class,
        ApiAccessDeniedHandler.class,
        ApiAuthenticationEntryPoint.class,
        GlobalExceptionHandler.class,
        CurrentActorProvider.class
})
@TestPropertySource(properties = {
        "sales.security.dev-auth-enabled=false"
})
class PreDeliveryAccessoryJwtSecurityTest {

    private static final UUID USER_ID = UUID.fromString("11111111-1111-4111-8111-111111111106");
    private static final UUID REQUEST_ID = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    private static final UUID CONTRACT_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final UUID CUSTOMER_ID = UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
    private static final UUID STAFF_ID = UUID.fromString("11111111-1111-4111-8111-111111111104");
    private static final UUID ITEM_ID = UUID.fromString("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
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
                try (var output = exchange.getResponseBody()) {
                    output.write(body);
                }
            });
            JWKS.start();
        } catch (Exception ex) {
            throw new ExceptionInInitializerError(ex);
        }
    }

    @DynamicPropertySource
    static void jwtProperties(DynamicPropertyRegistry registry) {
        registry.add("sales.security.issuer", () -> ISSUER);
        registry.add("sales.security.audience", () -> "sales-test");
        registry.add("sales.security.jwk-set-uri", () -> "http://127.0.0.1:" + JWKS.getAddress().getPort() + "/jwks");
        registry.add("sales.security.roles-claim", () -> "roles");
    }

    @AfterAll
    static void stopJwks() {
        JWKS.stop(0);
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private CurrentActorProvider actorProvider;

    @MockitoBean
    private PreDeliveryAccessoryService service;

    @Test
    void workshopJwtRolesCanReadSourceSnapshotOnlyAndAreBlockedFromOtherSalesEndpoints() throws Exception {
        when(service.getSourceSnapshot(eq(REQUEST_ID), eq(null)))
                .thenReturn(new PreDeliverySourceSnapshotResponse(
                        REQUEST_ID,
                        1,
                        CONTRACT_ID,
                        CUSTOMER_ID,
                        STAFF_ID,
                        "RL4BZ3CDX00000001",
                        1,
                        1,
                        OffsetDateTime.of(2026, 12, 19, 10, 0, 0, 0, ZoneOffset.UTC),
                        "PLHD-2026-0001",
                        Map.of("documentType", "ADDENDUM"),
                        "SUBMITTED",
                        null,
                        "sha256:8efc38174160751765b4bdec7b941b09ec3d24dc4c76df2bddefcd8b64e1cea2",
                        List.of(new PreDeliverySourceSnapshotResponse.SourceItem(
                                ITEM_ID, "ACC-CAM-001", "Dashcam", 1, true))));

        for (String workshopRole : List.of("ROLE_SERVICE_ADVISOR", "ROLE_FOREMAN_QC")) {
            String token = sign(List.of(workshopRole));
            mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.salesRequestId").value(REQUEST_ID.toString()));

            mvc.perform(get("/api/v1/sales/accessory-installations/" + REQUEST_ID)
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());

            mvc.perform(post("/api/v1/sales/contracts/" + CONTRACT_ID + "/accessory-installations")
                            .header("Authorization", "Bearer " + token)
                            .contentType("application/json")
                            .content("{}"))
                    .andExpect(status().isForbidden());

            mvc.perform(get("/api/v1/sales/contracts/" + CONTRACT_ID)
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
        }

        // SYSTEM_ADMIN and GENERAL_MANAGER must NOT read source-snapshot
        mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot")
                        .header("Authorization", "Bearer " + sign(List.of("ROLE_SYSTEM_ADMIN"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot")
                        .header("Authorization", "Bearer " + sign(List.of("ROLE_GENERAL_MANAGER"))))
                .andExpect(status().isForbidden());

        // Anonymous must be 401
        mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void converterAndCurrentActorProviderPreserveWorkshopRoles() {
        var converter = new JwtAuthoritiesConverter("roles");
        Jwt jwt = Jwt.withTokenValue("tok")
                .header("alg", "RS256")
                .subject(USER_ID.toString())
                .claim("roles", List.of("ROLE_SERVICE_ADVISOR", "FOREMAN_QC", "UNKNOWN_ROLE"))
                .build();
        var authorities = converter.convert(jwt);
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                USER_ID.toString(), null, authorities));
        SecurityContextHolder.setContext(context);

        CurrentActor actor = actorProvider.current();
        assertThat(actor.userId()).isEqualTo(USER_ID);
        assertThat(actor.roles()).containsExactlyInAnyOrder("SERVICE_ADVISOR", "FOREMAN_QC");
    }

    private static String sign(List<String> roles) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(USER_ID.toString())
                .issuer(ISSUER)
                .audience("sales-test")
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
