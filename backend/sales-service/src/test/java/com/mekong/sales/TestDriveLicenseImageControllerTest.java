package com.mekong.sales;

import com.mekong.sales.client.LicenseImageStorage.StoredImageContent;
import com.mekong.sales.client.LicenseImageStorage.StoredImageMetadata;
import com.mekong.sales.config.SalesFeatureWebConfig;
import com.mekong.sales.controller.TestDriveLicenseImageController;
import com.mekong.sales.dto.response.LicenseImageUploadResponse;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.TestDriveLicenseImageService;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class TestDriveLicenseImageControllerTest {
    private static final UUID LEAD_ID = UUID.fromString("11111111-1111-4111-8111-111111111901");
    private static final UUID IMAGE_ID = UUID.fromString("11111111-1111-4111-8111-111111111902");
    private static final String UPLOAD_PATH = "/api/v1/sales/test-drives/license-images";
    private static final String READ_PATH = UPLOAD_PATH + "/" + LEAD_ID + "/" + IMAGE_ID;

    @Nested
    @WebMvcTest(controllers = TestDriveLicenseImageController.class, properties = {
        "sales.security.dev-auth-enabled=true",
        "sales.features.test-drives-enabled=true",
        "sales.features.license-image-storage-enabled=true"
    })
    @Import({SecurityConfig.class, SalesFeatureWebConfig.class, ApiAuthenticationEntryPoint.class,
        ApiAccessDeniedHandler.class, GlobalExceptionHandler.class})
    @ActiveProfiles("dev")
    class Enabled {
        @Autowired MockMvc mvc;
        @MockitoBean TestDriveLicenseImageService service;

        @BeforeEach
        void setup() {
            when(service.upload(eq(LEAD_ID), any())).thenReturn(new LicenseImageUploadResponse(
                    IMAGE_ID,
                    "https://api.mekongauto.example" + READ_PATH,
                    "image/png",
                    4L));
            byte[] payload = new byte[] {1, 2, 3, 4};
            when(service.openImage(LEAD_ID, IMAGE_ID)).thenReturn(new StoredImageContent() {
                @Override public StoredImageMetadata metadata() {
                    return new StoredImageMetadata(LEAD_ID, IMAGE_ID, "image/png", payload.length);
                }
                @Override public InputStream stream() { return new ByteArrayInputStream(payload); }
                @Override public void close() { }
            });
        }

        @ParameterizedTest
        @CsvSource({
            "CAR_SALES_STAFF,201",
            "SALES_MANAGER,201",
            "GENERAL_MANAGER,403",
            "FINANCE_CASHIER,403",
            "CUSTOMER,403",
            "SYSTEM_ADMIN,403"
        })
        void uploadRoleMatrix(String role, int expected) throws Exception {
            var file = new MockMultipartFile("file", "dl.png", "image/png", new byte[] {1, 2, 3, 4});
            var req = withDevAuth(multipart(UPLOAD_PATH).file(file).param("leadId", LEAD_ID.toString()), role);
            mvc.perform(req).andExpect(status().is(expected));
            if (expected == 403) {
                verifyNoInteractions(service);
            }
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
            var res = mvc.perform(withDevAuth(get(READ_PATH), role)).andExpect(status().is(expected));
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
        void rejectsAnonymousWith401() throws Exception {
            var file = new MockMultipartFile("file", "dl.png", "image/png", new byte[] {1, 2, 3, 4});
            mvc.perform(multipart(UPLOAD_PATH).file(file).param("leadId", LEAD_ID.toString()))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
            mvc.perform(get(READ_PATH))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
            verifyNoInteractions(service);
        }

        @Test
        void rejectsInvalidUuidWith400WhenGateEnabled() throws Exception {
            var file = new MockMultipartFile("file", "dl.png", "image/png", new byte[] {1, 2, 3, 4});
            mvc.perform(withDevAuth(multipart(UPLOAD_PATH).file(file).param("leadId", "not-a-uuid"), "CAR_SALES_STAFF"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
            mvc.perform(withDevAuth(get(UPLOAD_PATH + "/not-a-uuid/" + IMAGE_ID), "CAR_SALES_STAFF"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
            verifyNoInteractions(service);
        }
    }

    @Nested
    @WebMvcTest(controllers = TestDriveLicenseImageController.class, properties = {
        "sales.security.dev-auth-enabled=true",
        "sales.features.test-drives-enabled=true",
        "sales.features.license-image-storage-enabled=false"
    })
    @Import({SecurityConfig.class, SalesFeatureWebConfig.class, ApiAuthenticationEntryPoint.class,
        ApiAccessDeniedHandler.class, GlobalExceptionHandler.class})
    @ActiveProfiles("dev")
    class DisabledFlagOrdering {
        @Autowired MockMvc mvc;
        @MockitoBean TestDriveLicenseImageService service;

        @ParameterizedTest
        @CsvSource({
            "CAR_SALES_STAFF,503,FEATURE_REALIGNING_IN_PROGRESS",
            "SALES_MANAGER,503,FEATURE_REALIGNING_IN_PROGRESS",
            "GENERAL_MANAGER,403,FORBIDDEN",
            "CUSTOMER,403,FORBIDDEN",
            "SYSTEM_ADMIN,403,FORBIDDEN"
        })
        void enforcesAuthBeforeFeatureGate503OnUpload(String role, int expected, String code) throws Exception {
            var file = new MockMultipartFile("file", "dl.png", "image/png", new byte[] {1, 2, 3, 4});
            mvc.perform(withDevAuth(multipart(UPLOAD_PATH).file(file).param("leadId", LEAD_ID.toString()), role))
                    .andExpect(status().is(expected))
                    .andExpect(jsonPath("$.status").value(expected))
                    .andExpect(jsonPath("$.code").value(code))
                    .andExpect(jsonPath("$.timestamp").isNotEmpty())
                    .andExpect(jsonPath("$.path").value(UPLOAD_PATH));
            verifyNoInteractions(service);
        }

        @ParameterizedTest
        @CsvSource({
            "CAR_SALES_STAFF,503,FEATURE_REALIGNING_IN_PROGRESS",
            "SALES_MANAGER,503,FEATURE_REALIGNING_IN_PROGRESS",
            "GENERAL_MANAGER,503,FEATURE_REALIGNING_IN_PROGRESS",
            "CUSTOMER,403,FORBIDDEN",
            "SYSTEM_ADMIN,403,FORBIDDEN"
        })
        void enforcesAuthBeforeFeatureGate503OnRead(String role, int expected, String code) throws Exception {
            mvc.perform(withDevAuth(get(READ_PATH), role))
                    .andExpect(status().is(expected))
                    .andExpect(jsonPath("$.status").value(expected))
                    .andExpect(jsonPath("$.code").value(code))
                    .andExpect(jsonPath("$.path").value(READ_PATH));
            verifyNoInteractions(service);
        }

        @Test
        void rejectsAnonymousBeforeFeatureGate503() throws Exception {
            var file = new MockMultipartFile("file", "dl.png", "image/png", new byte[] {1, 2, 3, 4});
            mvc.perform(multipart(UPLOAD_PATH).file(file).param("leadId", LEAD_ID.toString()))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
            mvc.perform(get(READ_PATH))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
            verifyNoInteractions(service);
        }
    }

    private static MockHttpServletRequestBuilder withDevAuth(MockHttpServletRequestBuilder req, String role) {
        return req.header("X-Dev-User-Id", "11111111-1111-4111-8111-111111111103")
                .header("X-Dev-Role", role);
    }
}
