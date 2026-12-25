package com.mekong.sales;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mekong.sales.controller.VehicleCommercialStatusController;
import com.mekong.sales.dto.request.VehicleCommercialStatusBatchRequest;
import com.mekong.sales.dto.response.VehicleCommercialStatusResponse;
import com.mekong.sales.dto.response.VehicleCommercialStatusResponse.VehicleCommercialStatus;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.VehicleCommercialStatusService;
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
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = VehicleCommercialStatusController.class)
@Import({SecurityConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "sales.security.dev-auth-enabled=false"
})
class VehicleCommercialStatusControllerTest {
    private static final String PATH = "/api/v1/sales/vehicle-commercial-status/batch";
    private static final String USER = "11111111-1111-4111-8111-111111111109";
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

    @Autowired
    MockMvc mvc;

    @MockitoBean
    VehicleCommercialStatusService service;

    @BeforeEach
    void setup() {
        when(service.lookupBatch(any())).thenReturn(List.of(
                new VehicleCommercialStatusResponse("MR0BA8CD4N0239739", VehicleCommercialStatus.HELD)));
    }

    @ParameterizedTest
    @CsvSource({
        "VEHICLE_WAREHOUSE,200",
        "CAR_SALES_STAFF,200",
        "SALES_MANAGER,200",
        "GENERAL_MANAGER,200",
        "FINANCE_CASHIER,200",
        "SERVICE_ADVISOR,200",
        "FOREMAN_QC,200",
        "SYSTEM_ADMIN,403",
        "CUSTOMER,403"
    })
    void enforcesRoleMatrixViaJwt(String role, int expectedStatus) throws Exception {
        String token = sign(List.of(role));
        var result = mvc.perform(post(PATH)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"vins\":[\" mr0ba8cd4n0239739 \",\"MR0BA8CD4N0239739\"]}"))
                .andExpect(status().is(expectedStatus));

        if (expectedStatus == 200) {
            result.andExpect(jsonPath("$.data.length()").value(1))
                    .andExpect(jsonPath("$.data[0].vin").value("MR0BA8CD4N0239739"))
                    .andExpect(jsonPath("$.data[0].salesStatus").value("HELD"));
            var captor = ArgumentCaptor.forClass(VehicleCommercialStatusBatchRequest.class);
            verify(service).lookupBatch(captor.capture());
            org.assertj.core.api.Assertions.assertThat(captor.getValue().normalizedDistinctVins())
                    .containsExactly("MR0BA8CD4N0239739");
        } else {
            verifyNoInteractions(service);
        }
    }

    @Test
    void rejectsAnonymousAndInvalidBatchPayloads() throws Exception {
        mvc.perform(post(PATH)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"vins\":[\"MR0BA8CD4N0239739\"]}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        String token = sign(List.of("VEHICLE_WAREHOUSE"));
        mvc.perform(post(PATH).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"vins\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mvc.perform(post(PATH).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"vins\":[\"INVALID-VIN\"]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        String tooMany = IntStream.range(0, 101)
                .mapToObj(i -> "\"MR0BA8CD4N023" + String.format("%04d", i) + "\"")
                .collect(java.util.stream.Collectors.joining(",", "{\"vins\":[", "]}"));
        mvc.perform(post(PATH).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(tooMany))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        verifyNoInteractions(service);
    }

    private static String sign(List<String> roles) throws Exception {
        var claims = new JWTClaimsSet.Builder()
                .subject(USER)
                .issuer(ISSUER)
                .audience("sales-test")
                .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .claim("roles", roles)
                .build();
        var jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("test-key").type(JOSEObjectType.JWT).build(),
                claims);
        jwt.sign(new RSASSASigner(KEY));
        return jwt.serialize();
    }
}
