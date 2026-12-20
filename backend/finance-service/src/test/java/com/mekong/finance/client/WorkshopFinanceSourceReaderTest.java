package com.mekong.finance.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.finance.domain.InvoiceItemType;
import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.source.FinanceSourceSnapshot;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.net.SocketTimeoutException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.headerDoesNotExist;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class WorkshopFinanceSourceReaderTest {

    private static final String BASE_URL = "http://workshop.local:8084";
    private final ObjectMapper objectMapper = new ObjectMapper();

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private WorkshopFinanceSourceReader createReader(MockRestServiceServer[] serverHolder) {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        serverHolder[0] = MockRestServiceServer.bindTo(builder).build();
        return new WorkshopFinanceSourceReader(builder.build(), objectMapper);
    }

    @Test
    void readSnapshot_currentWorkshopSchemaWithoutExplicitTaxRate_failsClosedEvenForZeroAmount() {
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader = createReader(holder);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();

        String jobCardJson = """
                {"id":"%s","jobCardNumber":"JC-0001","customerId":"%s","status":"QC_PASSED","currentQuotationId":"%s"}
                """.formatted(jobCardId, customerId, quotationId);
        // Payload đúng schema Workshop hiện tại: không có field taxRate
        String quotationsJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":500000.00,"totalPartsCost":500000.00,"taxAmount":100000.00,"grandTotal":1100000.00,"current":true,"partsItems":"[]","quotationVersion":1,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);

        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andRespond(withSuccess(quotationsJson, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, quotationId))
                .isInstanceOf(FinanceException.class)
                .satisfies(ex -> {
                    FinanceException fe = (FinanceException) ex;
                    assertThat(fe.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(fe.getCode()).isEqualTo("SOURCE_TAX_UNSPECIFIED");
                });

        // Hóa đơn 0đ thiếu taxRate cũng phải fail-closed
        MockRestServiceServer[] holderZero = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader zeroReader = createReader(holderZero);
        String zeroQuotationsJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":0.00,"totalPartsCost":0.00,"taxAmount":0.00,"grandTotal":0.00,"current":true,"partsItems":"[]","quotationVersion":1,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);
        holderZero[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holderZero[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andRespond(withSuccess(zeroQuotationsJson, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> zeroReader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("SOURCE_TAX_UNSPECIFIED");
    }

    @Test
    void readSnapshot_futureContractWithExplicitTaxRate_succeedsAndForwardsBearer() {
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader = createReader(holder);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();

        Jwt jwt = Jwt.withTokenValue("test-jwt-token")
                .header("alg", "RS256")
                .subject(UUID.randomUUID().toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));

        String jobCardJson = """
                {"id":"%s","jobCardNumber":"JC-20261216-0001","customerId":"%s","status":"QC_PASSED","currentQuotationId":"%s"}
                """.formatted(jobCardId, customerId, quotationId);
        // Fixture hợp đồng tương lai (Workshop hiện chưa trả taxRate)
        String quotationsJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":500000.00,"totalPartsCost":500000.00,"taxRate":0.10,"taxAmount":100000.00,"grandTotal":1100000.00,"current":true,"partsItems":"[{\\"partNumber\\":\\"PT-001\\",\\"partName\\":\\"Lọc dầu\\",\\"quantity\\":2,\\"unitPrice\\":250000.00}]","quotationVersion":2,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);

        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer test-jwt-token"))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer test-jwt-token"))
                .andRespond(withSuccess(quotationsJson, MediaType.APPLICATION_JSON));

        FinanceSourceSnapshot snapshot = reader.readSnapshot(
                InvoiceSourceType.SERVICE_REPAIR, jobCardId, quotationId);

        holder[0].verify();
        assertThat(snapshot.sourceVersion()).isEqualTo(2);
        assertThat(snapshot.taxRate()).isEqualByComparingTo("0.10");
        assertThat(snapshot.finalAmount()).isEqualByComparingTo("1100000.00");
        assertThat(snapshot.items()).hasSize(2);
        assertThat(snapshot.items().get(0).itemType()).isEqualTo(InvoiceItemType.LABOR);
        assertThat(snapshot.items().get(1).itemType()).isEqualTo(InvoiceItemType.PART);
    }

    @Test
    void readSnapshot_twoLines005Rate010TotalTax001_failsClosedWithoutRoundingAllocation() {
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader = createReader(holder);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();

        String jobCardJson = """
                {"id":"%s","jobCardNumber":"JC-ROUND","customerId":"%s","status":"QC_PASSED","currentQuotationId":"%s"}
                """.formatted(jobCardId, customerId, quotationId);
        // 2 dòng net 0.05, rate 0.10 -> mỗi dòng thuế 0.01 (tổng thuế dòng 0.02 != thuế tổng 0.01)
        String quotationsJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":0.00,"totalPartsCost":0.10,"taxRate":0.10,"taxAmount":0.01,"grandTotal":0.11,"current":true,"partsItems":"[{\\"partNumber\\":\\"P1\\",\\"partName\\":\\"A\\",\\"quantity\\":1,\\"unitPrice\\":0.05},{\\"partNumber\\":\\"P2\\",\\"partName\\":\\"B\\",\\"quantity\\":1,\\"unitPrice\\":0.05}]","quotationVersion":1,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);

        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andExpect(headerDoesNotExist(HttpHeaders.AUTHORIZATION))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andRespond(withSuccess(quotationsJson, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("INVALID_SOURCE_SNAPSHOT");
    }

    @Test
    void readSnapshot_duplicateCurrentQuotationAndCurrentNotApproved_rejected() {
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader = createReader(holder);

        UUID jobCardId = UUID.randomUUID();
        UUID q1 = UUID.randomUUID();
        UUID q2 = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();

        String jobCardJson = """
                {"id":"%s","jobCardNumber":"JC-DUP","customerId":"%s","status":"QC_PASSED","currentQuotationId":"%s"}
                """.formatted(jobCardId, customerId, q2);
        String dupCurrentJson = """
                [
                  {"id":"%s","jobCardId":"%s","totalLaborCost":100,"totalPartsCost":0,"taxRate":0.10,"taxAmount":10,"grandTotal":110,"current":true,"partsItems":"[]","quotationVersion":1,"status":"APPROVED"},
                  {"id":"%s","jobCardId":"%s","totalLaborCost":200,"totalPartsCost":0,"taxRate":0.10,"taxAmount":20,"grandTotal":220,"current":true,"partsItems":"[]","quotationVersion":2,"status":"APPROVED"}
                ]
                """.formatted(q1, jobCardId, q2, jobCardId);

        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andRespond(withSuccess(dupCurrentJson, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("INVALID_SOURCE_SNAPSHOT");

        // Bản current là DRAFT dù bản cũ APPROVED -> chặn
        MockRestServiceServer[] holder2 = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader2 = createReader(holder2);
        String nonApprovedCurrentJson = """
                [
                  {"id":"%s","jobCardId":"%s","totalLaborCost":100,"totalPartsCost":0,"taxRate":0.10,"taxAmount":10,"grandTotal":110,"current":false,"partsItems":"[]","quotationVersion":1,"status":"APPROVED"},
                  {"id":"%s","jobCardId":"%s","totalLaborCost":200,"totalPartsCost":0,"taxRate":0.10,"taxAmount":20,"grandTotal":220,"current":true,"partsItems":"[]","quotationVersion":2,"status":"DRAFT"}
                ]
                """.formatted(q1, jobCardId, q2, jobCardId);
        holder2[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holder2[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andRespond(withSuccess(nonApprovedCurrentJson, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader2.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("SOURCE_QUOTATION_NOT_APPROVED");
    }

    @Test
    void readSnapshot_jsonNullBodyAndPartsItemsNull_rejected() {
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader = createReader(holder);
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Body là JSON "null"
        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andRespond(withSuccess("null", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("INVALID_SOURCE_RESPONSE");

        // partsItems là JSON "null"
        MockRestServiceServer[] holder2 = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader2 = createReader(holder2);
        String jobCardJson = """
                {"id":"%s","jobCardNumber":"JC-NULL","customerId":"%s","status":"QC_PASSED","currentQuotationId":"%s"}
                """.formatted(jobCardId, UUID.randomUUID(), quotationId);
        String quotationsJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":0,"totalPartsCost":100,"taxRate":0.10,"taxAmount":10,"grandTotal":110,"current":true,"partsItems":"null","quotationVersion":1,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);

        holder2[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holder2[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andRespond(withSuccess(quotationsJson, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader2.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("INVALID_SOURCE_RESPONSE");
    }

    @Test
    void readSnapshot_wrongId_revision_401_403_timeout_malformed() {
        List<HttpStatus> statuses = List.of(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND);
        List<String> expectedCodes = List.of("UPSTREAM_UNAUTHORIZED", "UPSTREAM_FORBIDDEN", "SOURCE_NOT_FOUND");
        for (int i = 0; i < statuses.size(); i++) {
            MockRestServiceServer[] holder = new MockRestServiceServer[1];
            WorkshopFinanceSourceReader reader = createReader(holder);
            UUID jobCardId = UUID.randomUUID();
            holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                    .andRespond(withStatus(statuses.get(i)));

            String expectedCode = expectedCodes.get(i);
            assertThatThrownBy(() -> reader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, null))
                    .isInstanceOf(FinanceException.class)
                    .extracting("code").isEqualTo(expectedCode);
        }

        // Timeout
        MockRestServiceServer[] timeoutHolder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader timeoutReader = createReader(timeoutHolder);
        UUID timeoutId = UUID.randomUUID();
        timeoutHolder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + timeoutId))
                .andRespond(request -> {
                    throw new ResourceAccessException("Read timed out", new SocketTimeoutException("timeout"));
                });
        assertThatThrownBy(() -> timeoutReader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, timeoutId, null))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("SOURCE_UNAVAILABLE");

        // Revision mismatch
        MockRestServiceServer[] revHolder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader revReader = createReader(revHolder);
        UUID jcId = UUID.randomUUID();
        String jcJson = """
                {"id":"%s","jobCardNumber":"JC-REV","customerId":"%s","status":"QC_PASSED","currentQuotationId":"%s"}
                """.formatted(jcId, UUID.randomUUID(), UUID.randomUUID());
        revHolder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jcId))
                .andRespond(withSuccess(jcJson, MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> revReader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jcId, UUID.randomUUID()))
                .isInstanceOf(FinanceException.class)
                .extracting("code").isEqualTo("SOURCE_REVISION_MISMATCH");
    }

    @Test
    void readSnapshot_positiveInspectionFeeWithTax_addsServiceFeeLineAndReconcilesTotals() {
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader = createReader(holder);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();

        String jobCardJson = """
                {"id":"%s","jobCardNumber":"JC-FEE-01","customerId":"%s","status":"QC_PASSED","currentQuotationId":"%s"}
                """.formatted(jobCardId, customerId, quotationId);
        String quotationsJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":500000.00,"totalPartsCost":500000.00,"totalInspectionFee":200000.00,"taxRate":0.10,"taxAmount":120000.00,"grandTotal":1320000.00,"current":true,"partsItems":"[{\\"partNumber\\":\\"PT-001\\",\\"partName\\":\\"Lọc dầu\\",\\"quantity\\":2,\\"unitPrice\\":250000.00}]","quotationVersion":1,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);

        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andRespond(withSuccess(quotationsJson, MediaType.APPLICATION_JSON));

        FinanceSourceSnapshot snapshot = reader.readSnapshot(
                InvoiceSourceType.SERVICE_REPAIR, jobCardId, quotationId);

        holder[0].verify();
        assertThat(snapshot.subtotal()).isEqualByComparingTo("1200000.00");
        assertThat(snapshot.taxRate()).isEqualByComparingTo("0.10");
        assertThat(snapshot.taxAmount()).isEqualByComparingTo("120000.00");
        assertThat(snapshot.finalAmount()).isEqualByComparingTo("1320000.00");
        assertThat(snapshot.items()).hasSize(3);
        var feeItem = snapshot.items().stream()
                .filter(item -> item.itemType() == InvoiceItemType.SERVICE_FEE)
                .findFirst()
                .orElseThrow();
        assertThat(feeItem.description()).isEqualTo("Phí kiểm tra");
        assertThat(feeItem.quantity()).isEqualTo(1);
        assertThat(feeItem.unitPrice()).isEqualByComparingTo("200000.00");
        assertThat(feeItem.taxRate()).isEqualByComparingTo("0.10");
        assertThat(feeItem.taxAmount()).isEqualByComparingTo("20000.00");
        assertThat(feeItem.lineTotal()).isEqualByComparingTo("220000.00");
    }

    @Test
    void readSnapshot_zeroAbsentOrNullInspectionFee_keepsLegacyItemsTotalsAndFingerprint() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        String jobCardJson = """
                {"id":"%s","jobCardNumber":"JC-FEE-00","customerId":"%s","status":"QC_PASSED","currentQuotationId":"%s"}
                """.formatted(jobCardId, customerId, quotationId);

        String absentJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":500000.00,"totalPartsCost":500000.00,"taxRate":0.10,"taxAmount":100000.00,"grandTotal":1100000.00,"current":true,"partsItems":"[]","quotationVersion":1,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);
        String nullJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":500000.00,"totalPartsCost":500000.00,"totalInspectionFee":null,"taxRate":0.10,"taxAmount":100000.00,"grandTotal":1100000.00,"current":true,"partsItems":"[]","quotationVersion":1,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);
        String zeroJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":500000.00,"totalPartsCost":500000.00,"totalInspectionFee":0.00,"taxRate":0.10,"taxAmount":100000.00,"grandTotal":1100000.00,"current":true,"partsItems":"[]","quotationVersion":1,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);

        FinanceSourceSnapshot baseline = readWithPayload(jobCardId, jobCardJson, absentJson);
        FinanceSourceSnapshot nullFee = readWithPayload(jobCardId, jobCardJson, nullJson);
        FinanceSourceSnapshot zeroFee = readWithPayload(jobCardId, jobCardJson, zeroJson);

        for (FinanceSourceSnapshot snap : List.of(baseline, nullFee, zeroFee)) {
            assertThat(snap.subtotal()).isEqualByComparingTo("1000000.00");
            assertThat(snap.taxAmount()).isEqualByComparingTo("100000.00");
            assertThat(snap.finalAmount()).isEqualByComparingTo("1100000.00");
            assertThat(snap.items()).hasSize(2);
            assertThat(snap.items()).noneMatch(i -> i.itemType() == InvoiceItemType.SERVICE_FEE);
            assertThat(snap.sourceFingerprint()).isEqualTo(baseline.sourceFingerprint());
        }
    }

    @Test
    void readSnapshot_mismatchedGrandTotalWithInspectionFee_returns422InvalidSourceSnapshot() {
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader = createReader(holder);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        String jobCardJson = """
                {"id":"%s","jobCardNumber":"JC-FEE-BAD","customerId":"%s","status":"QC_PASSED","currentQuotationId":"%s"}
                """.formatted(jobCardId, UUID.randomUUID(), quotationId);
        // grandTotal thiếu 200000.00 + 20000.00 thuế của inspectionFee -> phải 422 INVALID_SOURCE_SNAPSHOT
        String mismatchedJson = """
                [{"id":"%s","jobCardId":"%s","totalLaborCost":500000.00,"totalPartsCost":500000.00,"totalInspectionFee":200000.00,"taxRate":0.10,"taxAmount":100000.00,"grandTotal":1100000.00,"current":true,"partsItems":"[]","quotationVersion":1,"status":"APPROVED"}]
                """.formatted(quotationId, jobCardId);

        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andRespond(withSuccess(mismatchedJson, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, null))
                .isInstanceOf(FinanceException.class)
                .satisfies(ex -> {
                    FinanceException fe = (FinanceException) ex;
                    assertThat(fe.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(fe.getCode()).isEqualTo("INVALID_SOURCE_SNAPSHOT");
                });
    }

    private FinanceSourceSnapshot readWithPayload(UUID jobCardId, String jobCardJson, String quotationsJson) {
        MockRestServiceServer[] holder = new MockRestServiceServer[1];
        WorkshopFinanceSourceReader reader = createReader(holder);
        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId))
                .andRespond(withSuccess(jobCardJson, MediaType.APPLICATION_JSON));
        holder[0].expect(requestTo(BASE_URL + "/api/v1/services/job-cards/" + jobCardId + "/quotations"))
                .andRespond(withSuccess(quotationsJson, MediaType.APPLICATION_JSON));
        FinanceSourceSnapshot snapshot = reader.readSnapshot(InvoiceSourceType.SERVICE_REPAIR, jobCardId, null);
        holder[0].verify();
        return snapshot;
    }
}
