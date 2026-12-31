package com.mekong.parts.config;

import com.mekong.parts.controller.JobCardOutboundController;
import com.mekong.parts.dto.ReservationPartResponse;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import com.mekong.parts.controller.PartBackorderController;
import com.mekong.parts.controller.PartCatalogController;
import com.mekong.parts.controller.PartCounterSaleController;
import com.mekong.parts.controller.PartInventoryController;
import com.mekong.parts.controller.PartPurchaseOrderController;
import com.mekong.parts.controller.PartSubstituteController;
import com.mekong.parts.controller.StockInboundController;
import com.mekong.parts.dto.PageResponse;
import com.mekong.parts.dto.PartDetailDTO;
import com.mekong.parts.dto.PartReorderSuggestionDTO;
import com.mekong.parts.dto.PartReservationResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleSummaryResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import com.mekong.parts.service.JobCardOutboundService;
import com.mekong.parts.service.PartBackorderService;
import com.mekong.parts.service.PartCatalogService;
import com.mekong.parts.service.PartCounterSaleService;
import com.mekong.parts.service.PartInventoryService;
import com.mekong.parts.service.PartPurchaseOrderService;
import com.mekong.parts.service.PartSubstituteService;
import com.mekong.parts.service.StockInboundService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.http.MediaType;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {
        PartCatalogController.class,
        PartInventoryController.class,
        StockInboundController.class,
        JobCardOutboundController.class,
        PartBackorderController.class,
        PartPurchaseOrderController.class,
        PartSubstituteController.class,
        PartCounterSaleController.class
})
@Import(SecurityConfig.class)
@TestPropertySource(properties = "parts.security.enabled=true")
@DisplayName("Unit Test: JWT & 11-Role RBAC SecurityConfig")
class PartsSecurityRbacUnitTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtAuthenticationConverter partsJwtAuthenticationConverter;

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private PartCatalogService partCatalogService;

    @MockBean
    private PartInventoryService partInventoryService;

    @MockBean
    private StockInboundService stockInboundService;

    @MockBean
    private JobCardOutboundService jobCardOutboundService;

    @MockBean
    private PartBackorderService partBackorderService;

    @MockBean
    private PartPurchaseOrderService partPurchaseOrderService;

    @MockBean
    private PartSubstituteService partSubstituteService;

    @MockBean
    private PartCounterSaleService partCounterSaleService;

    @Test
    @DisplayName("Public catalog GET /api/v1/parts cho phép truy cập không cần JWT")
    void publicCatalogIsPermittedWithoutToken() throws Exception {
        when(partCatalogService.getPartsCatalog(any(), any(), any())).thenReturn(Page.empty());

        mockMvc.perform(get("/api/v1/parts"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Endpoint nội bộ trả 401 Unauthorized khi thiếu JWT")
    void protectedEndpointsReturn401WithoutJwt() throws Exception {
        mockMvc.perform(get("/api/v1/parts/inventory"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/parts/inventory/reorder-suggestions"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/parts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("CUSTOMER bị chặn 403 Forbidden khi gọi API nội bộ kho/POS")
    void customerIsForbiddenFromInternalEndpoints() throws Exception {
        mockMvc.perform(get("/api/v1/parts/inventory")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/parts/counter-sales")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("TECHNICIAN & FOREMAN_QC được xem phụ tùng Job Card nhưng bị chặn 403 khi xuất kho vật lý")
    void technicianCanReadJobCardPartsButCannotIssue() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        when(jobCardOutboundService.getJobCardParts(jobCardId)).thenReturn(List.of());

        mockMvc.perform(get("/api/v1/parts/job-cards/" + jobCardId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_TECHNICIAN"))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/parts/job-cards/" + jobCardId + "/issue")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_TECHNICIAN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("SERVICE_ADVISOR được reserve theo Job Card nhưng bị chặn 403 khi nhập kho")
    void serviceAdvisorCanReserveButCannotStockIn() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();
        when(jobCardOutboundService.reserveJobCardParts(any(), any()))
                .thenReturn(PartReservationResponseDTO.builder().build());

        mockMvc.perform(post("/api/v1/parts/job-cards/" + jobCardId + "/reserve")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"quotationId\":\"" + UUID.randomUUID() + "\",\"quotationVersion\":1,\"items\":[{\"partNumber\":\"PT-000001\",\"quantity\":1}]}"))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/parts/" + partId + "/stock-in")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("FINANCE_CASHIER & GENERAL_MANAGER được xem báo cáo/POS/PO nhưng bị chặn 403 khi sửa danh mục")
    void financeAndGmHaveReadAndPosAccessButCannotMutateCatalog() throws Exception {
        when(partCounterSaleService.getSales(any(), any(), any(), any(), any(), any()))
                .thenReturn(new PageResponse<>(List.<CounterSaleSummaryResponseDTO>of(), 0, 20, 0, 0, true, true));
        when(partInventoryService.getReorderSuggestions(any(), any(), any(), any()))
                .thenReturn(Page.<PartReorderSuggestionDTO>empty());

        mockMvc.perform(get("/api/v1/parts/counter-sales")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER"))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/parts/inventory/reorder-suggestions")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_GENERAL_MANAGER"))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/parts")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("WAREHOUSE_STAFF có đầy đủ quyền thao tác danh mục, tồn kho, PO và POS")
    void warehouseStaffHasFullOperationalAccess() throws Exception {
        when(partCatalogService.createPart(any())).thenReturn(PartDetailDTO.builder().partNumber("PT-999").build());
        when(partPurchaseOrderService.getPurchaseOrders(any(), any(), any(), any()))
                .thenReturn(Page.<PartPurchaseOrderResponseDTO>empty());
        when(partCounterSaleService.createSale(any()))
                .thenReturn(CounterSaleResponseDTO.builder().saleId(UUID.randomUUID()).build());

        mockMvc.perform(post("/api/v1/parts")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_WAREHOUSE_STAFF")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"partNumber\":\"PT-999\",\"partName\":\"Test\",\"unit\":\"Cái\",\"unitCost\":10000,\"retailPrice\":20000}"))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/v1/parts/purchase-orders")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_WAREHOUSE_STAFF"))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/parts/counter-sales")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_WAREHOUSE_STAFF")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"req-1\",\"warehouseStaffId\":\"" + UUID.randomUUID() + "\",\"items\":[{\"partId\":\"" + UUID.randomUUID() + "\",\"quantity\":1,\"expectedUnitPrice\":" + new BigDecimal("20000") + "}]}"))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("WAREHOUSE_STAFF & SERVICE_ADVISOR được hủy Backorder; TECHNICIAN & CUSTOMER bị chặn 403")
    void backorderCancelRbacAuthorization() throws Exception {
        UUID poId = UUID.randomUUID();
        when(partBackorderService.cancelBackorder(any(), any()))
                .thenReturn(com.mekong.parts.dto.backorder.PartBackorderResponseDTO.builder().poId(poId).build());

        mockMvc.perform(post("/api/v1/parts/backorders/" + poId + "/cancel")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_WAREHOUSE_STAFF"))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/parts/backorders/" + poId + "/cancel")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR"))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/parts/backorders/" + poId + "/cancel")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_TECHNICIAN"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/parts/backorders/" + poId + "/cancel")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("WARRANTY_SPECIALIST được map từ JWT, đọc phụ tùng Job Card & mã thay thế nhưng bị chặn 403 kho/xuất/sửa")
    void warrantySpecialistCanReadSubstitutesAndJobCardPartsButCannotAccessInventoryOrMutate() throws Exception {
        Jwt warrantyJwt = Jwt.withTokenValue("dummy-warranty-jwt")
                .header("alg", "RS256")
                .claim("roles", List.of("ROLE_WARRANTY_SPECIALIST"))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
        var authToken = partsJwtAuthenticationConverter.convert(warrantyJwt);
        assertThat(authToken).isNotNull();
        assertThat(authToken.getAuthorities())
                .extracting(GrantedAuthority::getAuthority)
                .containsExactly("ROLE_WARRANTY_SPECIALIST");

        UUID jobCardId = UUID.randomUUID();
        when(jobCardOutboundService.getJobCardParts(jobCardId)).thenReturn(List.of());
        when(partSubstituteService.getSubstitutesByPartNumber("PT-000001", false)).thenReturn(List.of());

        mockMvc.perform(get("/api/v1/parts/job-cards/" + jobCardId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_WARRANTY_SPECIALIST"))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/parts/code/PT-000001/substitutes")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_WARRANTY_SPECIALIST"))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/parts/inventory")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_WARRANTY_SPECIALIST"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/parts/job-cards/" + jobCardId + "/issue")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_WARRANTY_SPECIALIST")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/parts")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_WARRANTY_SPECIALIST")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"SERVICE_ADVISOR", "FOREMAN_QC", "ADMIN", "SYSTEM_ADMIN",
            "GENERAL_MANAGER", "MANAGER", "GM", "SERVICE_MANAGER", "CAR_SALES_STAFF", "SALES_MANAGER"})
    void workshopBearerReadsOnlyRequestedVersion(String role) throws Exception {
        UUID job = UUID.randomUUID(), quote = UUID.randomUUID();
        String url = "/api/v1/parts/job-cards/" + job;
        when(jwtDecoder.decode("b8")).thenReturn(Jwt.withTokenValue("b8").header("alg", "RS256")
                .claim("roles", List.of("ROLE_" + role)).subject("user").build());
        when(jobCardOutboundService.getReservationParts(job, quote, 2)).thenReturn(List.of(
                new ReservationPartResponse(UUID.randomUUID(), job, quote, 2, UUID.randomUUID(),
                        "PT-000001", "Lọc dầu", 1, 1, ReservationPartResponse.Status.ISSUED)));
        mockMvc.perform(get(url).header("Authorization", "Bearer b8")
                        .param("quotationId", quote.toString()).param("quotationVersion", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].quotationId").value(quote.toString()))
                .andExpect(jsonPath("$.data[0].quotationVersion").value(2))
                .andExpect(jsonPath("$.data[0].quantityIssued").value(1))
                .andExpect(jsonPath("$.data[0].status").value("ISSUED"))
                .andExpect(jsonPath("$.data[0].unitCost").doesNotExist());
        if (List.of("MANAGER", "GM", "SERVICE_MANAGER", "CAR_SALES_STAFF", "SALES_MANAGER").contains(role)) {
            mockMvc.perform(get(url).header("Authorization", "Bearer b8")).andExpect(status().isForbidden());
            mockMvc.perform(get(url + "/backorders").header("Authorization", "Bearer b8")
                            .param("quotationId", quote.toString()).param("quotationVersion", "2"))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void filteredReadRequiresAuthorizedBearer() throws Exception {
        String url = "/api/v1/parts/job-cards/" + UUID.randomUUID()
                + "?quotationId=" + UUID.randomUUID() + "&quotationVersion=1";
        mockMvc.perform(get(url)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(url).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"quotationId={id}", "quotationVersion=2", "quotationId=&quotationVersion=",
            "quotationId=bad&quotationVersion=1", "quotationId={id}&quotationVersion=0",
            "quotationId={id}&quotationVersion=1&quotationVersion=2"})
    void invalidFiltersNeverFallBackToLegacy(String query) throws Exception {
        String url = "/api/v1/parts/job-cards/" + UUID.randomUUID() + "?"
                + query.replace("{id}", UUID.randomUUID().toString());
        mockMvc.perform(get(url).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FOREMAN_QC"))))
                .andExpect(status().isBadRequest());
        org.mockito.Mockito.verifyNoInteractions(jobCardOutboundService);
    }
}
