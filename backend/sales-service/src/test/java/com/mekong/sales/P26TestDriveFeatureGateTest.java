package com.mekong.sales;

import com.mekong.sales.client.LicenseImageStorage.StoredImageContent;
import com.mekong.sales.config.SalesFeatureWebConfig;
import com.mekong.sales.controller.TestDriveAppointmentLicenseImageController;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.TestDriveLicenseImageService;
import java.util.UUID;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class P26TestDriveFeatureGateTest {
    private static final UUID APPOINTMENT_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final String STAFF_ID = "11111111-1111-4111-8111-111111111101";
    private static final String PATH = "/api/v1/sales/test-drives/" + APPOINTMENT_ID + "/license-image";

    private static StoredImageContent imageContent() {
        return new StoredImageContent() {
            public com.mekong.sales.client.LicenseImageStorage.StoredImageMetadata metadata() {
                return new com.mekong.sales.client.LicenseImageStorage.StoredImageMetadata(
                        UUID.randomUUID(), UUID.randomUUID(), "image/jpeg", 3);
            }
            public java.io.InputStream stream() { return new java.io.ByteArrayInputStream(new byte[]{1, 2, 3}); }
            public void close() { }
        };
    }

    @Nested
    @WebMvcTest(controllers = TestDriveAppointmentLicenseImageController.class, properties = {
            "sales.security.dev-auth-enabled=true",
            "sales.features.test-drives-enabled=true",
            "sales.features.license-image-storage-enabled=true"
    })
    @Import({SecurityConfig.class, SalesFeatureWebConfig.class, ApiAuthenticationEntryPoint.class,
            ApiAccessDeniedHandler.class, GlobalExceptionHandler.class, CurrentActorProvider.class})
    @ActiveProfiles("dev")
    class BothEnabled {
        @Autowired MockMvc mvc;
        @MockitoBean TestDriveLicenseImageService service;

        @Test void validRoleReachesServiceAndInvalidRoleOrAnonymousRejected() throws Exception {
            when(service.openAppointmentImage(APPOINTMENT_ID))
                    .thenReturn(imageContent());

            mvc.perform(get(PATH).header("X-Dev-Role", "CAR_SALES_STAFF").header("X-Dev-User-Id", STAFF_ID))
                    .andExpect(status().isOk());
            verify(service).openAppointmentImage(APPOINTMENT_ID);

            mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
            mvc.perform(get(PATH).header("X-Dev-Role", "CUSTOMER").header("X-Dev-User-Id", STAFF_ID))
                    .andExpect(status().isForbidden());
        }
    }

    @Nested
    @WebMvcTest(controllers = TestDriveAppointmentLicenseImageController.class, properties = {
            "sales.security.dev-auth-enabled=true",
            "sales.features.test-drives-enabled=true",
            "sales.features.license-image-storage-enabled=false"
    })
    @Import({SecurityConfig.class, SalesFeatureWebConfig.class, ApiAuthenticationEntryPoint.class,
            ApiAccessDeniedHandler.class, GlobalExceptionHandler.class, CurrentActorProvider.class})
    @ActiveProfiles("dev")
    class StorageDisabled {
        @Autowired MockMvc mvc;
        @MockitoBean TestDriveLicenseImageService service;

        @Test void authRunsBefore503P21AndServiceIsNotCalled() throws Exception {
            mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
            mvc.perform(get(PATH).header("X-Dev-Role", "CUSTOMER").header("X-Dev-User-Id", STAFF_ID))
                    .andExpect(status().isForbidden());
            mvc.perform(get(PATH).header("X-Dev-Role", "CAR_SALES_STAFF").header("X-Dev-User-Id", STAFF_ID))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                    .andExpect(jsonPath("$.details.reenablePhase").value("P21"));
            verifyNoInteractions(service);
        }
    }

    @Nested
    @WebMvcTest(controllers = TestDriveAppointmentLicenseImageController.class, properties = {
            "sales.security.dev-auth-enabled=true",
            "sales.features.test-drives-enabled=false",
            "sales.features.license-image-storage-enabled=true"
    })
    @Import({SecurityConfig.class, SalesFeatureWebConfig.class, ApiAuthenticationEntryPoint.class,
            ApiAccessDeniedHandler.class, GlobalExceptionHandler.class, CurrentActorProvider.class})
    @ActiveProfiles("dev")
    class TestDriveDisabled {
        @Autowired MockMvc mvc;
        @MockitoBean TestDriveLicenseImageService service;

        @Test void returns503P21WithoutCallingService() throws Exception {
            mvc.perform(get(PATH).header("X-Dev-Role", "SALES_MANAGER").header("X-Dev-User-Id", STAFF_ID))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                    .andExpect(jsonPath("$.details.reenablePhase").value("P21"));
            verifyNoInteractions(service);
        }
    }

    @Nested
    @WebMvcTest(controllers = TestDriveAppointmentLicenseImageController.class, properties = {
            "sales.security.dev-auth-enabled=true",
            "sales.features.test-drives-enabled=false",
            "sales.features.license-image-storage-enabled=false"
    })
    @Import({SecurityConfig.class, SalesFeatureWebConfig.class, ApiAuthenticationEntryPoint.class,
            ApiAccessDeniedHandler.class, GlobalExceptionHandler.class, CurrentActorProvider.class})
    @ActiveProfiles("dev")
    class BothDisabled {
        @Autowired MockMvc mvc;
        @MockitoBean TestDriveLicenseImageService service;

        @Test void returns503P21WithoutCallingService() throws Exception {
            mvc.perform(get(PATH).header("X-Dev-Role", "GENERAL_MANAGER").header("X-Dev-User-Id", STAFF_ID))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                    .andExpect(jsonPath("$.details.reenablePhase").value("P21"));
            verifyNoInteractions(service);
        }
    }
}
