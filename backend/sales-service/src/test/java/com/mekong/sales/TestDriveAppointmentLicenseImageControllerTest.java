package com.mekong.sales;

import com.mekong.sales.client.LicenseImageStorage.StoredImageContent;
import com.mekong.sales.client.LicenseImageStorage.StoredImageMetadata;
import com.mekong.sales.config.SalesFeatureWebConfig;
import com.mekong.sales.controller.TestDriveAppointmentLicenseImageController;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.TestDriveLicenseImageService;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.UUID;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = TestDriveAppointmentLicenseImageController.class, properties = {
    "sales.security.dev-auth-enabled=true",
    "sales.features.test-drives-enabled=true",
    "sales.features.license-image-storage-enabled=true"
})
@Import({SecurityConfig.class, SalesFeatureWebConfig.class, ApiAuthenticationEntryPoint.class,
    ApiAccessDeniedHandler.class, GlobalExceptionHandler.class})
@ActiveProfiles("dev")
class TestDriveAppointmentLicenseImageControllerTest {
    private static final UUID APPOINTMENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111910");
    private static final UUID LEAD_ID = UUID.fromString("11111111-1111-4111-8111-111111111901");
    private static final UUID IMAGE_ID = UUID.fromString("11111111-1111-4111-8111-111111111902");
    private static final String PATH = "/api/v1/sales/test-drives/" + APPOINTMENT_ID + "/license-image";

    @Autowired MockMvc mvc;
    @MockitoBean TestDriveLicenseImageService service;

    @BeforeEach
    void setup() {
        byte[] payload = new byte[] {1, 2, 3, 4};
        when(service.openAppointmentImage(APPOINTMENT_ID)).thenReturn(new StoredImageContent() {
            @Override public StoredImageMetadata metadata() {
                return new StoredImageMetadata(LEAD_ID, IMAGE_ID, "image/png", payload.length);
            }
            @Override public InputStream stream() { return new ByteArrayInputStream(payload); }
            @Override public void close() { }
        });
    }

    @ParameterizedTest
    @CsvSource({
        "CAR_SALES_STAFF,200",
        "SALES_MANAGER,200",
        "GENERAL_MANAGER,200",
        "FINANCE_CASHIER,403",
        "CUSTOMER,403",
        "SYSTEM_ADMIN,403"
    })
    void readRoleMatrixAndSecurityHeaders(String role, int expected) throws Exception {
        var res = mvc.perform(withDevAuth(get(PATH), role)).andExpect(status().is(expected));
        if (expected == 200) {
            res.andExpect(header().string("Content-Type", "image/png"))
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                    .andExpect(content().bytes(new byte[] {1, 2, 3, 4}));
        } else {
            verifyNoInteractions(service);
        }
    }

    @Test
    void rejectsAnonymousAndInvalidUuid() throws Exception {
        mvc.perform(get(PATH))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(withDevAuth(get("/api/v1/sales/test-drives/not-a-uuid/license-image"), "CAR_SALES_STAFF"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        verifyNoInteractions(service);
    }

    @Test
    void propagatesServiceNotFoundAndExternalUrlErrors() throws Exception {
        when(service.openAppointmentImage(APPOINTMENT_ID))
                .thenThrow(new TestDriveException(404, "TEST_DRIVE_NOT_FOUND"));
        mvc.perform(withDevAuth(get(PATH), "CAR_SALES_STAFF"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TEST_DRIVE_NOT_FOUND"));

        doThrow(new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_EXTERNAL_URL_UNSUPPORTED"))
                .when(service).openAppointmentImage(APPOINTMENT_ID);
        mvc.perform(withDevAuth(get(PATH), "CAR_SALES_STAFF"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("TEST_DRIVE_LICENSE_IMAGE_EXTERNAL_URL_UNSUPPORTED"));
    }

    private static MockHttpServletRequestBuilder withDevAuth(MockHttpServletRequestBuilder req, String role) {
        return req.header("X-Dev-User-Id", "11111111-1111-4111-8111-111111111103")
                .header("X-Dev-Role", role);
    }
}
