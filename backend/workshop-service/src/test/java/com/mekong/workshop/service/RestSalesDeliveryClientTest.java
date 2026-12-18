package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.OffsetDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

class RestSalesDeliveryClientTest {
    private static final UUID HANDOVER_ID =
            UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");

    @Test
    void parsesListAndDetailEnvelopesAndForwardsQueryAndAuthorization() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://sales.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        OffsetDateTime from = OffsetDateTime.parse("2026-12-01T10:00:00+07:00");
        OffsetDateTime to = OffsetDateTime.parse("2026-12-02T10:00:00+07:00");
        String vin = "1HGCM82633A004352";
        String delivery = deliveryJson();
        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries"
                + "?page=1&pageSize=10&updatedFrom=2026-12-01T10%3A00%2B07%3A00"
                + "&updatedTo=2026-12-02T10%3A00%2B07%3A00&vin=1HGCM82633A004352"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(queryParam("updatedFrom", "2026-12-01T10%3A00%2B07%3A00"))
                .andExpect(queryParam("updatedTo", "2026-12-02T10%3A00%2B07%3A00"))
                .andExpect(queryParam("vin", vin))
                .andExpect(header("Authorization", "Bearer caller-token"))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("""
                                {"data":[%s],"meta":{"page":1,"pageSize":10,"total":1,"totalPages":1}}
                                """.formatted(delivery)));
        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries/" + HANDOVER_ID))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", "Bearer caller-token"))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"data\":" + delivery + "}"));

        RequestContextHolder.setRequestAttributes(requestAttributes());
        try {
            RestSalesDeliveryClient client = client(builder);
            var page = client.getDeliveries(1, 10, from, to, vin);
            var detail = client.getDelivery(HANDOVER_ID);

            assertEquals(1, page.data().size());
            assertEquals(1, page.meta().totalPages());
            assertEquals(HANDOVER_ID, page.data().get(0).handoverId());
            assertEquals("COROLLA-CROSS", page.data().get(0).vehicleInfo().modelCode());
            assertEquals(HANDOVER_ID, detail.handoverId());
            assertEquals("REG-123", detail.licensePlate());
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
        server.verify();
    }

    @Test
    void mapsVehicleUnavailableAndSingleHandoverNotFoundPreservingSalesCodes() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://sales.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries"
                        + "?page=1&pageSize=5"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"status\":503,\"code\":\"VEHICLE_SERVICE_UNAVAILABLE\","
                                + "\"message\":\"private upstream details\"}"));
        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries/" + HANDOVER_ID))
                .andRespond(withStatus(HttpStatus.NOT_FOUND)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"status\":404,\"code\":\"HANDOVER_NOT_FOUND\","
                                + "\"message\":\"not found\"}"));

        RestSalesDeliveryClient client = client(builder);
        BusinessException unavailable = assertThrows(BusinessException.class,
                () -> client.getDeliveries(1, 5, null, null, null));
        BusinessException notFound = assertThrows(BusinessException.class,
                () -> client.getDelivery(HANDOVER_ID));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, unavailable.getStatus());
        assertEquals("VEHICLE_SERVICE_UNAVAILABLE", unavailable.getCode());
        assertEquals("Sales delivery source is temporarily unavailable.", unavailable.getReason());
        assertEquals(HttpStatus.NOT_FOUND, notFound.getStatus());
        assertEquals("HANDOVER_NOT_FOUND", notFound.getCode());
        server.verify();
    }

    @Test
    void mapsMalformedEnvelopeAndRemoteAuthorizationStatuses() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://sales.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries"
                        + "?page=1&pageSize=5"))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"data\":{},\"meta\":{}}"));
        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries/" + HANDOVER_ID))
                .andRespond(withStatus(HttpStatus.FORBIDDEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"status\":403,\"code\":\"FORBIDDEN\"}"));
        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries"
                        + "?page=1&pageSize=5"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"status\":401,\"code\":\"UNAUTHORIZED\"}"));
        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries"
                        + "?page=1&pageSize=5"))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{invalid json"));

        RestSalesDeliveryClient client = client(builder);
        BusinessException malformed = assertThrows(BusinessException.class,
                () -> client.getDeliveries(1, 5, null, null, null));
        BusinessException forbidden = assertThrows(BusinessException.class,
                () -> client.getDelivery(HANDOVER_ID));
        BusinessException unauthorized = assertThrows(BusinessException.class,
                () -> client.getDeliveries(1, 5, null, null, null));
        BusinessException malformedJson = assertThrows(BusinessException.class,
                () -> client.getDeliveries(1, 5, null, null, null));

        assertEquals(HttpStatus.BAD_GATEWAY, malformed.getStatus());
        assertEquals("SALES_RESPONSE_INVALID", malformed.getCode());
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatus());
        assertEquals("FORBIDDEN", forbidden.getCode());
        assertEquals(HttpStatus.UNAUTHORIZED, unauthorized.getStatus());
        assertEquals("UNAUTHORIZED", unauthorized.getCode());
        assertEquals(HttpStatus.BAD_GATEWAY, malformedJson.getStatus());
        assertEquals("SALES_RESPONSE_INVALID", malformedJson.getCode());
        server.verify();
    }

    @Test
    void mapsUnreachableSalesToServiceUnavailable() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://sales.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries"
                        + "?page=1&pageSize=5"))
                .andRespond(request -> {
                    throw new java.io.IOException("Connection refused");
                });

        BusinessException exception = assertThrows(BusinessException.class,
                () -> client(builder).getDeliveries(1, 5, null, null, null));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, exception.getStatus());
        assertEquals("SALES_SERVICE_UNAVAILABLE", exception.getCode());
        server.verify();
    }

    private RestSalesDeliveryClient client(RestClient.Builder builder) {
        return new RestSalesDeliveryClient(builder.build(), new ObjectMapper().findAndRegisterModules());
    }

    private ServletRequestAttributes requestAttributes() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer caller-token");
        return new ServletRequestAttributes(request);
    }

    private String deliveryJson() {
        return """
                {
                  "handoverId":"%s",
                  "contractId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
                  "handoverStatus":"COMPLETED",
                  "vin":"1HGCM82633A004352",
                  "handoverDate":"2026-12-17T10:00:00+07:00",
                  "odometerAtHandover":120,
                  "handoverUpdatedAt":"2026-12-17T10:30:00+07:00",
                  "contractBuyer":{
                    "salesCustomerId":"cccccccc-cccc-4ccc-8ccc-cccccccccccc",
                    "identityUserId":"dddddddd-dddd-4ddd-8ddd-dddddddddddd",
                    "fullName":"Buyer name",
                    "phone":"0900000000"
                  },
                  "licensePlate":"REG-123",
                  "vehicleInfo":{
                    "modelId":1,
                    "modelCode":"COROLLA-CROSS",
                    "modelName":"Corolla Cross",
                    "variantId":2,
                    "variantName":"Hybrid"
                  },
                  "ownershipStatus":"BUYER_AT_HANDOVER_ONLY",
                  "warrantyPolicyStatus":"NOT_AVAILABLE_IN_SALES"
                }
                """.formatted(HANDOVER_ID);
    }
}
