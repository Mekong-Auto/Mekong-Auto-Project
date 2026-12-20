package com.mekong.finance.client;

import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.source.FinanceSourceSnapshot;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.net.SocketTimeoutException;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class PartsFinanceSourceReaderTest {

    private static final String BASE_URL = "http://parts.local:8085";

    private PartsFinanceSourceReader createReader(MockRestServiceServer[] holder) {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        holder[0] = MockRestServiceServer.bindTo(builder).build();
        return new PartsFinanceSourceReader(builder.build());
    }

    @Test
    void readSnapshot_realPartsPayloadWithNullCustomer_failsClosedOnMissingTax() {
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        PartsFinanceSourceReader reader = createReader(holder);

        UUID saleId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        String payload = """
                {
                  "success": true,
                  "message": "Lấy thông tin chi tiết phiếu bán lẻ thành công",
                  "data": {
                    "saleId": "%s",
                    "saleNumber": "POS-0001",
                    "requestId": "req-1",
                    "customerId": null,
                    "warehouseStaffId": "%s",
                    "totalAmount": 500000.00,
                    "items": [
                      {
                        "itemId": "%s",
                        "partId": "%s",
                        "partNumber": "PT-100",
                        "partName": "Má phanh trước",
                        "unit": "Bộ",
                        "quantity": 2,
                        "unitPrice": 250000.00,
                        "totalPrice": 500000.00
                      }
                    ]
                  }
                }
                """.formatted(saleId, staffId, UUID.randomUUID(), UUID.randomUUID());

        holder[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(payload, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null))
                .isInstanceOf(FinanceException.class)
                .satisfies(ex -> {
                    FinanceException fe = (FinanceException) ex;
                    assertThat(fe.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(fe.getCode()).isEqualTo("SOURCE_TAX_UNSPECIFIED");
                });
        holder[0].verify();
    }

    @Test
    void readSnapshot_futureContractWithExplicitTaxAndWalkInCustomer_succeedsAndFingerprintReflectsItems() {
        MockRestServiceServer[] holder1 = new MockRestServiceServer[1];
        PartsFinanceSourceReader reader1 = createReader(holder1);
        MockRestServiceServer[] holder2 = new MockRestServiceServer[1];
        PartsFinanceSourceReader reader2 = createReader(holder2);

        UUID saleId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        String payloadA = """
                {
                  "success": true,
                  "data": {
                    "saleId": "%s",
                    "saleNumber": "POS-FUT-1",
                    "customerId": null,
                    "warehouseStaffId": "%s",
                    "subtotal": 100000.00,
                    "taxRate": 0.10,
                    "taxAmount": 10000.00,
                    "totalAmount": 110000.00,
                    "items": [{"partNumber":"P1","partName":"Lọc dầu","quantity":1,"unitPrice":100000.00,"totalPrice":100000.00}]
                  }
                }
                """.formatted(saleId, staffId);
        String payloadB = """
                {
                  "success": true,
                  "data": {
                    "saleId": "%s",
                    "saleNumber": "POS-FUT-1",
                    "customerId": null,
                    "warehouseStaffId": "%s",
                    "subtotal": 100000.00,
                    "taxRate": 0.10,
                    "taxAmount": 10000.00,
                    "totalAmount": 110000.00,
                    "items": [{"partNumber":"P2","partName":"Lọc gió","quantity":1,"unitPrice":100000.00,"totalPrice":100000.00}]
                  }
                }
                """.formatted(saleId, staffId);

        holder1[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andRespond(withSuccess(payloadA, MediaType.APPLICATION_JSON));
        holder2[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andRespond(withSuccess(payloadB, MediaType.APPLICATION_JSON));

        FinanceSourceSnapshot snapA = reader1.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null);
        FinanceSourceSnapshot snapB = reader2.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null);

        assertThat(snapA.customerId()).isNull();
        assertThat(snapA.finalAmount()).isEqualByComparingTo("110000.00");
        assertThat(snapA.sourceFingerprint()).isNotEqualTo(snapB.sourceFingerprint());
    }

    @Test
    void readSnapshot_twoLines005Rate010TotalTax001_andGrossNetAmbiguity_failClosed() {
        // 2 dòng 0.05, rate 0.10, thuế tổng 0.01 -> fail-closed
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        PartsFinanceSourceReader reader = createReader(holder);
        UUID saleId = UUID.randomUUID();
        String roundingConflict = """
                {
                  "success": true,
                  "data": {
                    "saleId": "%s",
                    "saleNumber": "POS-ROUND",
                    "warehouseStaffId": "%s",
                    "subtotal": 0.10,
                    "taxRate": 0.10,
                    "taxAmount": 0.01,
                    "totalAmount": 0.11,
                    "items": [
                      {"partNumber":"P1","partName":"A","quantity":1,"unitPrice":0.05,"totalPrice":0.05},
                      {"partNumber":"P2","partName":"B","quantity":1,"unitPrice":0.05,"totalPrice":0.05}
                    ]
                  }
                }
                """.formatted(saleId, UUID.randomUUID());
        holder[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andRespond(withSuccess(roundingConflict, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("INVALID_SOURCE_SNAPSHOT");

        // Gross/Net không rõ (item totalPrice đã gồm VAT 110000 nhưng subtotal là 100000) -> không cộng VAT lần 2
        MockRestServiceServer[] holder2 = new MockRestServiceServer[1];
        PartsFinanceSourceReader reader2 = createReader(holder2);
        String ambiguousGrossNet = """
                {
                  "success": true,
                  "data": {
                    "saleId": "%s",
                    "saleNumber": "POS-GROSS",
                    "warehouseStaffId": "%s",
                    "subtotal": 100000.00,
                    "taxRate": 0.10,
                    "taxAmount": 10000.00,
                    "totalAmount": 110000.00,
                    "items": [
                      {"partNumber":"P1","partName":"A","quantity":1,"unitPrice":110000.00,"totalPrice":110000.00}
                    ]
                  }
                }
                """.formatted(saleId, UUID.randomUUID());
        holder2[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andRespond(withSuccess(ambiguousGrossNet, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader2.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("INVALID_SOURCE_SNAPSHOT");
    }

    @Test
    void readSnapshot_nullBody_nullItems_wrongId_401_403_timeout() {
        UUID saleId = UUID.randomUUID();

        // JSON "null"
        MockRestServiceServer[] hNull = new MockRestServiceServer[1];
        PartsFinanceSourceReader rNull = createReader(hNull);
        hNull[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andRespond(withSuccess("null", MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> rNull.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("INVALID_SOURCE_RESPONSE");

        // items null
        MockRestServiceServer[] hItemsNull = new MockRestServiceServer[1];
        PartsFinanceSourceReader rItemsNull = createReader(hItemsNull);
        hItemsNull[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andRespond(withSuccess("""
                        {"success":true,"data":{"saleId":"%s","saleNumber":"POS-N","totalAmount":0,"items":null}}
                        """.formatted(saleId), MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> rItemsNull.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("INVALID_SOURCE_SNAPSHOT");

        // 401 & 403 & timeout
        MockRestServiceServer[] h401 = new MockRestServiceServer[1];
        PartsFinanceSourceReader r401 = createReader(h401);
        h401[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED));
        assertThatThrownBy(() -> r401.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("UPSTREAM_UNAUTHORIZED");

        MockRestServiceServer[] h403 = new MockRestServiceServer[1];
        PartsFinanceSourceReader r403 = createReader(h403);
        h403[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andRespond(withStatus(HttpStatus.FORBIDDEN));
        assertThatThrownBy(() -> r403.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("UPSTREAM_FORBIDDEN");

        MockRestServiceServer[] hTimeout = new MockRestServiceServer[1];
        PartsFinanceSourceReader rTimeout = createReader(hTimeout);
        hTimeout[0].expect(requestTo(BASE_URL + "/api/v1/parts/counter-sales/" + saleId))
                .andRespond(req -> {
                    throw new ResourceAccessException("timeout", new SocketTimeoutException("timeout"));
                });
        assertThatThrownBy(() -> rTimeout.readSnapshot(InvoiceSourceType.PARTS_RETAIL, saleId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("SOURCE_UNAVAILABLE");
    }
}
