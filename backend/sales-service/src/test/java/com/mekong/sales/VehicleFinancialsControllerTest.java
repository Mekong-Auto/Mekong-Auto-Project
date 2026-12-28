package com.mekong.sales;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mekong.sales.controller.VehicleFinancialsController;
import com.mekong.sales.dto.request.ConfirmVehicleFinancialsRequest;
import com.mekong.sales.dto.request.ConfirmVehicleFinancialsRequest.PriceBasis;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.VehicleFinancialsService;
import com.mekong.sales.service.VehicleFinancialsService.VehicleFinancials;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = VehicleFinancialsController.class, properties = {
        "sales.security.dev-auth-enabled=true"
})
@Import({SecurityConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class,
        CurrentActorProvider.class, GlobalExceptionHandler.class})
@ActiveProfiles("dev")
class VehicleFinancialsControllerTest {
    private static final UUID CONTRACT = UUID.fromString("c1000000-0000-4000-8000-000000000001");
    private static final String ACTOR = "11111111-1111-4111-8111-111111111106";
    private static final String PATH = "/api/v1/sales/contracts/" + CONTRACT + "/vehicle-financials";

    @Autowired
    MockMvc mvc;

    @MockitoBean
    VehicleFinancialsService service;

    @Test
    void financeCashierCanConfirmWithDocumentAmounts() throws Exception {
        var result = new VehicleFinancials(CONTRACT, "RL4BY9F38T0001001", new BigDecimal("502727273.00"),
                new BigDecimal("50272727.00"), new BigDecimal("472600000.00"), "PN-2026-0001", "HDB-2026-0001",
                PriceBasis.INCLUDES_VAT, UUID.fromString(ACTOR), OffsetDateTime.parse("2026-12-23T02:00:00Z"));
        when(service.confirm(eq(CONTRACT), any(ConfirmVehicleFinancialsRequest.class), eq(UUID.fromString(ACTOR))))
                .thenReturn(result);

        mvc.perform(put(PATH)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "FINANCE_CASHIER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "saleBeforeVat": 502727273.00,
                                  "vatAmount": 50272727.00,
                                  "salesDocumentReference": "HDB-2026-0001",
                                  "contractPriceBasis": "INCLUDES_VAT"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.saleBeforeVat").value(502727273.00))
                .andExpect(jsonPath("$.data.vatAmount").value(50272727.00));

        verify(service).confirm(eq(CONTRACT),
                eq(new ConfirmVehicleFinancialsRequest(new BigDecimal("502727273.00"),
                        new BigDecimal("50272727.00"), null, "HDB-2026-0001", PriceBasis.INCLUDES_VAT)),
                eq(UUID.fromString(ACTOR)));
    }

    @Test
    void financeCashierCanConfirmWithAutoVatRate() throws Exception {
        var result = new VehicleFinancials(CONTRACT, "RL4BY9F38T0001001", new BigDecimal("502727272.73"),
                new BigDecimal("50272727.27"), new BigDecimal("472600000.00"), "PN-2026-0001", "HDB-2026-0001",
                PriceBasis.INCLUDES_VAT, UUID.fromString(ACTOR), OffsetDateTime.parse("2026-12-23T02:00:00Z"));
        when(service.confirm(eq(CONTRACT), any(ConfirmVehicleFinancialsRequest.class), eq(UUID.fromString(ACTOR))))
                .thenReturn(result);

        mvc.perform(put(PATH)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "FINANCE_CASHIER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "vatRate": 0.10,
                                  "salesDocumentReference": "HDB-2026-0001",
                                  "contractPriceBasis": "INCLUDES_VAT"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.saleBeforeVat").value(502727272.73))
                .andExpect(jsonPath("$.data.vatAmount").value(50272727.27));

        verify(service).confirm(eq(CONTRACT),
                eq(new ConfirmVehicleFinancialsRequest(null, null, new BigDecimal("0.10"),
                        "HDB-2026-0001", PriceBasis.INCLUDES_VAT)),
                eq(UUID.fromString(ACTOR)));
    }

    @Test
    void rejectsMixedDocumentAndAutoVatInputsWithValidationError() throws Exception {
        mvc.perform(put(PATH)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "FINANCE_CASHIER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "saleBeforeVat": 502727273.00,
                                  "vatAmount": 50272727.00,
                                  "vatRate": 0.10,
                                  "salesDocumentReference": "HDB-2026-0001",
                                  "contractPriceBasis": "INCLUDES_VAT"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        verifyNoInteractions(service);
    }

    @Test
    void rejectsMissingAmountsAndVatRateWithValidationError() throws Exception {
        mvc.perform(put(PATH)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "FINANCE_CASHIER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "salesDocumentReference": "HDB-2026-0001",
                                  "contractPriceBasis": "INCLUDES_VAT"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        verifyNoInteractions(service);
    }

    @Test
    void rejectsOutOfRangeVatRateWithValidationError() throws Exception {
        mvc.perform(put(PATH)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "FINANCE_CASHIER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "vatRate": 10,
                                  "salesDocumentReference": "HDB-2026-0001",
                                  "contractPriceBasis": "INCLUDES_VAT"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        verifyNoInteractions(service);
    }

    @Test
    void rejectsNonFinanceCashierRole() throws Exception {
        mvc.perform(put(PATH)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "CAR_SALES_STAFF")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "vatRate": 0.10,
                                  "salesDocumentReference": "HDB-2026-0001",
                                  "contractPriceBasis": "INCLUDES_VAT"
                                }
                                """))
                .andExpect(status().isForbidden());

        verifyNoInteractions(service);
    }

    @Test
    void acceptsTrailingZeroVatRateLike008250AndDelegatesToService() throws Exception {
        var result = new VehicleFinancials(CONTRACT, "RL4BY9F38T0001001", new BigDecimal("1000000000.00"),
                new BigDecimal("82500000.00"), new BigDecimal("900000000.00"), "PN-2026-0004", "HDB-2026-0004",
                PriceBasis.INCLUDES_VAT, UUID.fromString(ACTOR), OffsetDateTime.parse("2026-12-23T02:00:00Z"));
        when(service.confirm(eq(CONTRACT), any(ConfirmVehicleFinancialsRequest.class), eq(UUID.fromString(ACTOR))))
                .thenReturn(result);

        mvc.perform(put(PATH)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "FINANCE_CASHIER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "vatRate": 0.08250,
                                  "salesDocumentReference": "HDB-2026-0004",
                                  "contractPriceBasis": "INCLUDES_VAT"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.saleBeforeVat").value(1000000000.00))
                .andExpect(jsonPath("$.data.vatAmount").value(82500000.00));

        verify(service).confirm(eq(CONTRACT),
                eq(new ConfirmVehicleFinancialsRequest(null, null, new BigDecimal("0.08250"),
                        "HDB-2026-0004", PriceBasis.INCLUDES_VAT)),
                eq(UUID.fromString(ACTOR)));
    }

    @Test
    void rejectsNegativeDocumentAmountWithValidationError() throws Exception {
        mvc.perform(put(PATH)
                        .header("X-Dev-User-Id", ACTOR)
                        .header("X-Dev-Role", "FINANCE_CASHIER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "saleBeforeVat": -1.00,
                                  "vatAmount": 0.00,
                                  "salesDocumentReference": "HDB-2026-0001",
                                  "contractPriceBasis": "BEFORE_VAT"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        verifyNoInteractions(service);
    }
}
