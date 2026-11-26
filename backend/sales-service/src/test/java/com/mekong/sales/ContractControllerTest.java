package com.mekong.sales;

import com.mekong.sales.dto.response.ContractItemResponse;
import com.mekong.sales.dto.response.ContractResponse;
import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.service.ContractService;
import com.mekong.sales.security.CurrentActor;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(com.mekong.sales.controller.ContractController.class)
@Import({com.mekong.sales.security.SecurityConfig.class,
        com.mekong.sales.security.ApiAccessDeniedHandler.class,
        com.mekong.sales.security.ApiAuthenticationEntryPoint.class})
@ActiveProfiles("dev")
@TestPropertySource(properties = "sales.security.dev-auth-enabled=true")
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
                    .content("{\"reservationId\":\"" + ID + "\"}")).andExpect(status().is(write ? 201 : 403));
            mvc.perform(patch(BASE + "/" + ID).headers(headers(role)).contentType("application/json").content("{}"))
                    .andExpect(status().is(write ? 200 : 403));
        }
    }

    @Test void anonymousAndStaffFilterAndInvalidFields() throws Exception {
        mvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mvc.perform(post(BASE + "/" + ID + "/cancel").headers(headers("SALES_MANAGER")))
                .andExpect(status().isNotFound());
        mvc.perform(get(BASE + "?salesStaffId=invalid").headers(headers("CAR_SALES_STAFF"))).andExpect(status().isForbidden());
        for (String name : new String[]{"vin", "customerId", "salesStaffId", "totalPrice", "contractStatus"}) {
            mvc.perform(post(BASE).headers(headers("SALES_MANAGER")).contentType("application/json")
                    .content("{\"reservationId\":\"" + ID + "\",\"" + name + "\":null}")).andExpect(status().isBadRequest());
        }
        mvc.perform(post(BASE).headers(headers("SALES_MANAGER")).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(patch(BASE + "/" + ID).headers(headers("SALES_MANAGER")).contentType("application/json")
                .content("{\"paymentMethodExpected\":null}")).andExpect(status().isBadRequest());
    }

    @Test void createAndGetReturnSnapshotItems() throws Exception {
        UUID contractId = UUID.fromString(ID);
        UUID itemId = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
        var snapshotItems = List.of(
                new ContractItemResponse(itemId, ContractItemType.VEHICLE, "Xe theo báo giá BG-2026-0001",
                        1, new BigDecimal("1000.00"), new BigDecimal("50.00"), new BigDecimal("950.00"), null),
                new ContractItemResponse(UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc"),
                        ContractItemType.ACCESSORY, "Tổng phụ kiện theo báo giá",
                        1, new BigDecimal("25.00"), new BigDecimal("0.00"), new BigDecimal("25.00"), null));
        var response = new ContractResponse(contractId, "HDMB-2026-0001", UUID.randomUUID(), contractId,
                UUID.randomUUID(), UUID.randomUUID(), null, contractId, "MR0BA8CD4N0024201",
                new BigDecimal("975.00"), new BigDecimal("0.00"), ContractStatus.DRAFT,
                ContractPaymentMethod.CASH, null, false, snapshotItems, null, null);
        when(service.create(any())).thenReturn(response);
        when(service.get(contractId)).thenReturn(response);

        mvc.perform(post(BASE).headers(headers("CAR_SALES_STAFF")).contentType("application/json")
                        .content("{\"reservationId\":\"" + ID + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.items.length()").value(2))
                .andExpect(jsonPath("$.data.items[0].itemType").value("VEHICLE"))
                .andExpect(jsonPath("$.data.items[0].itemName").value("Xe theo báo giá BG-2026-0001"))
                .andExpect(jsonPath("$.data.items[0].lineTotal").value(950.00))
                .andExpect(jsonPath("$.data.items[1].itemType").value("ACCESSORY"));

        mvc.perform(get(BASE + "/" + ID).headers(headers("CAR_SALES_STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(2))
                .andExpect(jsonPath("$.data.items[0].id").value(itemId.toString()))
                .andExpect(jsonPath("$.data.items[1].lineTotal").value(25.00));
    }

    private static org.springframework.http.HttpHeaders headers(String role) {
        var headers = new org.springframework.http.HttpHeaders();
        headers.set("X-Dev-Role", role);
        headers.set("X-Dev-User-Id", ID);
        return headers;
    }
}
