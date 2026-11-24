package com.mekong.sales;

import com.mekong.sales.controller.VehicleHandoverController;
import com.mekong.sales.dto.request.HandoverListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.HandoverResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.VehicleHandoverService;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = VehicleHandoverController.class, properties = {
    "sales.security.dev-auth-enabled=true", "sales.features.vehicle-handovers-enabled=true"
})
@Import({SecurityConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class})
@ActiveProfiles("dev")
class VehicleHandoverControllerTest {
    private static final String BASE = "/api/v1/sales";
    private static final UUID ID = UUID.randomUUID();
    private static final UUID CONTRACT = UUID.randomUUID();
    private static final String DETAIL = BASE + "/vehicle-handovers/" + ID;
    private static final String CREATE = BASE + "/contracts/" + CONTRACT + "/vehicle-handover";
    @Autowired MockMvc mvc;
    @MockitoBean VehicleHandoverService service;

    @Test void explicitPathVariablesAndListBindingReachService() throws Exception {
        var result = new HandoverResponse(ID, CONTRACT, "MR0BA8CD4N0024202", null, HandoverStatus.DRAFT,
                null, 1, null, null, null, null);
        var query = new HandoverListRequest(2, 3, CONTRACT, null, HandoverStatus.DRAFT);
        when(service.list(query)).thenReturn(new ApiResponse<>(List.of(), null, new PaginationMeta(2, 3, 4, 2)));
        when(service.get(ID)).thenReturn(result);
        when(service.create(eq(CONTRACT), any())).thenReturn(new VehicleHandoverService.Creation(result, true),
                new VehicleHandoverService.Creation(result, false));
        when(service.patch(eq(ID), any())).thenReturn(result);
        when(service.complete(ID)).thenReturn(result);
        mvc.perform(auth(get(BASE + "/vehicle-handovers").param("page", "2").param("pageSize", "3")
                .param("contractId", CONTRACT.toString()).param("status", "DRAFT"), "CUSTOMER"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.meta.page").value(2));
        mvc.perform(auth(get(DETAIL), "FINANCE_CASHIER")).andExpect(status().isOk());
        mvc.perform(auth(post(CREATE), "CAR_SALES_STAFF").content("{}").contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isCreated());
        mvc.perform(auth(post(CREATE), "CAR_SALES_STAFF").content("{}").contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk());
        mvc.perform(auth(patch(DETAIL), "SALES_MANAGER").content("{}").contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk());
        mvc.perform(auth(post(DETAIL + "/complete"), "CAR_SALES_STAFF")).andExpect(status().isOk());
        mvc.perform(auth(post(DETAIL + "/complete"), "SALES_MANAGER")).andExpect(status().isOk());
        verify(service).list(query);
        verify(service).get(ID);
        verify(service, times(2)).create(eq(CONTRACT), any());
        verify(service).patch(eq(ID), any());
        verify(service, times(2)).complete(ID);
    }

    @ParameterizedTest
    @CsvSource({"GENERAL_MANAGER,200", "FINANCE_CASHIER,200", "SYSTEM_ADMIN,403", "CUSTOMER,200"})
    void readonlyRolesAndAdminCannotWrite(String role, int read) throws Exception {
        mvc.perform(auth(get(DETAIL), role)).andExpect(status().is(read));
        mvc.perform(auth(post(CREATE), role)).andExpect(status().isForbidden());
        mvc.perform(auth(patch(DETAIL), role)).andExpect(status().isForbidden());
        mvc.perform(auth(post(DETAIL + "/complete"), role)).andExpect(status().isForbidden());
        verify(service, never()).complete(any());
    }

    @Test void rejectsAnonymousInvalidIdsAndInvalidPage() throws Exception {
        mvc.perform(get(DETAIL)).andExpect(status().isUnauthorized());
        mvc.perform(auth(get(BASE + "/vehicle-handovers/invalid"), "SALES_MANAGER"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mvc.perform(auth(get(BASE + "/vehicle-handovers").param("pageSize", "101"), "SALES_MANAGER"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    private static MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, String role) {
        return request.header("X-Dev-User-Id", "11111111-1111-4111-8111-111111111103")
                .header("X-Dev-Role", role);
    }
}
