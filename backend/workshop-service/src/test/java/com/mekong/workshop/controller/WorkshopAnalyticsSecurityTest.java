package com.mekong.workshop.controller;

import com.mekong.workshop.dto.VehicleLifecycleDTO;
import com.mekong.workshop.dto.WorkshopKpiReportDTO;
import com.mekong.workshop.dto.WorkshopSlaAlertsDTO;
import com.mekong.workshop.dto.WorkshopVehicleHistoryPageDTO;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.service.VehicleLifecycleService;
import com.mekong.workshop.service.WorkshopReportService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {VehicleLifecycleController.class, WorkshopReportController.class})
@Import(com.mekong.workshop.config.SecurityConfig.class)
@TestPropertySource(properties = "workshop.cors.allowed-origins=http://localhost:5173")
class WorkshopAnalyticsSecurityTest {

    private static final String VIN = "MR2KUAAG2N0056519";
    private static final UUID OWNER_ID = UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final UUID OTHER_ID = UUID.fromString("11111111-1111-4111-8111-111111111202");

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private VehicleLifecycleService vehicleLifecycleService;

    @MockBean
    private WorkshopReportService workshopReportService;

    @Test
    void reportsEndpointsBlockCustomerSalesStaffTechnicianAndAnonymous() throws Exception {
        for (String role : new String[]{"CUSTOMER", "CAR_SALES_STAFF", "TECHNICIAN", "SALES_MANAGER"}) {
            mockMvc.perform(get("/api/v1/services/reports/kpi").with(user("denied").roles(role)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/services/reports/kpi/export").with(user("denied").roles(role)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/services/reports/sla-alerts").with(user("denied").roles(role)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/services/reports/vehicle-history").with(user("denied").roles(role)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/services/reports/vehicle-history/export").with(user("denied").roles(role)))
                    .andExpect(status().isForbidden());
        }

        mockMvc.perform(get("/api/v1/services/reports/kpi")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/services/reports/kpi/export")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/services/reports/sla-alerts")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/services/reports/vehicle-history")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/services/reports/vehicle-history/export")).andExpect(status().isUnauthorized());
    }

    @Test
    void reportsEndpointsAllowInternalWorkshopRolesAndValidateParams() throws Exception {
        OffsetDateTime now = OffsetDateTime.parse("2026-12-21T12:00:00+07:00");
        WorkshopKpiReportDTO sampleKpi = new WorkshopKpiReportDTO(
                now.minusDays(30),
                now,
                now,
                new WorkshopKpiReportDTO.QcQualityMetrics(10, 9, 1, 9, 8, new BigDecimal("88.89")),
                new WorkshopKpiReportDTO.CapacityBottleneckMetrics(25, 25, 10, 15, new BigDecimal("40.00"), 1, 2),
                new WorkshopKpiReportDTO.CycleTimeMetrics(12, new BigDecimal("3.50")),
                new WorkshopKpiReportDTO.FinancialReconciliationMetrics(
                        new BigDecimal("50000000.00"),
                        3,
                        new BigDecimal("4500000.00"),
                        Map.of(
                                "SUBMITTED", new WorkshopKpiReportDTO.ClaimStatusSummary(1, new BigDecimal("1000000.00")),
                                "APPROVED", new WorkshopKpiReportDTO.ClaimStatusSummary(1, new BigDecimal("1500000.00")),
                                "PAID", new WorkshopKpiReportDTO.ClaimStatusSummary(1, new BigDecimal("2000000.00")))),
                "DAY",
                List.of());
        WorkshopSlaAlertsDTO sampleAlerts = new WorkshopSlaAlertsDTO(
                now,
                new WorkshopSlaAlertsDTO.AlertSummary(0, 0, 0, Map.of()),
                List.of());
        WorkshopVehicleHistoryPageDTO sampleHistory = new WorkshopVehicleHistoryPageDTO(
                now, now.minusDays(7), now, 0, 20, 0, 0, List.of());

        when(workshopReportService.getKpiReport(isNull(), isNull(), eq("AUTO"))).thenReturn(sampleKpi);
        when(workshopReportService.getSlaAlerts()).thenReturn(sampleAlerts);
        when(workshopReportService.getVehicleHistory(isNull(), isNull(), isNull(), isNull(), isNull(), eq(0), eq(20)))
                .thenReturn(sampleHistory);
        when(workshopReportService.getKpiReport("2026-12-22", "2026-12-20", "AUTO"))
                .thenThrow(new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE",
                        "Tham số fromDate phải nhỏ hơn hoặc bằng toDate."));
        when(workshopReportService.getKpiReport(isNull(), isNull(), eq("WEEK")))
                .thenThrow(new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_GROUP_BY",
                        "Tham số groupBy chỉ chấp nhận AUTO, DAY hoặc HOUR."));

        for (String role : new String[]{
                "SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST",
                "SERVICE_MANAGER", "GENERAL_MANAGER", "ADMIN", "SYSTEM_ADMIN"}) {
            mockMvc.perform(get("/api/v1/services/reports/kpi").with(user("staff").roles(role)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.generatedAt").exists())
                    .andExpect(jsonPath("$.groupByApplied").value("DAY"))
                    .andExpect(jsonPath("$.qcQuality.firstTimeRightRate").value(88.89));

            mockMvc.perform(get("/api/v1/services/reports/sla-alerts").with(user("staff").roles(role)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.generatedAt").exists())
                    .andExpect(jsonPath("$.summary.totalAlerts").value(0));

            mockMvc.perform(get("/api/v1/services/reports/vehicle-history").with(user("staff").roles(role)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.generatedAt").exists())
                    .andExpect(jsonPath("$.page").value(0))
                    .andExpect(jsonPath("$.size").value(20));
        }

        mockMvc.perform(get("/api/v1/services/reports/kpi")
                        .param("fromDate", "2026-12-22")
                        .param("toDate", "2026-12-20")
                        .with(user("manager").roles("GENERAL_MANAGER")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATE_RANGE"));

        mockMvc.perform(get("/api/v1/services/reports/kpi")
                        .param("groupBy", "WEEK")
                        .with(user("manager").roles("GENERAL_MANAGER")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_GROUP_BY"));
    }

    @Test
    void vehicleLifecycleEnforcesCustomerOwnershipAndSupportsDateFilters() throws Exception {
        OffsetDateTime now = OffsetDateTime.parse("2026-12-21T12:00:00+07:00");
        VehicleLifecycleDTO lifecycle = new VehicleLifecycleDTO(
                now,
                null,
                null,
                new VehicleLifecycleDTO.VehicleSummary(
                        VIN, "Toyota", "Corolla Cross", "1.8HEV", "COROLLA-CROSS",
                        "60A-565.19", (short) 2026, "Trắng", 12_500, null,
                        OWNER_ID, "Nguyễn Văn An", "0901234567", null),
                "DESC",
                0,
                List.of());

        when(vehicleLifecycleService.getLifecycle(VIN, null, null, null)).thenReturn(lifecycle);
        when(vehicleLifecycleService.getLifecycle(VIN, null, "2026-12-01", "2026-12-21")).thenReturn(lifecycle);
        when(vehicleLifecycleService.getLifecycle(VIN, OWNER_ID, null, null)).thenReturn(lifecycle);
        when(vehicleLifecycleService.getLifecycle(VIN, OTHER_ID, null, null))
                .thenThrow(new BusinessException(HttpStatus.FORBIDDEN, "VEHICLE_ACCESS_FORBIDDEN",
                        "Bạn chỉ được xem hồ sơ vòng đời của xe thuộc quyền sở hữu hiện tại."));
        when(vehicleLifecycleService.getLifecycle(eq("UNKNOWN0000000000"), any(), isNull(), isNull()))
                .thenThrow(new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe."));

        mockMvc.perform(get("/api/v1/services/vehicles/" + VIN + "/lifecycle")
                        .with(user("advisor").roles("SERVICE_ADVISOR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.generatedAt").exists())
                .andExpect(jsonPath("$.vehicle.vin").value(VIN));

        mockMvc.perform(get("/api/v1/services/vehicles/" + VIN + "/lifecycle")
                        .param("fromDate", "2026-12-01")
                        .param("toDate", "2026-12-21")
                        .with(user("advisor").roles("SERVICE_ADVISOR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.vehicle.vin").value(VIN));

        mockMvc.perform(get("/api/v1/services/vehicles/" + VIN + "/lifecycle")
                        .with(user("owner").authorities(
                                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                                new SimpleGrantedAuthority("CUSTOMER_ID_" + OWNER_ID))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.vehicle.currentOwnerId").value(OWNER_ID.toString()));

        mockMvc.perform(get("/api/v1/services/vehicles/" + VIN + "/lifecycle")
                        .with(user("other").authorities(
                                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                                new SimpleGrantedAuthority("CUSTOMER_ID_" + OTHER_ID))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("VEHICLE_ACCESS_FORBIDDEN"));

        mockMvc.perform(get("/api/v1/services/vehicles/UNKNOWN0000000000/lifecycle")
                        .with(user("advisor").roles("SERVICE_ADVISOR")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("VEHICLE_NOT_FOUND"));

        mockMvc.perform(get("/api/v1/services/vehicles/" + VIN + "/lifecycle")
                        .with(user("sales").roles("CAR_SALES_STAFF")))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/services/vehicles/" + VIN + "/lifecycle"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void csvExportEndpointsReturnUtf8BomHeadersAndEnforceValidation() throws Exception {
        byte[] kpiCsv = ("\uFEFFBẢNG TỔNG HỢP KPI VẬN HÀNH XƯỞNG\r\n").getBytes(StandardCharsets.UTF_8);
        byte[] historyCsv = ("\uFEFFMã phiếu,Số khung (VIN)\r\nJC-01," + VIN + "\r\n").getBytes(StandardCharsets.UTF_8);

        when(workshopReportService.exportKpiCsv(isNull(), isNull(), eq("AUTO")))
                .thenReturn(new WorkshopReportService.CsvExportResult(
                        "workshop-kpi-2026-11-21_2026-12-21.csv", kpiCsv));
        when(workshopReportService.exportVehicleHistoryCsv(isNull(), isNull(), isNull(), isNull(), isNull()))
                .thenReturn(new WorkshopReportService.CsvExportResult(
                        "workshop-vehicle-history-2026-12-14_2026-12-21.csv", historyCsv));
        when(workshopReportService.exportKpiCsv("2026-12-01", "2026-12-21", "HOUR"))
                .thenThrow(new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE_FOR_HOURLY_GROUP",
                        "Chế độ groupBy=HOUR chỉ hỗ trợ khoảng thời gian tối đa 7 ngày (168 giờ)."));
        when(workshopReportService.exportVehicleHistoryCsv("2026-12-22", "2026-12-18", null, null, null))
                .thenThrow(new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE",
                        "Tham số fromDate phải nhỏ hơn hoặc bằng toDate."));

        for (String role : new String[]{
                "SERVICE_ADVISOR", "FOREMAN_QC", "WARRANTY_SPECIALIST",
                "SERVICE_MANAGER", "GENERAL_MANAGER", "ADMIN", "SYSTEM_ADMIN"}) {
            byte[] kpiBody = mockMvc.perform(get("/api/v1/services/reports/kpi/export")
                            .with(user("staff").roles(role)))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Content-Type", containsString("text/csv")))
                    .andExpect(header().string("Content-Type", containsString("UTF-8")))
                    .andExpect(header().string("Content-Disposition",
                            "attachment; filename=\"workshop-kpi-2026-11-21_2026-12-21.csv\""))
                    .andReturn()
                    .getResponse()
                    .getContentAsByteArray();
            assertThat(kpiBody[0]).isEqualTo((byte) 0xEF);
            assertThat(kpiBody[1]).isEqualTo((byte) 0xBB);
            assertThat(kpiBody[2]).isEqualTo((byte) 0xBF);

            byte[] historyBody = mockMvc.perform(get("/api/v1/services/reports/vehicle-history/export")
                            .with(user("staff").roles(role)))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Content-Type", containsString("text/csv")))
                    .andExpect(header().string("Content-Type", containsString("UTF-8")))
                    .andExpect(header().string("Content-Disposition",
                            "attachment; filename=\"workshop-vehicle-history-2026-12-14_2026-12-21.csv\""))
                    .andReturn()
                    .getResponse()
                    .getContentAsByteArray();
            assertThat(historyBody[0]).isEqualTo((byte) 0xEF);
            assertThat(historyBody[1]).isEqualTo((byte) 0xBB);
            assertThat(historyBody[2]).isEqualTo((byte) 0xBF);
        }

        mockMvc.perform(get("/api/v1/services/reports/kpi/export")
                        .param("fromDate", "2026-12-01")
                        .param("toDate", "2026-12-21")
                        .param("groupBy", "HOUR")
                        .with(user("manager").roles("GENERAL_MANAGER")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATE_RANGE_FOR_HOURLY_GROUP"));

        mockMvc.perform(get("/api/v1/services/reports/vehicle-history/export")
                        .param("fromDate", "2026-12-22")
                        .param("toDate", "2026-12-18")
                        .with(user("manager").roles("GENERAL_MANAGER")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATE_RANGE"));
    }
}
