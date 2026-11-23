package com.mekong.sales;

import com.mekong.sales.service.ContractService;
import com.mekong.sales.security.CurrentActor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(com.mekong.sales.controller.ContractController.class)
@Import({com.mekong.sales.security.SecurityConfig.class,
        com.mekong.sales.security.ApiAccessDeniedHandler.class,
        com.mekong.sales.security.ApiAuthenticationEntryPoint.class})
@ActiveProfiles("dev")
@TestPropertySource(properties = "sales.security.dev-auth-enabled=true")
@org.junit.jupiter.api.Disabled("Legacy contract is being aligned with Sales v2 in P8\u2032")
class ContractControllerTest {
    private static final String BASE = "/api/v1/sales/contracts";
    private static final String ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    @Autowired MockMvc mvc;
    @MockitoBean ContractService service;

    @Test void roleMatrixForEveryEndpoint() throws Exception {
        for (String role : CurrentActor.ALLOWED_ROLES) {
            boolean write = role.equals("CAR_SALES_STAFF") || role.equals("SALES_MANAGER");
            boolean read = write || role.equals("GENERAL_MANAGER") || role.equals("FINANCE_CASHIER");
            mvc.perform(get(BASE).headers(headers(role))).andExpect(status().is(read ? 200 : 403));
            mvc.perform(get(BASE + "/" + ID).headers(headers(role))).andExpect(status().is(read ? 200 : 403));
            mvc.perform(post(BASE).headers(headers(role)).contentType("application/json")
                    .content("{\"quotationId\":\"" + ID + "\"}")).andExpect(status().is(write ? 201 : 403));
            mvc.perform(patch(BASE + "/" + ID).headers(headers(role)).contentType("application/json").content("{}"))
                    .andExpect(status().is(write ? 200 : 403));
            mvc.perform(post(BASE + "/" + ID + "/cancel").headers(headers(role)))
                    .andExpect(status().is(write ? 200 : 403));
        }
    }

    @Test void anonymousAndStaffFilterAndInvalidFields() throws Exception {
        mvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mvc.perform(get(BASE + "?salesStaffId=invalid").headers(headers("CAR_SALES_STAFF"))).andExpect(status().isForbidden());
        for (String name : new String[]{"vin", "customerId", "salesStaffId", "totalPrice", "contractStatus"}) {
            mvc.perform(post(BASE).headers(headers("SALES_MANAGER")).contentType("application/json")
                    .content("{\"quotationId\":\"" + ID + "\",\"" + name + "\":null}")).andExpect(status().isBadRequest());
        }
        mvc.perform(post(BASE).headers(headers("SALES_MANAGER")).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(patch(BASE + "/" + ID).headers(headers("SALES_MANAGER")).contentType("application/json")
                .content("{\"paymentMethod\":null}")).andExpect(status().isBadRequest());
    }

    private static org.springframework.http.HttpHeaders headers(String role) {
        var headers = new org.springframework.http.HttpHeaders();
        headers.set("X-Dev-Role", role);
        headers.set("X-Dev-User-Id", ID);
        return headers;
    }
}
