package com.mekong.workshop.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.JobTaskCreateRequest;
import com.mekong.workshop.dto.JobTaskUpdateRequest;
import com.mekong.workshop.dto.TechnicianTaskListResponse;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.service.JobTaskService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.Authentication;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class JobTaskControllerTest {

    private final JobTaskService jobTaskService = mock(JobTaskService.class);
    private final JobCardService jobCardService = mock(JobCardService.class);
    private final JobTaskController controller = new JobTaskController(jobTaskService, jobCardService);

    @Test
    void customerOwnershipIsCheckedBeforeTasksAreReturned() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);
        jobCard.setCustomerId(customerId);
        when(jobCardService.get(jobCardId, customerId)).thenReturn(jobCard);

        controller.getAll(jobCardId, customerAuthentication(customerId));

        verify(jobCardService).get(jobCardId, customerId);
        verify(jobTaskService).getByJobCard(jobCardId);
    }

    @Test
    void customerCannotReadTasksForAnotherCustomersJobCard() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        when(jobCardService.get(jobCardId, customerId))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found"));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.getAll(jobCardId, customerAuthentication(customerId)));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
        verifyNoInteractions(jobTaskService);
    }

    @Test
    void statusEndpointPassesAuthenticationToTheAuthorizationAwareServiceMethod() {
        UUID jobCardId = UUID.randomUUID();
        UUID taskId = UUID.randomUUID();
        Authentication authentication = new UsernamePasswordAuthenticationToken(
                "tech.staff01", "password",
                List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));
        JobTask updated = new JobTask();
        when(jobTaskService.updateStatus(jobCardId, taskId, "IN_PROGRESS", authentication))
                .thenReturn(updated);

        assertEquals(updated, controller.updateStatus(jobCardId, taskId, "IN_PROGRESS", authentication));

        verify(jobTaskService).updateStatus(jobCardId, taskId, "IN_PROGRESS", authentication);
        verify(jobTaskService, never()).updateStatus(jobCardId, taskId, "IN_PROGRESS");
    }

    @Test
    void createAndUpdateEndpointsAcceptOptionalSourceSalesItemIdAndReturnItInResponse() throws Exception {
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
        UUID jobCardId = UUID.randomUUID();
        UUID taskId = UUID.randomUUID();
        UUID requestItemId = UUID.randomUUID();
        UUID salesItemId = UUID.randomUUID();
        Authentication advisorAuth = new UsernamePasswordAuthenticationToken(
                "service.advisor", "password",
                List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));

        when(jobTaskService.create(eq(jobCardId), any(JobTaskCreateRequest.class), eq("service.advisor")))
                .thenAnswer(invocation -> {
                    JobTaskCreateRequest req = invocation.getArgument(1);
                    JobTask saved = new JobTask();
                    saved.setId(taskId);
                    saved.setJobCardId(jobCardId);
                    saved.setTaskName(req.taskName());
                    saved.setSourceRequestItemId(req.sourceRequestItemId());
                    saved.setSourceSalesItemId(req.sourceSalesItemId());
                    return saved;
                });

        // 1. POST with sourceSalesItemId (without needing service_request_items FK)
        mockMvc.perform(post("/api/v1/services/job-cards/" + jobCardId + "/tasks")
                        .principal(advisorAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "taskName": "Lắp phim cách nhiệt",
                                  "standardLaborHours": 1.0,
                                  "hourlyRate": 250000,
                                  "taskType": "REPAIR",
                                  "approvalStatus": "NOT_REQUIRED",
                                  "sourceType": "ADVISOR_ADDED",
                                  "sourceSalesItemId": "%s"
                                }
                                """.formatted(salesItemId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sourceSalesItemId").value(salesItemId.toString()))
                .andExpect(jsonPath("$.sourceRequestItemId").value(nullValue()));

        // 2. POST without sourceSalesItemId / sourceRequestItemId (backward compatibility)
        mockMvc.perform(post("/api/v1/services/job-cards/" + jobCardId + "/tasks")
                        .principal(advisorAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "taskName": "Kiểm tra cơ bản",
                                  "standardLaborHours": 0.5,
                                  "hourlyRate": 200000,
                                  "taskType": "REPAIR"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sourceSalesItemId").value(nullValue()))
                .andExpect(jsonPath("$.sourceRequestItemId").value(nullValue()));

        // 3. PATCH sourceSalesItemId and optional sourceRequestItemId
        when(jobTaskService.update(eq(jobCardId), eq(taskId), any(JobTaskUpdateRequest.class), eq(advisorAuth)))
                .thenAnswer(invocation -> {
                    JobTaskUpdateRequest req = invocation.getArgument(2);
                    assertEquals(salesItemId, req.sourceSalesItemId());
                    assertEquals(requestItemId, req.sourceRequestItemId());
                    JobTask saved = new JobTask();
                    saved.setId(taskId);
                    saved.setJobCardId(jobCardId);
                    saved.setSourceRequestItemId(req.sourceRequestItemId());
                    saved.setSourceSalesItemId(req.sourceSalesItemId());
                    return saved;
                });

        mockMvc.perform(patch("/api/v1/services/job-cards/" + jobCardId + "/tasks/" + taskId)
                        .principal(advisorAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sourceRequestItemId": "%s",
                                  "sourceSalesItemId": "%s"
                                }
                                """.formatted(requestItemId, salesItemId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sourceRequestItemId").value(requestItemId.toString()))
                .andExpect(jsonPath("$.sourceSalesItemId").value(salesItemId.toString()));

        // Verify direct null behavior on create without sourceSalesItemId
        JobTaskCreateRequest noSourceReq = new JobTaskCreateRequest(
                "Task thường", null, null, null, "REPAIR", null, null, null);
        assertNull(noSourceReq.sourceRequestItemId());
        assertNull(noSourceReq.sourceSalesItemId());

        // Verify raw Jackson ObjectMapper round-trip with overloaded record constructors
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
        JobTaskCreateRequest legacyParsed = mapper.readValue(
                "{\"taskName\":\"Legacy\",\"taskType\":\"REPAIR\"}", JobTaskCreateRequest.class);
        assertNull(legacyParsed.sourceRequestItemId());
        assertNull(legacyParsed.sourceSalesItemId());

        JobTaskCreateRequest explicitNullParsed = mapper.readValue(
                "{\"taskName\":\"ExplicitNull\",\"sourceSalesItemId\":null,\"sourceRequestItemId\":null}",
                JobTaskCreateRequest.class);
        assertNull(explicitNullParsed.sourceSalesItemId());

        JobTaskUpdateRequest patchParsed = mapper.readValue(
                "{\"sourceSalesItemId\":\"" + salesItemId + "\"}", JobTaskUpdateRequest.class);
        assertEquals(salesItemId, patchParsed.sourceSalesItemId());
        assertNull(patchParsed.sourceRequestItemId());

        TechnicianTaskListResponse listRow = new TechnicianTaskListResponse(
                taskId, jobCardId, (short) 1, null, "Lắp camera", null,
                java.math.BigDecimal.ONE, java.math.BigDecimal.ZERO, "PENDING",
                "REPAIR", "NOT_REQUIRED", "ADVISOR_ADDED", null, salesItemId,
                null, null, null, null, "BAY-01", "Toyota Vios", "60A-12345",
                "MR2KUAAG2N0056519", "JC-01", "Nguyễn Văn An");
        JsonNode listJson = mapper.readTree(mapper.writeValueAsString(listRow));
        assertEquals(salesItemId.toString(), listJson.get("sourceSalesItemId").asText());
    }

    private UsernamePasswordAuthenticationToken customerAuthentication(UUID customerId) {
        return new UsernamePasswordAuthenticationToken(
                "customer",
                "password",
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                        new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
    }
}
