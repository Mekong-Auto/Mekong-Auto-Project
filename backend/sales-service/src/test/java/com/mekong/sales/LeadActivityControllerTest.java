package com.mekong.sales;

import com.mekong.sales.controller.LeadActivityController;
import com.mekong.sales.dto.request.CreateLeadActivityRequest;
import com.mekong.sales.exception.LeadActivityException;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.LeadActivityService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(LeadActivityController.class)
@Import({SecurityConfig.class, ApiAccessDeniedHandler.class, ApiAuthenticationEntryPoint.class})
@ActiveProfiles("dev")
@TestPropertySource(properties = "sales.security.dev-auth-enabled=true")
class LeadActivityControllerTest {
    private static final String PATH = "/api/v1/sales/leads/50000001-0000-4000-8000-000000000001/activities";
    private static final String BODY = "{\"activityType\":\"NOTE\",\"summary\":\"test activity\"}";
    @Autowired MockMvc mvc;
    @MockitoBean LeadActivityService activities;

    @Test void roleMatrixAndOnlyTwoMethodsAreRegistered() throws Exception {
        for (String role : com.mekong.sales.security.CurrentActor.ALLOWED_ROLES) {
            boolean write = role.equals("CAR_SALES_STAFF") || role.equals("SALES_MANAGER");
            mvc.perform(auth(get(PATH), role)).andExpect(status().is(write || role.equals("GENERAL_MANAGER") ? 200 : 403));
            mvc.perform(auth(post(PATH).contentType("application/json").content(BODY), role))
                    .andExpect(status().is(write ? 201 : 403));
        }
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
        mvc.perform(post(PATH).contentType("application/json").content(BODY)).andExpect(status().isUnauthorized());
        mvc.perform(auth(patch(PATH), "SALES_MANAGER")).andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.length()").value(6));
        mvc.perform(auth(delete(PATH), "SALES_MANAGER")).andExpect(status().isMethodNotAllowed());
    }

    @Test void validatesWritableFieldsAndReturnsSafeDomainErrors() throws Exception {
        for (String json : new String[]{
                "{\"activityType\":0,\"summary\":\"x\"}",
                "{\"activityType\":\"NOTE\",\"summary\":\"  \"}",
                "{\"activityType\":\"NOTE\",\"summary\":\"x\\u0000y\"}",
                "{\"activityType\":\"NOTE\",\"summary\":\"" + "x".repeat(301) + "\"}",
                "{\"activityType\":\"NOTE\",\"summary\":\"x\",\"outcome\":\"" + "x".repeat(301) + "\"}",
                BODY.replace("}", ",\"createdBy\":null}"),
                BODY.replace("}", ",\"occurredAt\":\"2026-11-23T00:00:00\"}")}) {
            mvc.perform(auth(post(PATH).contentType("application/json").content(json), "CAR_SALES_STAFF"))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(auth(get(PATH).param("from", "2026-11-23T00:00:00"), "CAR_SALES_STAFF"))
                .andExpect(status().isBadRequest());
        mvc.perform(auth(get(PATH).param("from", "2026-11-23T00:00:00Z").param("to", "2026-11-23T00:00:00Z"),
                "CAR_SALES_STAFF")).andExpect(status().isBadRequest());
        verifyNoInteractions(activities);
        when(activities.create(any(), any(CreateLeadActivityRequest.class)))
                .thenThrow(new LeadActivityException("NEXT_ACTION_NOT_AFTER_ACTIVITY", "Next action must follow the activity time"));
        mvc.perform(auth(post(PATH).contentType("application/json").content(BODY), "CAR_SALES_STAFF"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.length()").value(6))
                .andExpect(jsonPath("$.code").value("NEXT_ACTION_NOT_AFTER_ACTIVITY"));
    }

    private static MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, String role) {
        return request.header("X-Dev-Role", role)
                .header("X-Dev-User-Id", "11111111-1111-4111-8111-111111111104");
    }
}
