package com.mekong.workshop.controller;

import com.mekong.workshop.config.SecurityConfig;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardIntakePhoto;
import com.mekong.workshop.exception.GlobalExceptionHandler;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.service.JobCardIntakePhotoService;
import com.mekong.workshop.service.JobCardResponseMapper;
import com.mekong.workshop.service.JobCardService;
import com.mekong.workshop.service.MinioStorageService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.mekong.workshop.exception.BusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = IntakePhotoController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class, JobCardIntakePhotoService.class})
@TestPropertySource(properties = "workshop.cors.allowed-origins=http://localhost:5173")
class IntakePhotoControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private JobCardRepository jobCardRepository;

    @MockBean
    private JobCardIntakePhotoRepository photoRepository;

    @MockBean
    private MinioStorageService storageService;

    @MockBean
    private JobCardService jobCardService;

    @MockBean
    private JobCardResponseMapper responseMapper;

    @Test
    void customerCannotReadAnotherCustomersJobCardIntakeImagesAndOwnerOrStaffCan() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID customerA = UUID.fromString("11111111-1111-4111-8111-111111111201");
        UUID customerB = UUID.fromString("11111111-1111-4111-8111-111111111202");

        JobCard jobCardOfB = new JobCard();
        jobCardOfB.setId(jobCardId);
        jobCardOfB.setCustomerId(customerB);
        JobCardIntakePhoto photo = new JobCardIntakePhoto(
                jobCardId, "job-cards/" + jobCardId + "/front.jpg", "https://cdn.test/front.jpg", "image/jpeg");

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCardOfB));
        when(photoRepository.findByJobCardIdOrderByCreatedAtAsc(jobCardId)).thenReturn(List.of(photo));

        // Customer A requesting Customer B's Job Card intake images -> 403 FORBIDDEN (BLK-04)
        mockMvc.perform(get("/api/v1/services/job-cards/" + jobCardId + "/intake-images")
                        .with(user("kh.a").authorities(
                                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                                new SimpleGrantedAuthority("CUSTOMER_ID_" + customerA))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(photoRepository);

        // Customer B (owner) -> 200 OK
        mockMvc.perform(get("/api/v1/services/job-cards/" + jobCardId + "/intake-images")
                        .with(user("kh.b").authorities(
                                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                                new SimpleGrantedAuthority("CUSTOMER_ID_" + customerB))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].url").value("https://cdn.test/front.jpg"));

        // Service advisor -> 200 OK
        mockMvc.perform(get("/api/v1/services/job-cards/" + jobCardId + "/intake-images")
                        .with(user("service.advisor").roles("SERVICE_ADVISOR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].url").value("https://cdn.test/front.jpg"));

        // Anonymous -> 401 UNAUTHORIZED
        mockMvc.perform(get("/api/v1/services/job-cards/" + jobCardId + "/intake-images"))
                .andExpect(status().isUnauthorized());

        // Verify unshadowed specific SecurityConfig rule: CUSTOMER is blocked on inspection-reports (HIGH-05)
        mockMvc.perform(get("/api/v1/services/job-cards/" + jobCardId + "/inspection-reports")
                        .with(user("kh.b").authorities(
                                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                                new SimpleGrantedAuthority("CUSTOMER_ID_" + customerB))))
                .andExpect(status().isForbidden());

        verify(photoRepository, org.mockito.Mockito.times(2)).findByJobCardIdOrderByCreatedAtAsc(jobCardId);
    }

    @Test
    void uploadWithoutMultipartFilesPartReturns400InvalidRequest() throws Exception {
        UUID jobCardId = UUID.randomUUID();

        mockMvc.perform(multipart("/api/v1/services/job-cards/" + jobCardId + "/intake-images")
                        .with(user("service.advisor").roles("SERVICE_ADVISOR")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        verifyNoInteractions(storageService);
    }

    @Test
    void uploadReturns503StorageUnavailableWhenObjectStorageFails() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        when(jobCardRepository.existsById(jobCardId)).thenReturn(true);
        when(photoRepository.countByJobCardId(jobCardId)).thenReturn(0L);
        when(storageService.upload(org.mockito.ArgumentMatchers.eq(jobCardId),
                org.mockito.ArgumentMatchers.any(org.springframework.web.multipart.MultipartFile.class)))
                .thenThrow(new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "STORAGE_UNAVAILABLE",
                        "Kho lưu trữ ảnh tạm thời không khả dụng."));
        MockMultipartFile file = new MockMultipartFile(
                "files", "front.jpg", "image/jpeg", new byte[]{1, 2, 3});

        mockMvc.perform(multipart("/api/v1/services/job-cards/" + jobCardId + "/intake-images")
                        .file(file)
                        .with(user("service.advisor").roles("SERVICE_ADVISOR")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503))
                .andExpect(jsonPath("$.code").value("STORAGE_UNAVAILABLE"));
    }
}
