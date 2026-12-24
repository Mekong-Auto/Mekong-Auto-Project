package com.mekong.sales;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mekong.sales.controller.SalesReportController;
import com.mekong.sales.dto.response.ContractRevenueReportResponse;
import com.mekong.sales.dto.response.StaffRevenueSourceResponse;
import java.util.List;
import org.springframework.http.MediaType;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.SalesReportService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = SalesReportController.class, properties = {
        "sales.security.dev-auth-enabled=true"
})
@Import({SecurityConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class, GlobalExceptionHandler.class})
@ActiveProfiles("dev")
class SalesReportControllerTest {
    private static final String PATH = "/api/v1/sales/reports/contract-revenue";
    private static final String ACTOR = "11111111-1111-4111-8111-111111111103";

    @Autowired
    MockMvc mvc;

    @MockitoBean
    SalesReportService service;

    @BeforeEach
    void setup() {
        when(service.getContractRevenue(any())).thenReturn(new ContractRevenueReportResponse(
                OffsetDateTime.of(2026, 10, 1, 0, 0, 0, 0, ZoneOffset.UTC),
                OffsetDateTime.of(2026, 11, 1, 0, 0, 0, 0, ZoneOffset.UTC),
                "VND",
                4L,
                new BigDecimal("4850000000.00")));
    }

    @ParameterizedTest
    @CsvSource({
        "SALES_MANAGER,200",
        "GENERAL_MANAGER,200",
        "SYSTEM_ADMIN,200",
        "CAR_SALES_STAFF,403",
        "FINANCE_CASHIER,403",
        "CUSTOMER,403"
    })
    void enforcesRoleMatrix(String role, int expectedStatus) throws Exception {
        var result = mvc.perform(get(PATH)
                        .param("from", "2026-10-01T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z")
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", role))
                .andExpect(status().is(expectedStatus));

        if (expectedStatus == 200) {
            result.andExpect(jsonPath("$.data.currency").value("VND"))
                    .andExpect(jsonPath("$.data.signedContractCount").value(4))
                    .andExpect(jsonPath("$.data.signedContractValue").value(4850000000.00));
        } else {
            verifyNoInteractions(service);
        }
    }

    @Test
    void rejectsAnonymousWith401() throws Exception {
        mvc.perform(get(PATH)
                        .param("from", "2026-10-01T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        verifyNoInteractions(service);
    }

    @Test
    void rejectsMissingInvalidFormatAndInvalidRangeWith400() throws Exception {
        // Missing from/to
        mvc.perform(get(PATH)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "SYSTEM_ADMIN"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Invalid format (missing offset)
        mvc.perform(get(PATH)
                        .param("from", "2026-10-01T00:00:00")
                        .param("to", "2026-11-01T00:00:00Z")
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "SYSTEM_ADMIN"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // from == to (equivalent instants across offsets)
        mvc.perform(get(PATH)
                        .param("from", "2026-10-01T07:00:00+07:00")
                        .param("to", "2026-10-01T00:00:00Z")
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "SYSTEM_ADMIN"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // from > to
        mvc.perform(get(PATH)
                        .param("from", "2026-11-02T00:00:00Z")
                        .param("to", "2026-11-01T00:00:00Z")
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "SYSTEM_ADMIN"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        verifyNoInteractions(service);
    }

    @ParameterizedTest
    @CsvSource({
        "SALES_MANAGER,200",
        "GENERAL_MANAGER,200",
        "SYSTEM_ADMIN,200",
        "CAR_SALES_STAFF,200",
        "FINANCE_CASHIER,403"
    })
    void staffRevenueSourcesEnforcesRoleMatrix(String role, int expectedStatus) throws Exception {
        when(service.getStaffRevenueSources(any())).thenReturn(new StaffRevenueSourceResponse(
                OffsetDateTime.parse("2026-12-01T00:00:00Z"),
                OffsetDateTime.parse("2026-12-25T00:00:00Z"),
                List.of(),
                List.of(),
                List.of()));

        mvc.perform(post("/api/v1/sales/reports/staff-revenue-sources")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"from":"2026-12-01T00:00:00Z","to":"2026-12-25T00:00:00Z","contractIds":[],"reservationIds":[]}
                                """)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", role))
                .andExpect(status().is(expectedStatus));

        if (expectedStatus != 200) {
            verifyNoInteractions(service);
        }
    }
}
