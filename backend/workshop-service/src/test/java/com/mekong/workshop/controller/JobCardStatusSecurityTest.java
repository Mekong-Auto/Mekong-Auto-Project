package com.mekong.workshop.controller;

import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.service.JobCardResponseMapper;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.service.JobTaskService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.mockito.Mockito.mock;
import static org.mockito.ArgumentMatchers.any;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = JobCardController.class)
@Import(com.mekong.workshop.config.SecurityConfig.class)
@TestPropertySource(properties = "workshop.cors.allowed-origins=http://localhost:5173")
class JobCardStatusSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtAuthenticationConverter workshopJwtAuthenticationConverter;

    @MockBean
    private JobCardService jobCardService;

    @MockBean
    private JobCardResponseMapper responseMapper;

    @MockBean
    private JobTaskService jobTaskService;

    @Test
    void cashierCanReadSettlementQueueAndCannotCheckoutOrBrowseWorkshop() throws Exception {
        String base = "/api/v1/services/job-cards";
        var cashier = user("cashier").roles("FINANCE_CASHIER");
        when(jobCardService.listForSettlement(any())).thenReturn(Page.empty());
        when(responseMapper.toListResponses(any())).thenReturn(Page.empty());
        mockMvc.perform(get(base + "/settlement-queue").with(cashier))
                .andExpect(status().isOk()).andExpect(jsonPath("$.hasNext").value(false));
        mockMvc.perform(get(base + "/settlement-queue").with(user("sales").roles("CAR_SALES_STAFF")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get(base).with(cashier)).andExpect(status().isForbidden());
        UUID id = UUID.randomUUID();
        var job = new JobCard();
        var payload = mock(JobCardResponse.class);
        when(payload.id()).thenReturn(id);
        when(payload.status()).thenReturn("PAYMENT_PENDING");
        when(jobCardService.getVisibleToStaff(org.mockito.ArgumentMatchers.eq(id), any())).thenReturn(job);
        when(responseMapper.toResponse(job)).thenReturn(payload);
        mockMvc.perform(get(base + "/" + id).with(cashier)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAYMENT_PENDING"))
                .andExpect(jsonPath("$.initialSymptoms").doesNotExist());
        mockMvc.perform(post(base + "/" + UUID.randomUUID() + "/checkout").with(cashier))
                .andExpect(status().isForbidden());
    }

    @Test
    void financeCashierJwtPassesConverterAndAccessesSettlementEndpoints() throws Exception {
        String base = "/api/v1/services/job-cards";
        Jwt cashierJwt = Jwt.withTokenValue("cashier-jwt-token")
                .header("alg", "none")
                .subject("11111111-1111-4111-8111-111111111301")
                .claim("roles", List.of("FINANCE_CASHIER"))
                .build();
        var jwtAuth = authentication(workshopJwtAuthenticationConverter.convert(cashierJwt));

        when(jobCardService.listForSettlement(any())).thenReturn(Page.empty());
        when(responseMapper.toListResponses(any())).thenReturn(Page.empty());
        mockMvc.perform(get(base + "/settlement-queue").with(jwtAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasNext").value(false));

        UUID id = UUID.randomUUID();
        var job = new JobCard();
        var payload = mock(JobCardResponse.class);
        when(payload.id()).thenReturn(id);
        when(payload.status()).thenReturn("PAYMENT_PENDING");
        when(jobCardService.getVisibleToStaff(org.mockito.ArgumentMatchers.eq(id), any())).thenReturn(job);
        when(responseMapper.toResponse(job)).thenReturn(payload);
        mockMvc.perform(get(base + "/" + id).with(jwtAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAYMENT_PENDING"))
                .andExpect(jsonPath("$.initialSymptoms").doesNotExist());

        mockMvc.perform(get(base).with(jwtAuth))
                .andExpect(status().isForbidden());
        mockMvc.perform(post(base + "/" + id + "/checkout").with(jwtAuth))
                .andExpect(status().isForbidden());
    }

    @Test
    void patchStatusAllowsServiceAdvisorAndForemanQcToResumeWaitingPartsToInProgress() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        JobCard resumed = new JobCard();
        resumed.setId(jobCardId);
        resumed.setStatus("IN_PROGRESS");

        JobCardResponse mapped = new JobCardResponse(
                jobCardId, "JC-WAITING-01", null, null, "MR2KUAAG2N0056519",
                null, null, null, 0, "HALF", "[]", "Pre-delivery",
                "GENERAL_REPAIR", "IN_PROGRESS", null, null, null, null,
                null, null, List.of(), List.of(), null, null, null, List.of(),
                null, null, null, null, null, "REPAIR", null, List.of(),
                null, null, null, "CUSTOMER_PAY", null, null, null, null);
        when(responseMapper.toResponse(resumed)).thenReturn(mapped);

        when(jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "service.advisor")).thenReturn(resumed);
        when(jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "foreman.qc")).thenReturn(resumed);

        mockMvc.perform(patch("/api/v1/services/job-cards/" + jobCardId + "/status")
                        .param("status", "IN_PROGRESS")
                        .with(user("service.advisor").roles("SERVICE_ADVISOR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));

        mockMvc.perform(patch("/api/v1/services/job-cards/" + jobCardId + "/status")
                        .param("status", "IN_PROGRESS")
                        .with(user("foreman.qc").roles("FOREMAN_QC")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));

        mockMvc.perform(patch("/api/v1/services/job-cards/" + jobCardId + "/status")
                        .param("status", "IN_PROGRESS")
                        .with(user("customer").roles("CUSTOMER")))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/services/job-cards/" + jobCardId + "/status")
                        .param("status", "IN_PROGRESS"))
                .andExpect(status().isUnauthorized());
    }
}
